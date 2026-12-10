# PixelForge Real-Chrome Validation Protocol (Phase 1 T2 + Phase 2 P2 + auto-menu + Phase 3 P2 + Phase 4 M2, one combined session)

This is the checklist the owner runs in real Chrome to move PixelForge
from **LV** (locally verified: syntax checks and Node tests) to **CV**
(Chrome-verified) module by module. Until a step below is run and
recorded with its evidence, that behaviour stays LV. Nothing in this
document has been run yet. Owner decision **D8**: Phase 1 task **T3**
(Steps 1-27), the Phase 2 responsive steps (Steps 28-40), the
auto-menu steps (Steps 41-46, owner order 2026-12-10; the Device
View preview is deferred by owner and has no steps here) and the
Phase 3 knowledge steps (Steps 47-59) and the Phase 4 CSS
translation steps (Steps 60-64, owner decision D6) run in **one
combined session**, with all fixture sets served the same way
below.
Running the combined session is pending-owner; nothing is CV
until then, for any phase.

Use only the local fixture pages in `tests/fixtures/`. Never run these
steps on a client live site. No step asks you to log in, submit a form
or buy anything. If a step fails, do not quietly retry until it passes:
write down what happened (see "How to report a failure" at the end),
then continue with the next step.

You need about 135 to 170 minutes for the combined session (Steps 1-27 Phase 1, Steps 28-40 Phase 2, Steps 41-46 auto-menu, Steps 47-59 Phase 3, Steps 60-64 Phase 4). You may split it into two sittings on the same extension build; record the date per step either way. Keep a notes file open. For every
step write: step number, pass or fail, and the evidence named in
"Evidence to note" (a screenshot of the popup or pill bar is perfect).

## Before you start: serve the fixture pages

The fixtures must be served over `http://localhost`, not opened as
`file://` pages. Reasons, honestly: the extension's host permissions
cover `http://` and `https://` only, Chrome blocks extension scripting
on `file://` pages unless you turn on "Allow access to file URLs" for
the extension, and the same-origin iframe fixture is only truly
same-origin when both pages come from one localhost origin. A
`file://` open is fine for looking at a fixture, but capture results
from it prove nothing.

1. Open a terminal in the PixelForge project folder (the folder that
   contains `extension/`, `tests/` and `docs/`).
2. Run exactly:

   ```sh
   python3 -m http.server 8931 --directory tests/fixtures
   ```

3. Leave that terminal running. In Chrome open
   `http://localhost:8931/index.html`. You should see a list of links
   to every fixture page. If the page does not load, the server is not
   running in the right folder; fix that before continuing.

All fixture pages work over this one server. No fixture needs a second
server, except the optional true cross-origin check in Step 24, which
says so where it matters.

## Setup

### Step 1: Load the extension unpacked

1. In Chrome open `chrome://extensions`.
2. Turn on **Developer mode** (top right switch).
3. Click **Load unpacked** and select the `extension` folder inside
   the PixelForge project folder.
4. Click the puzzle-piece Extensions icon in the toolbar and pin
   **PixelForge** so its gold "P" icon stays visible.

Expected: a PixelForge card appears with version **0.0.02** and no red
error text. Clicking **Details** shows permissions: activeTab,
scripting, storage, debugger, and site access for http/https.

Evidence to note: screenshot of the card showing version 0.0.02.

### Step 2: Open a fixture and read the controls summary

1. Open `http://localhost:8931/hero-card-grid.html`.
2. Click the PixelForge toolbar icon. The popup opens.
3. Read the box at the top that starts with **Before capture**.
4. Hover the mouse over **Capture Section**, then over **Scan Header**.

Expected: the box shows the page title and URL, `Mode: capture`,
`Target: full page`, your viewport size, `High-fidelity: off`, a
"Will inspect" list and a "Never collects" list. Hovering changes the
Mode and Target lines to match the button.

Evidence to note: screenshot of the popup with the Before capture box.

### Step 3: Scan Website

1. In the popup click **Scan Website**.

Expected: the status line says the scan is complete and a summary
shows sections detected plus counts of headings, images, videos,
forms, links and buttons, and the viewport size. The page itself does
not scroll or change.

Evidence to note: the summary numbers.

## Full-page capture

### Step 4: Capture Page with High-fidelity off

1. Make sure the **High-fidelity capture** checkbox in the popup is
   **unticked**.
2. Click **Capture Page**. Keep the popup open and watch the status
   line at the bottom.

Expected: the page scrolls down step by step and back to where it
started. The status line moves through scrolling, reading page
structure with element counts, taking screenshots, then running Responsive Scan at the saved test-width ladder (Chrome shows a "started debugging this
browser" banner during that part; that is expected and it disappears
at the end). The final status says capture is complete. The summary
shows sections, components, assets, evidence counts, limitations
count, responsive widths, screenshot counts and a **Capture QA** line
with pass/fail counts. **Download Blueprint** and **Download Master
Build Prompt (.md)** become clickable.

Evidence to note: screenshot of the final popup summary; write down
the Capture QA counts.

### Step 5: Download and inspect the Blueprint

1. Click **Download Blueprint**. A JSON file downloads.
2. Open it in any text editor and search (Ctrl+F) for these words,
   one at a time: `capture_qa`, `capture_environment`,
   `confidence_summary`, `screenshots`, `Not Detected`,
   `capture_status`.

Expected: every word is found. `capture_status` is `"complete"`.
`capture_qa` contains 21 checks (12 capture/measurement plus 9 responsive), each with `pass`, `fail` or
`not-applicable` and a plain-English detail. `screenshots` contains
entries of type viewport, header, section, footer and full-page; the
full-page entry says Not Detected because High-fidelity was off, and
its reason says section shots are the standard fallback. That is
correct behaviour, not a failure.

Evidence to note: the downloaded file name; any search word not found.

### Step 6: Storage round-trip and badge

1. Close the popup (click anywhere on the page).
2. Click the PixelForge icon again.

Expected: the popup loads the last captured Blueprint by itself, shows
the same summary, and the status says the last captured Blueprint was
loaded. There is no number badge on the toolbar icon (the badge only
appears for picker/pill captures stored while the popup was closed).

Evidence to note: screenshot, or "summary reloaded: yes".

## High-fidelity on, off and failure

### Step 7: Capture Page with High-fidelity on

1. Tick **High-fidelity capture**.
2. Click **Capture Page** and wait for completion.
3. Click **Download Blueprint** and search the file for `hifi_capture`
   and `authored_styles`.

Expected: after the responsive widths, the status line shows the
high-fidelity pass counting key elements. The summary gains a
High-fidelity line. In the Blueprint, `hifi_capture` exists and at
least some components have authored rules with exact units. The
full-page screenshot entry is now captured (method CDP), not Not
Detected. The page looks unchanged afterwards: no hover styles stuck
on, no element left highlighted.

Evidence to note: summary screenshot; full-page entry status.

### Step 8: High-fidelity failure degrades, capture survives

1. Press F12 to open DevTools on the fixture tab. Leave it open.
2. Open the PixelForge popup, keep **High-fidelity capture** ticked,
   click **Capture Page**.

Expected: the base capture still completes. The responsive and/or
high-fidelity pass reports that the debugger could not be used, the
Blueprint limitations say so, and Download still works. Nothing hangs.
Close DevTools afterwards.

Evidence to note: the exact status/limitation wording.

## Section picker

### Step 9: Capture Section with ancestor control

1. Open `http://localhost:8931/hero-card-grid.html`.
2. Open the popup and click **Capture Section**. The popup closes.
3. Move the mouse over one card. A highlight box and a label at the
   top of the page show the candidate tag and size.
4. Press **ArrowUp** once or twice: the highlight grows to the parent
   element and the label changes. Press **ArrowDown**: it shrinks back.
5. Click the element you want.

Expected: the capture runs, a "1" badge appears on the PixelForge
toolbar icon, and reopening the popup loads a Blueprint with exactly
one section and clears the badge. The summary Capture QA line is
present.

Evidence to note: label text before/after ArrowUp; badge seen yes/no.

### Step 10: Picker cancel with Esc

1. Click **Capture Section** again, hover the page, press **Esc**.

Expected: the highlight and label disappear, no capture is stored,
the previous Blueprint is still the one loaded when you reopen the
popup, and no badge appears.

Evidence to note: pass/fail only.

## Header and footer modes

### Step 11: Scan Header and Scan Footer (auto-detected)

1. Open `http://localhost:8931/header-dropdown-nav.html`.
2. Popup: click **Scan Header**. Wait for the status line.
3. Open `http://localhost:8931/footer-columns.html`.
4. Popup: click **Scan Footer**.

Expected: each status says the header/footer was captured from the
auto-detected candidate, after first naming the detected candidate.
The downloaded Blueprint holds a `header` (or `footer`) record with a
logo/nav structure (or footer columns), and a header/footer
screenshot entry. Note the known screenshot difference: these button
captures take the viewport shot before scrolling, like Capture Page.

Evidence to note: both status lines.

### Step 12: Pick Header and Pick Footer (you choose)

1. Back on `header-dropdown-nav.html`, popup: click **Pick Header**.
2. Click the header element on the page (ArrowUp if the highlight is
   smaller than the whole header).
3. Reopen the popup and download the Blueprint. Search for
   `user-selected`.

Expected: the Blueprint header record is present and its selection
evidence says user-selected (Source). Repeat with **Pick Footer** on
`footer-columns.html` if time allows. Picker captures take their
viewport screenshot after scroll restore, not before scrolling; the
shot `captured_at` time shows this. That difference is documented
behaviour, not a bug.

Evidence to note: `user-selected` found yes/no.

### Step 13: Page with no header: honest Not Detected

1. Open `http://localhost:8931/flex-row.html` (it has no header or
   footer landmark).
2. Popup: click **Scan Header**.

Expected: the status says no header was detected, Not Detected,
nothing guessed, and suggests Pick Header. No random section is
presented as the header.

Evidence to note: the status wording.

## Pill bar

### Step 14: Show the pill bar and read its controls summary

1. Open `http://localhost:8931/hero-card-grid.html`.
2. Popup: click **Show PixelForge Bar**. The popup closes.

Expected: a floating bar appears at the bottom center of the page
with buttons Scan Section, Scan Full Page, Scan Header, Scan Footer,
Pick Header, Pick Footer, Cancel (disabled), Responsive Scan,
Open State, Arm Open State (5s), Clear Capture and Export Master Prompt, plus a controls summary above them
showing page, mode, target, viewport and High-fidelity off. The bar
can be dragged by its PixelForge brand handle. Page content under it
is not broken or restyled.

Evidence to note: screenshot of the bar on the page.

### Step 15: Pill Scan Full Page

1. Click **Scan Full Page** in the bar and watch its status line.

Expected: progress text updates (scrolling, reading structure), then a
summary like "Full page captured: N sections + header + footer, QA
X pass / Y fail". The page scrolls and returns. This capture's
viewport screenshot is taken before scrolling, same as the popup:
the bar asks the service worker to shoot first.

Evidence to note: final status text.

### Step 16: Pill Scan Header, Scan Footer, Responsive Scan, Export

1. Click **Scan Header**, wait for its status. Then **Scan Footer**.
2. Click **Scan Full Page** again so a full Blueprint is stored.
3. Hover **Responsive Scan** and read the pre-run summary, then click **Responsive Scan**. Chrome shows the debugging banner.
4. Click **Export Master Prompt**.

Expected: header/footer statuses match Step 11 wording. The pre-run
summary names the ladder test widths (test samples, not breakpoints),
the debugger use and the no-debugger fallback. Responsive Scan ends
with a completion summary (tested widths, changes found, thresholds
confirmed versus bounded, Not Detected items) and your viewport
returns to normal size with no debugging banner left. Export downloads
`pixelforge-master-prompt.md`; open it and confirm it has section
parts, a limitations part and a "Capture QA self-checks" line, and
never recommends an HTML widget.

Evidence to note: widths line; prompt file name.

### Step 17: Close and reopen the pill bar

1. Click the **x** on the bar. Then popup: **Show PixelForge Bar**.

Expected: the bar disappears completely, then reappears fresh with
working buttons. Only one bar exists at a time.

Evidence to note: pass/fail only.

## Cancel paths

### Step 18: Cancel from the popup

1. Open `http://localhost:8931/sticky-header.html` (a long page).
2. Popup: click **Capture Page**, then quickly click
   **Cancel Capture** while it is scrolling or measuring.

Expected: the status says the capture was cancelled and the partial
Blueprint is marked cancelled, not complete. The page scroll position
is restored, the debugging banner (if shown) disappears, and the
summary shows "Capture status: cancelled". Downloading the Blueprint
shows `capture_status: "cancelled"` and a Capture QA failure for
requested-area-captured. A cancelled capture is never presented as
complete.

Evidence to note: status wording; which phase you cancelled in.

### Step 19: Cancel from the pill bar

1. On the same long page, show the pill bar, click **Scan Full Page**,
   then quickly click **Cancel** in the bar.

Expected: same honesty as Step 18 in the bar's status line: partial,
marked cancelled, scroll restored.

Evidence to note: status wording.

## Clear capture

### Step 20: Clear Stored Capture (popup) and Clear Capture (pill)

1. After any successful capture, popup: click **Clear Stored
   Capture**. Read the status line.
2. Close and reopen the popup.
3. Show the pill bar, capture something small (Scan Header), then
   click **Clear Capture** in the bar, then **Export Master Prompt**.

Expected: the popup status confirms Blueprint, screenshots and
compare marks were deleted and settings kept. Reopening shows no
loaded Blueprint and Download buttons disabled. After the pill clear,
Export says no capture is stored yet instead of exporting stale data.
Your High-fidelity checkbox state and WordPress fields are unchanged.

Evidence to note: both status lines.

## Privacy and honest-labelling spot checks

### Step 21: Form values are never captured

1. Open `http://localhost:8931/form.html`. Do not type anything, do
   not submit. The form is pre-filled on purpose.
2. Popup: **Capture Page**, then **Download Blueprint**.
3. In the downloaded file search for `SECRET` and for `password`
   field values: search `SECRET` first.

Expected: `SECRET` is not found anywhere. The form structure (labels,
placeholders, required flags, field types) is present, hidden and
password fields contribute no values, and `capture_record.privacy`
says form values were never read. The screenshot may show the form as
you saw it; that is your own view and is never extracted as data.

Evidence to note: "`SECRET` not found" or the line where it was found
(that would be a serious failure; report it exactly).

### Step 22: Token URLs stripped, visible contact text kept

1. Open `http://localhost:8931/privacy-url-contact.html`.
2. Capture Page, download the Blueprint, search for `token=`.

Expected: no `token=` (or session/signature) parameter survives in any
recorded URL; ordinary parameters such as `utm_source` may remain.
The visible email/phone text on the page is kept as design content.
`capture_record.privacy` counts how many parameters were stripped.

Evidence to note: stripped count.

### Step 23: Overlays recorded, not hidden

1. Open `http://localhost:8931/cookie-banner-overlay.html`.
2. Capture Page, download the Blueprint, search for `overlays`.

Expected: the cookie banner and chat button are inventoried in
`overlays` and named in the screenshot normalization record. They were
not clicked, hidden or removed during capture; the page still shows
them afterwards exactly as before.

Evidence to note: overlay count.

### Step 24: Shadow DOM and iframes labelled honestly

1. Open `http://localhost:8931/shadow-dom.html`, Capture Page,
   download, search for `shadow`.
2. Open `http://localhost:8931/iframe-same-origin.html`, Capture
   Page, download, search for `iframe`.
3. Open `http://localhost:8931/iframe-cross-origin.html`, Capture
   Page, download, search for `iframe`.

Expected: the open shadow root's heading/text/button are captured;
the closed shadow host is labelled possible-closed Not Detected, not
invented. Both iframes are record-only: src, title and size recorded,
interior Not Detected with a reason, same-origin included (decision
D7). The cross-origin fixture as shipped points at a reserved
`.invalid` host and loads nothing, so this step proves the labelling,
not a live cross-origin read; a true cross-origin check needs a
second local server on another port serving a copied fixture, and is
optional.

Evidence to note: the Not Detected reasons you found.

### Step 25: Hidden menu and caps stay honest

1. Open `http://localhost:8931/hidden-menu.html`, Capture Page,
   download, search for `hidden_elements`.
2. Open `http://localhost:8931/long-text.html`, Capture Page,
   download, search for `text_truncated`.

Expected: the hidden menu is listed in the hidden inventory with a
reason (display-none) and its inner text is not harvested as visible
content. The long paragraph is truncated at 500 characters with
`text_truncated` true. Neither case silently disappears.

Evidence to note: hidden count; text_truncated found yes/no.

## Manual compare stays separate

### Step 26: Screenshot Compare (manual tool)

1. On any fixture, popup: click **Mark as Source**.
2. Scroll the page a little, reopen the popup, click **Mark as
   Clone**, then **Compare Screenshots**.

Expected: a mismatch percentage and a plain verdict appear, with the
URL and time of both marks. This manual compare is separate from the
capture-time screenshot engine; using it does not change the stored
Blueprint, and Clear Stored Capture deletes the marks.

Evidence to note: percentage shown.

## Popup summary final check

### Step 27: One clean end-to-end run

1. Open `http://localhost:8931/index.html`, follow the link to
   `hero-card-grid.html`.
2. Popup: untick High-fidelity, **Capture Page**, wait, read the
   whole summary top to bottom.

Expected: summary lines for page, sections, components, assets,
evidence counts, limitations, responsive widths, screenshots and
Capture QA, in that order, with no overlapping or cut-off text, and
the status line readable. The popup never covers the page in a way
that blocks reading the status.

Evidence to note: final summary screenshot. This screenshot plus your
notes are the T3 evidence.

## Phase 2 responsive behaviour (Steps 28-40, same combined session)

Keep the same fixture server running. Exact button names below are
the current popup and pill bar labels. For every step, record pass or
fail plus the evidence named; a failure is logged, not quietly
retried (see the failure report template at the end).

### Step 28: Responsive Scan pre-run summary and ladder settings (popup)

1. Open `http://localhost:8931/responsive-nav.html`.
2. Open the popup and read the **Responsive Scan** box.
3. Change **Test-width ladder** to **Wide**, then back to
   **Standard**. Choose **Custom widths**, type `1440, abc, 100`,
   and click **Save Ladder**.
4. Type `1440, 1024, 768, 375`, click **Save Ladder**, close and
   reopen the popup.

Expected: the summary names the test widths (test samples, not
breakpoints), the ladder name/source, the Chrome debugger use and
banner, emulation restore/detach, and that standard capture remains
available without Responsive Scan. The invalid custom ladder is
rejected with a reason before any run or save and is not saved. The
valid custom ladder saves, and after reopening the popup it is still
selected with widths 1440, 1024, 768, 375.

Evidence to note: screenshot of the Responsive Scan box; the exact
rejection wording; the ladder shown after reopening.

### Step 29: Ladder run on a responsive fixture, nav transition

1. With the custom ladder from Step 28 saved, click **Capture Page**
   on `responsive-nav.html` and watch the status line.
2. Click **Download Blueprint** and search for `nav_modes`,
   `observed_changes` and `responsive_capture`.

Expected: progress reads "Responsive Scan: testing width N px
(i of 4; test sample, not a breakpoint...)". The completion summary
reports tested widths 1440, 1024, 768, 375, a change count, threshold
counts and Not Detected items. In the Blueprint, `nav_modes` shows
full-nav at the wide tested widths and toggle at 768px and below,
and the nav change is one bounded range between two tested widths,
never an exact width claimed from samples alone. The page is back to
normal width afterwards with no debugging banner left.

Evidence to note: completion summary text; the nav_modes values.

### Step 30: Authored threshold confirmation visible in output

1. Still on `responsive-nav.html`, download the Master Build Prompt
   (**Download Main Page Guide (.md)**) and open Part 1.
2. Search the Blueprint for `breakpoint_summary`.

Expected: the prompt lists the four classes separately: widths
tested, authored breakpoint confirmed 900px (max-width, Source)
because behaviour differs on both sides, observed change ranges, and
the baseline Elementor device model labelled unverified for the
target. No sentence tells you to set baseline values (for example
1366px) as confirmed target settings. A mapping for the 900px
behaviour recommends a scoped CSS media query at 900px and says
Phase 4 generates the CSS.

Evidence to note: the Part 1 responsive lines (screenshot or copy).

### Step 31: Bounded range wording on the fluid fixture

1. Open `http://localhost:8931/responsive-fluid.html`.
2. Popup: set the ladder back to **Standard**, click **Save
   Ladder**, then **Capture Page**.
3. Download the Blueprint and prompt; search for `thresholds` and
   "Observed change range".

Expected: the fluid page has no media queries, so no authored
threshold is confirmed or invented. Any observed change is a bounded
range between two tested widths with the exact threshold Not
Detected, or a fluid record over its observed range. No ladder width
is ever called a breakpoint.

Evidence to note: threshold records found, or "none, bounded/fluid
only" with the wording.

### Step 32: Grid/flex and footer stacking changes

1. Open `http://localhost:8931/responsive-grid-flex.html`, click
   **Capture Page**, download the Blueprint and prompt.
2. Repeat on `http://localhost:8931/responsive-footer-type.html`.

Expected: observed changes include the card grid column change and
the flex row-to-column stacking (grid-flex), and footer column
stacking plus typography step-down on the footer fixture, each
bounded by tested widths and summarised per section in the prompt
tablet/mobile lines. Confirmed authored thresholds (900px, 700px,
560px/520px as applicable) appear only where behaviour on both sides
confirms them.

Evidence to note: change categories found per fixture.

### Step 33: User-opened dropdown state capture (popup, armed)

1. Open `http://localhost:8931/header-dropdown-nav.html` and click
   **Capture Page** first so a Blueprint is stored.
2. In the popup type `Services dropdown` in **Open state name
   (optional)** and click **Capture Open State (5s delay)**.
3. The popup closes or counts down: hover the **Services** menu item
   by hand so its dropdown opens, and keep it open until capture
   finishes. This manual capture must not click anything for you.
4. Reopen the popup, download the Blueprint, search `open_states`.

Expected: status says an open state was captured (dropdown) with a
screenshot reference, or honestly says none was detected if the menu
closed in time. The record says user-opened, extension_clicked
false, with the width it was captured at. Inventoried states not
captured remain listed as not captured.

Evidence to note: status wording; screenshot reference if shown.

### Step 34: User-opened accordion state and closed-menu honesty (pill)

1. Open `http://localhost:8931/accordion.html`, show the pill bar
   (**Show PixelForge Bar**), click **Scan Full Page**.
2. Click the second FAQ question by hand so it opens, then click
   **Open State** in the bar.
3. Close it again by hand and click **Open State** once more.

Expected: the first capture records the accordion state you opened.
The second does not report a closed accordion as captured open; it
either records only states still open or says no open state was
detected. This manual flow clicks nothing in either case.

Evidence to note: both status lines.

### Step 35: Width screenshots at key widths

1. Open `http://localhost:8931/responsive-grid-flex.html`, set the
   Standard ladder, **Capture Page**, download the Blueprint.
2. Search for `width-viewport`, `width-header` and
   `screenshot_plan`.

Expected: width screenshot entries exist only at key widths that
were tested (1440, 1024, 768, 375 on Standard), viewport plus header
at each, each with its test width, method and normalization
reference, or an explicit Not Detected entry with a reason. No shot
is planned at an untested width. Change/threshold records reference
the shots that evidence them or say explicitly that none does.

Evidence to note: entry types and widths found; any Not Detected
reasons.

### Step 36: Debugger-denied fallback

1. Open `http://localhost:8931/responsive-nav.html`. Press F12 to
   open DevTools and leave it open.
2. Popup: click **Capture Page**.

Expected: the base capture still completes and downloads. Responsive
Scan reports in plain language that test widths were not measured
because DevTools/another debugger is attached, responsive data is
Not Detected with the reason, and authored media-query evidence (if
read) is labelled authored-unverified. Nothing hangs and no values
are guessed from the base viewport. Close DevTools afterwards.

Evidence to note: exact status/limitation wording.

### Step 37: Cancel mid-ladder

1. Open `http://localhost:8931/responsive-grid-flex.html`, set the
   **Wide** ladder and **Save Ladder**.
2. Click **Capture Page**, then click **Cancel Capture** while the
   status line is testing widths.

Expected: the result is clearly partial/cancelled, never complete:
completed widths are kept, the rest are Not Detected, the summary
says partial, emulation is restored (page back to normal width) and
no debugging banner is left. Restore the Standard ladder afterwards.

Evidence to note: status wording; which width you cancelled at.

### Step 38: Emulation restored after a full run

1. On any responsive fixture, note the page width (resize marker or
   the controls summary viewport), run **Capture Page** to
   completion, then reopen the popup and read **Before capture**.

Expected: the viewport is exactly what it was before the run, the
page scroll position is restored, no "started debugging this
browser" banner remains, and no hover or emulation state is stuck.

Evidence to note: viewport before and after.

### Step 39: Pill Responsive Scan parity and prompt checklist widths

1. On `responsive-nav.html`, show the pill bar, hover **Responsive
   Scan** and read the summary, then click **Responsive Scan**.
2. Click **Export Master Prompt**, open the QA checklist at the end.

Expected: the pill pre-run summary matches the popup wording (same
ladder, debugger notice, fallback). The completion summary matches
the popup shape. The prompt checklist compares only at widths
actually tested (plus one pixel either side of a confirmed authored
threshold); no untested width is presented as tested.

Evidence to note: pill summary screenshot; checklist line.

### Step 40: Clear removes responsive data and width/state shots

1. After Steps 33-35, popup: click **Clear Stored Capture**.
2. Reopen the popup and try **Responsive Scan** and **Download
   Blueprint**.

Expected: clear confirms Blueprint, screenshots and compare marks
deleted, settings kept (your saved ladder survives). Download is
disabled and Responsive Scan says no capture is stored yet instead
of reusing stale responsive data.

Evidence to note: clear status wording; ladder still saved yes/no.


## Auto-menu behaviour (Steps 41-46, same combined session)

Owner order 2026-12-10: Responsive Scan auto-opens the
mobile/tablet menu by clicking only a confidently identified
menu toggle at collapsed-nav widths, captures it, closes it and
verifies closed. No manual step. The Device View preview is
deferred by owner; there are no preview steps in this protocol.

### Step 41: Hamburger auto-open, capture, close verified (popup)

1. Open `http://localhost:8931/device-view-hamburger.html`, set
   the Standard ladder, click **Capture Page** and watch the page
   during Responsive Scan. Do not touch the menu yourself.
2. Download the Blueprint and search `auto_attempts` and
   `auto-toggle`. Download the prompt and find the header
   per-device table.

Expected: during the scan the menu visibly opens and closes by
itself at collapsed widths and is closed when the scan ends, with
no debugging banner left and the page back at normal width. The
completion summary names the mobile/tablet menu captures.
`auto_attempts` records captured attempts at collapsed widths
with detection signals, score and `close_verified: true`;
captures carry `method: "auto-toggle"` and a
`shot-state-auto-<width>` screenshot reference. The prompt
header device table has a Menu state row saying auto-opened
menu captured, close verified at tablet/mobile columns.

Evidence to note: completion summary wording; attempt widths
and statuses; screenshot ids; menu closed at end yes/no.

### Step 42: Mega menu auto-capture

1. Open `http://localhost:8931/device-view-mega-menu.html`,
   click **Capture Page**, download the Blueprint, search
   `auto-toggle`.

Expected: the mega panel is auto-opened at collapsed widths,
captured with its column/group structure, closed and verified;
no link inside the panel is clicked and the page does not
navigate.

Evidence to note: captured state kind and group count; close
verified yes/no.

### Step 43: No-toggle header is Not Detected, nothing guess-clicked

1. Open `http://localhost:8931/device-view-no-toggle.html`,
   click **Capture Page**, download the Blueprint, search
   `auto_attempts`.

Expected: attempts at collapsed widths are `not-detected` with
the reason and refused candidates (logo/login/contact links)
recorded; the page never navigates, no link is clicked, and no
open-menu capture is claimed.

Evidence to note: attempt statuses and refusal reasons; page
URL unchanged yes/no.

### Step 44: Navigating toggle aborts and restores

1. Open `http://localhost:8931/device-view-navigating-toggle.html`,
   click **Capture Page** and watch the tab. Download the
   Blueprint and search `navigation-aborted`.

Expected: the toggle click navigates, PixelForge aborts that
attempt, records `navigation-aborted` with from/to URLs, and
restores the tab to the navigating-toggle fixture; no open-menu
capture is claimed from that click, emulation is restored and
no debugging banner is left. If restore fails, the record says
so and remaining widths are not tested on the wrong page;
report that as a failure with the exact wording.

Evidence to note: final tab URL; navigation record wording;
restored yes/no.

### Step 45: Pill Responsive Scan auto-menu parity

1. On `device-view-hamburger.html`, show the pill bar, hover
   **Responsive Scan** and read the summary, then click
   **Responsive Scan**. Do not touch the menu.
2. Click **Export Master Prompt** and find the Menu state row.

Expected: the pill pre-run summary matches the popup wording
including the auto-menu toggle-only rule; the menu auto-opens,
is captured, closes and verifies exactly as in Step 41; the
completion summary names the menu captures; the prompt Menu
state row matches.

Evidence to note: pill summary screenshot; completion wording.

### Step 46: Manual Capture Open State still works after auto-menu

1. After Step 41, open `http://localhost:8931/accordion.html`,
   click **Capture Open State (5s delay)**, open an accordion
   item by hand during the delay.
2. Download the Blueprint and search `user-opened`.

Expected: the manual capture records the accordion with
`method: "user-opened"` and `extension_clicked: false`, beside
any auto-toggle captures; the manual flow clicked nothing.

Evidence to note: manual capture method and status wording.

## Phase 3 knowledge behaviour (Steps 47-59, same combined session)

Phase 3 taught PixelForge to decide from a versioned Knowledge
Pack, to ask what the destination Elementor site has (or read
signals on a page you designate), and to label everything else
unverified for the target. These steps check that behaviour in
the popup, the pill bar and the exported prompt. The target
fixtures (`target-*.html`) are local pages with Elementor-like
markup; they are not real Elementor sites, and no step logs in
anywhere. Run the steps in order: later steps reuse the target
profile earlier steps save and clear.

### Step 47: Target controls start unknown

1. Open `http://localhost:8931/hero-card-grid.html`, click the
   PixelForge toolbar icon, and scroll to the
   **Target Elementor site (optional)** section.
2. If a target profile from an earlier run is shown, click
   **Clear Target Profile** first, then close and reopen the
   popup and return to the section.

Expected: the summary line starts "Target:" and calls
Elementor, Pro, Custom CSS, Theme Builder, Editor and
Breakpoints unverified, with no designated-page signal reading
stored. Version fields are blank, every dropdown shows **Unknown** (Editor mode: **Unknown
(classic plan, unverified)**), and capture/export buttons work exactly as
before with the target entirely unknown.

Evidence to note: screenshot of the Target Elementor site
section; the exact summary line.

### Step 48: Invalid declaration is rejected, nothing saved

1. In **Elementor version (blank if unknown)** type `abc`.
2. In **Enabled breakpoints (blank if unknown)** type
   `mobile=767, mobile=800`.
3. Click **Save Target Profile**.

Expected: a message under the buttons rejects the input with
reasons naming the unreadable version and the duplicate
breakpoint mode. The summary line still shows the target
unverified: nothing was saved. Clear both fields afterwards.

Evidence to note: exact rejection wording; summary line after
the rejected save.

### Step 49: Declared target saves and persists as user-declared

1. Set **Elementor version** to `4.4.3`, **Elementor Pro** to
   **Present**, **Elementor Pro version** to `4.4.2`,
   **Custom CSS availability** to **Available**,
   **Theme Builder availability** to **Available**, and
   **Enabled breakpoints** to `mobile=767, tablet=1024`.
2. Click **Save Target Profile**, close the popup, reopen it.

Expected: the save message says the profile is saved on this
device and declared facts stay labelled user-declared. After
reopening, the fields show the same values and the summary
line names each fact with "(user-declared)". Nothing calls a
declared fact detected.

Evidence to note: summary line before and after reopening;
save message wording.

### Step 50: Unknown-target export wording and pack identity

1. Click **Clear Target Profile**.
2. Open `http://localhost:8931/form.html`, click **Capture
   Page**, then **Download Main Page Guide (.md)** and open
   the prompt. Find Part 1 and the Form widget block.

Expected: Part 1 states the Knowledge Pack version
`kp-e4.4.3-pro4.4.2-20261210-76ff1bd287d4`, the baseline
environment it was observed in, that baseline facts are
unverified for the target and are not target settings, and
asks you to confirm the target Elementor and Pro versions.
The Form block carries a Knowledge source line naming the pack
record, its behaviour coverage and decision confidence, and
flags the Pro widget and any Custom CSS block as unverified
for the target. No line presents baseline versions or
breakpoints as your site settings.

Evidence to note: the Part 1 pack identity lines; the Form
block Knowledge source line; one unverified flag line.

### Step 51: Declared no-Pro export wording and earned addon justification

1. In the popup Target Elementor site section set **Elementor
   Pro** to **Absent**, leave the Pro version blank,
   and click **Save Target Profile**.
2. On `form.html` click **Capture Page** again, download the
   prompt, and find the form instructions and the mapping
   summary in the limitations part.

Expected: the prompt no longer instructs building with the
Pro Form widget as if Pro were available. It records the
declared absence (user-declared, not detected), gives the
fallback, and shows exactly one addon dependency discussion
for the form with its justification: trigger evidence, why
native controls cannot cover it, dependency cost, category
first with brand names only as examples, and the no-addon
fallback. The mapping summary counts match the blocks.

Evidence to note: the form fallback wording; the addon
justification lines; the mapping summary counts.

### Step 52: Addon justification absent where not earned

1. Set **Elementor Pro** back to **Present** with Pro
   version `4.4.2`, click **Save Target Profile**.
2. Open `hero-card-grid.html`, click **Capture Page**,
   download the prompt, and search it for "addon".

Expected: no addon dependency is recommended for the hero and
card content. The mapping summary reports zero addon
dependencies (or the equivalent no-addon line), and no brand
name appears as a recommendation. Native widget blocks carry
Knowledge source lines, and Custom CSS appears only as scoped
gap blocks starting with the `selector` keyword.

Evidence to note: the mapping summary addon count; search
result for "addon".

### Step 53: Read Target Signals on the classic target fixture

1. Click **Clear Target Profile**.
2. Open `http://localhost:8931/target-elementor-classic.html`,
   open the popup, and click **Read Target Signals From This
   Page**. Do not click anything on the page itself.

Expected: the summary reports designated-page signals
detected with widgets observed rendered there, presence only,
never a full registry. Pro and Theme Builder are described as
suggested or observed there, not as a registry or licence
fact; version hints, if shown, stay suggestions. The page does
not navigate, no form is submitted, and the pre-filled email
value on the fixture never appears in the summary. Download
the Blueprint after a **Capture Page** and search
`elementor_environment`: detected and declared sources are
separate, and the recorded designated-page URL carries no
query string.

Evidence to note: summary line after reading; the
`designated_page` record; confirmation the page URL did not
change.

### Step 54: Non-Elementor and ambiguous fixtures stay honest

1. Open `http://localhost:8931/target-non-elementor.html` and
   click **Read Target Signals From This Page**.
2. Open `http://localhost:8931/target-ambiguous.html` and
   click **Read Target Signals From This Page** again.

Expected: the first reading reports no Elementor signals
observed (Not Detected, never proof the site has no
Elementor) and the target stays ask-and-label. The second
reports weak or ambiguous signals only and still does not
claim a version, registry, breakpoint set or Custom CSS
availability.

Evidence to note: both summary lines, word for word.

### Step 55: Atomic target fixture warns, classic plan labelled

1. Open `http://localhost:8931/target-atomic.html` and click
   **Read Target Signals From This Page**.
2. Click **Capture Page**, download the prompt, and search it
   for "Atomic".

Expected: the reading reports Atomic elements observed, and
the prompt warns that the plan is classic containers and
widgets, that Atomic widgets are excluded, and that no
setting was changed on any site. No Atomic widget is
recommended anywhere in the prompt.

Evidence to note: summary line; the Atomic warning lines.

### Step 56: Pill target summary and signal reading parity

1. On `target-elementor-classic.html`, click **Show
   PixelForge Bar** in the popup. Read the pill target summary
   line.
2. Click **Read Target Signals** in the pill bar, then
   **Export Master Prompt** and open the prompt Part 1.

Expected: the pill summary matches the popup summary wording
for the same stored profile and says declared facts are
changed in the popup (Target Elementor site). The pill
reading designates the page it is on, reads passively, and
the exported prompt carries the same pack identity and target
wording as a popup export. Declaration editing stays
popup-only, stated in the summary itself.

Evidence to note: pill summary screenshot; Part 1 target
lines from the pill export.

### Step 57: Clear Target Profile keeps the stored capture

1. Save any declared target profile (Step 49 values), capture
   `hero-card-grid.html`, then click **Clear Target Profile**.
2. Reopen the popup.

Expected: the clear message says the stored target profile
was cleared from this device and exports already made keep
their snapshot. The target summary is unverified again, the
declaration fields are back to unknown defaults, and
**Download Blueprint** is still enabled: the stored capture
survived a target-only clear.

Evidence to note: clear message wording; summary line;
Download Blueprint enabled yes/no.

### Step 58: Clear Stored Capture also removes the target profile

1. Save a declared target profile again, and note your saved
   responsive ladder.
2. Click **Clear Stored Capture**, then reopen the popup and
   read the Target Elementor site section.

Expected: the status says the stored capture and the stored
target profile (with any designated-page detection) were
deleted from this device, other settings kept, and exports
already made keep their snapshot. The target summary is
unverified, declaration fields are unknown defaults,
**Download Blueprint** is disabled, and your saved ladder is
unchanged.

Evidence to note: clear status wording; target summary line;
ladder still saved yes/no.

### Step 59: Knowledge honesty spot-check in the Blueprint

1. With the target unknown (after Step 58), capture
   `hero-card-grid.html` and **Download Blueprint**.
2. Search the JSON for `elementor_knowledge_version`,
   `mapping_decisions`, `elementor_environment` and
   `capture_qa`.

Expected: the knowledge version record names the pack version
and fingerprint with baseline status unverified-for-target;
mapping decisions carry six recorded checks, chosen structure,
confidence and pack version per decision; the environment
record labels the target not-declared; capture QA includes
the mapping check family with pass, fail or not-applicable
per check. The HTML widget is never a chosen widget.

Evidence to note: the four records found; mapping QA counts;
any decision without a pack version (there should be none).

## Phase 4 CSS translation steps (Steps 60-64)

These steps check the CSS Translation Engine in the export only:
no step asks you to paste anything into a live site, log in, or
submit a form. Search the downloaded prompt and Blueprint text;
the fixture pages are the same local set served above.

### Step 60: Pattern gap block placement (layered backgrounds)

1. Open `http://localhost:8931/layered-backgrounds.html`.
2. In the popup, tick **High-fidelity capture**, click
   **Capture Page**, then click
   **Download Main Page Guide (.md)**.
3. Search the prompt for "Custom CSS gap" and for
   "CSS translation summary".

Expected: at least one gap block covers a background pattern or
multi-layer limitation and carries, in order, the limitation,
the gap classification, a Placement line with the hierarchy path
and Advanced > Custom CSS, a class assignment line (required
with the exact PixelForge-suggested class, or no class needed),
the Selector line stating the block uses the selector keyword
with no source selector pasted, the Responsive behaviour line,
and the Left to native controls line. The fenced CSS itself
starts every rule from `selector` and contains no source class
name from the fixture (for example no `.pattern` or `.blend`
selector), no `@import` and no `@keyframes`. Padding, radius
and other native-carried properties are named as native
settings or left-to-native, not duplicated inside the CSS. The
CSS translation summary counts reconcile with the gap blocks in
the prompt.

Evidence to note: one full gap block copied word for word; the
CSS translation summary lines.

### Step 61: Hostile pseudo filtering visible in the export

1. Open `http://localhost:8931/gradient-overlay-pseudo.html`.
2. With **High-fidelity capture** ticked, click **Capture
   Page**, then **Download Main Page Guide (.md)** and
   **Download Blueprint**.
3. Search both files for `::before`, `behavior`, `@import`,
   `@keyframes` and `token=`.

Expected: pseudo-element decoration gap blocks are scoped like
`selector ...::before` (or `::after`) with the decoration
declarations kept, and the prompt states the pseudo content is
decoration, never page copy. No `behavior`, `-moz-binding`,
`expression(`, `@import`, `@keyframes` or token-bearing URL
parameter appears in any generated CSS block, the prompt CSS
sections or the Blueprint `css_translations` records. If the
fixture authored CSS carried anything unsafe, the gap block
names the unsafe-rule filtering drops and the Blueprint record
lists each drop with its reason; if nothing was dropped, the
summary drop count says so honestly instead of inventing drops.

Evidence to note: one pseudo gap block; the search results for
the five terms (each should be absent from generated CSS).

### Step 62: Responsive media block with honest labelling

1. Open `http://localhost:8931/responsive-fluid.html`.
2. Click **Capture Page** (Responsive Scan runs at the saved
   ladder), then **Download Main Page Guide (.md)**.
3. Search the prompt for `@media` inside fenced CSS blocks and
   for "Responsive behaviour: media-scoped".

Expected: any responsive gap CSS is wrapped in a scoped
`@media` block whose rule still starts from `selector`, with
the exact measured device value. The Responsive behaviour line
labels the basis honestly: a confirmed authored threshold at
exactly that value (Source), a target-declared device value
(user-declared), or a baseline device media query unverified
for the target. No exact breakpoint is claimed from bounded or
inferred evidence, and the desktop base value stays a native
setting. If this capture produced no responsive CSS block, the
summary media-scoped count is 0 and the responsive differences
are still recorded as native device settings or labelled
limitations, never silently absent.

Evidence to note: the media block and its Responsive behaviour
line, or the summary lines showing zero media-scoped blocks.

### Step 63: Unfillable and reference-only wording

1. In the popup Target Elementor site section, set **Custom CSS
   availability** to **Unavailable** and click **Save Target
   Profile**.
2. Open `http://localhost:8931/layered-backgrounds.html`,
   click **Capture Page**, then
   **Download Main Page Guide (.md)**.
3. Search the prompt for "reference only" and "unfillable".
4. Afterwards click **Clear Target Profile** so later steps
   start from the unknown target again.

Expected: gap blocks that carry CSS are reference-only: the
wording says Custom CSS is not available on the target, do not
paste the reference CSS into Advanced > Custom CSS, the
Placement line is marked reference only (do not paste), and a
native approximation plus an addon alternative are named. Any
gap with no pasteable CSS is an unfillable block with its
limitation, the reason no CSS is emitted, and the native
approximation; there is no empty paste block anywhere. The CSS
translation summary counts reference-only and unfillable gaps
separately from emitted blocks.

Evidence to note: one reference-only block and, if present, one
unfillable block, copied word for word; confirmation the target
profile was cleared afterwards.

### Step 64: Popup and pill CSS summary parity, CSS QA in the Blueprint

1. Open `http://localhost:8931/gradient-overlay-pseudo.html`
   and click **Capture Page** in the popup. Read the summary CSS
   translation line.
2. Click **Download Main Page Guide (.md)** and read the
   status line and the refreshed summary CSS translation line.
3. Click **Download Blueprint** and search the JSON for
   `css_translations` and `css_counts`.
4. Without capturing again, click **Show PixelForge Bar** and
   then **Export Build Guides** in the pill bar, so the pill
   exports the same stored Blueprint. Read the pill status line.

Expected: after Capture Page the CSS line honestly says
translation is not recorded yet and claims no count, because
mapping has not run. After the prompt download, the popup
status and summary carry the CSS translation line with the real
counts (CSS blocks, unfillable gaps, sanitization drops), and
the pill status after exporting the same stored Blueprint
carries the identical line word for word, with the same counts
as the prompt CSS translation summary. The Blueprint
`css_translations` field is recorded with one record per gap
(limitation, placement, sanitization verdicts, gate state),
and `capture_qa` includes the css check family with
`css_counts`; any CSS QA failure also appears as a CSS QA
limitation in the Blueprint and in the prompt limitations.

Evidence to note: the CSS line before and after the popup
download and after the pill export, word for word;
`css_counts` from the Blueprint; any CSS QA limitation lines
(there should be none on a clean fixture run).

## Phase 5 Asset Library steps (Steps 65-70)

These steps check the Asset Library on the local asset fixtures
only. Downloads in these steps save fixture files from
`localhost` to your Downloads folder; no step asks you to
download from a real third-party site, log in, or submit a
form. Licence for every fixture file is still shown as unknown,
because the extension never claims rights.

### Step 65: Asset panel grouping and statuses (rich media)

1. Open `http://localhost:8931/assets-rich-media.html` and
   click **Capture Page** in the popup, then click
   **Download Main Page Guide (.md)** so mapping runs.
2. Reopen the popup and read the **Asset Library** panel: the
   summary line, the grouped list, and each asset row.

Expected: assets are grouped by Header, page sections, Footer
and page-level use; each row shows asset id, kind, status,
usage locations and reuse where an asset appears more than
once. Remote files show `not_verified` (discovered, not
downloaded); inline SVG shows `inline_vector`; nothing shows
`downloaded` before you click a download button. Thumbnails
are lazy previews; private or token-bearing URLs are never
previewed. The summary counts match the rows.

Evidence to note: the asset summary line word for word; one
reused asset row with all its usage locations; any status
other than `not_verified`/`inline_vector`/`generated_css`/
`external_embed` before any download click (there should be
none).

### Step 66: Manifest JSON and CSV export

1. With the Step 65 capture still stored, click
   **Download Asset Manifest (JSON)**, then
   **Download Asset Manifest (CSV)**.
2. Open both files and compare them with the panel.

Expected: the JSON manifest carries schema version, capture
id, source URL, summary counts, one entry per library asset
(id, kind, classification, original URL, dimensions, alt,
used_in locations, variants, download status, provenance with
licence unknown, suggested Elementor target) plus the excluded
list with reasons. The CSV has one row per library asset with
the same ids and statuses. No token values appear in either
file, and counts reconcile with the panel summary.

Evidence to note: manifest summary counts; one full JSON asset
entry; the CSV header row and row count.

### Step 67: Per-asset download success and recorded status

1. In the Asset Library panel, click **Download** on one
   same-origin image asset from the fixture.
2. Reopen the popup and check that asset row again, then click
   **Download Blueprint** and search the JSON for that asset id.

Expected: the file saves to Downloads with a sanitized
filename; the row and the Blueprint record now show status
`downloaded` with a download record (measured bytes, file
size, validation result). Other assets stay `not_verified`.
The downloaded bytes are not inside the Blueprint JSON.

Evidence to note: saved filename and size; the asset record's
download fields from the Blueprint.

### Step 68: Restricted failure honesty (cross-origin / missing)

1. Open `http://localhost:8931/assets-tracking-hidden.html`,
   click **Capture Page**, then **Download Main Page
   Guide (.md)**.
2. Read the panel: tracking and hidden decorative assets, and
   any cross-origin asset rows. If a cross-origin asset offers
   **Download**, click it and read the warning first.

Expected: tracking/hidden decorative assets are in the
excluded list with reasons, not silently missing and not in
the library proper. Cross-origin rows carry a hotlink warning
and licence-unknown note; downloading one asks for
confirmation first, and a failed fetch records `restricted`
(or `missing` for a 404) with the real error, never
`downloaded`, with no silent retry.

Evidence to note: excluded entries with reasons; the exact
warning text; the recorded status and error after any failed
download.

### Step 69: Bulk download same-origin only, with skipped list

1. Go back to `http://localhost:8931/assets-rich-media.html`,
   capture and download the prompt again so a fresh library is
   stored.
2. Click **Bulk Download Same-Origin Assets**, read the licence
   warning, and confirm. Watch the progress line; optionally
   click **Cancel Bulk Download** partway on a second run.

Expected: the licence warning appears before any file is
requested. Only same-origin assets download, sequentially,
with progress; cross-origin assets are skipped and listed with
reasons. Cancel stops between files and records what already
finished. Afterwards each asset row shows its real outcome,
and the summary counts reconcile.

Evidence to note: the licence warning text; progress and
final bulk result lines; the skipped list.

### Step 70: Prompt Asset Mapping and summary parity

1. With a stored capture, click
   **Download Main Page Guide (.md)** and search the prompt
   for "Asset Mapping".
2. Without capturing again, click **Show PixelForge Bar** and
   then **Export Build Guides** in the pill bar. Read the pill
   status line and compare the asset summary line across popup,
   pill and prompt.

Expected: the Asset Mapping part sits before Limitations,
grouped by header, sections and footer, each asset with id,
kind, original URL, alt, dimensions, variants, destination
instruction (upload your own copy to the Media Library, never
hotlink), download status and provenance/licence warnings.
Every asset id in the prompt exists in the Step 66 manifest.
The asset summary line is identical word for word in popup,
pill and prompt, and `capture_qa` in the Blueprint includes
the assets check family with no failures on a clean fixture
run.

Evidence to note: the asset summary line from all three
surfaces; one full Asset Mapping entry; any Asset QA
limitation lines (there should be none on a clean run).

## Phase 6 Export and Build Guides steps (Steps 71-76)

These steps check the four export deliverables on the local
fixtures only. Filenames carry the captured host and the export
date, for example
`pixelforge-localhost-20261210-main-page-guide.md`. The popup
bundle includes screenshot images of what was visible on the
captured page; check the bundle before sharing it. Asset files
are never included in a bundle and never downloaded by
exporting.

### Step 71: Individual guide downloads and filenames

1. Open a local fixture with a header and footer, click
   **Capture Page**, then click **Download Main Page Guide
   (.md)**, **Download Header Guide (.md)** and **Download
   Footer Guide (.md)** one by one.
2. Open each file and read the title block and headings.

Expected: three separate Markdown files download with
host-and-date filenames ending `-main-page-guide.md`,
`-header-guide.md` and `-footer-guide.md`. The Main Page guide
has nineteen numbered parts in order, from `01. Source Website
Analysis` to `19. Final Elementor Build Checklist`, and names
the sibling guide and manifest filenames. The Header and Footer
guides each stand alone: Theme Builder instructions, element
blocks, responsive behaviour, asset subset, screenshot
references, limitations and their own checklist, with no
collapsible parts and no "see Part" references to the Main
Page guide. The popup status line shows the export summary
with export QA counts.

Evidence to note: the three filenames; the nineteen part
headings; the export summary line word for word.

### Step 72: Export bundle contents from the popup

1. With the Step 71 capture stored and screenshots captured,
   click **Download Export Bundle (.zip)**.
2. Unzip the bundle and list its contents.

Expected: the zip filename ends `-export-bundle.zip` and
contains the Main Page guide, Header guide, Footer guide,
asset manifest JSON and asset manifest CSV, plus a
`screenshots/` folder with one PNG per captured screenshot
that was stored. No asset image files are inside. Part 17 of
the Main Page guide names the same `screenshots/` filenames.
The status line warns that screenshots can show visible page
content.

Evidence to note: the full zip listing with file sizes; one
Part 17 screenshot line; the status line.

### Step 73: Pill bundle is metadata-only for screenshots

1. Without capturing again, click **Show PixelForge Bar** and
   then **Export Build Guides** in the pill bar.
2. Unzip the downloaded bundle and read Part 17 of its Main
   Page guide.

Expected: the pill bundle contains the three guides and the
two manifest files and no `screenshots/` folder, because the
pill runs in the page and cannot read the extension screenshot
store. Part 17 states the screenshot bytes are stored in the
extension IndexedDB on the capture device and that the popup
bundle can include them. The pill status line shows the same
export summary counts as the popup, labelled metadata-only.

Evidence to note: the pill bundle listing; the Part 17
availability wording; the pill status line.

### Step 74: Absent header and footer stub guides

1. Open a local fixture with no header and no footer (or
   capture only a body section), then download the Header
   Guide and Footer Guide.

Expected: both files still download. Each is an honest stub:
it states the header or footer was Not Detected, explains how
to capture one with **Scan Header** / **Scan Footer** or the
section picker, and contains no invented element blocks or
Theme Builder build steps presented as fact. Target honesty,
limitations and a capture-and-re-export checklist are present.

Evidence to note: both stub title blocks and Not Detected
lines; confirmation that no widget blocks appear.

### Step 75: Export QA failure visibility

1. Export from any stored capture and read the export summary
   in the popup status line and Part 18 of the Main Page
   guide.

Expected: on a clean fixture the summary shows export QA
passing with zero failures. If any export QA check fails, the
download still happens, the status line is shown as an error
naming the failure count, and Part 18 lists the failed checks
by name. A failure is never hidden and never silently blocks
the export.

Evidence to note: the export QA counts from the status line
and Part 18; any failed check names (none expected on a clean
run).

### Step 76: Manifest integration and asset reference resolution

1. From the Step 72 bundle, open the asset manifest JSON and
   CSV and compare them with Part 12 of the Main Page guide
   and the asset subsets in the Header and Footer guides.

Expected: manifest filenames end `-asset-manifest.json` and
`-asset-manifest.csv`. Every asset id named in any guide
exists in the manifest, including excluded entries with
reasons. Header and Footer guides list only their own grouped
assets, with reused assets cross-referenced to the manifest
instead of duplicated silently. Download statuses match the
Asset Library panel; nothing claims `downloaded` without a
recorded download. No token values appear in any file.

Evidence to note: manifest summary counts; one reused asset
cross-reference; confirmation that guide asset ids resolve.

## How to report a failure (Failure report template)

For each failed step write:

- Step number and fixture page URL.
- Exact button you clicked and what you expected (copy the Expected
  line).
- What actually happened, with the exact status or error text.
- A screenshot if you can.
- Whether the Blueprint still downloaded, and its `capture_status`.

Failures become logged bugs or limitations. A module moves to CV in
`docs/validation-status.md` only for steps that passed with evidence,
dated, per module. One passing step does not make the whole extension
Chrome-verified.

# PixelForge Phase 1 — Real-Chrome Validation Protocol (T2)

This is the checklist the owner runs in real Chrome to move PixelForge
from **LV** (locally verified: syntax checks and Node tests) to **CV**
(Chrome-verified) module by module. Until a step below is run and
recorded with its evidence, that behaviour stays LV. Nothing in this
document has been run yet; running it is task **T3**, which is
pending-owner (decision D9).

Use only the local fixture pages in `tests/fixtures/`. Never run these
steps on a client live site. No step asks you to log in, submit a form
or buy anything. If a step fails, do not quietly retry until it passes:
write down what happened (see "How to report a failure" at the end),
then continue with the next step.

You need about 45 to 60 minutes. Keep a notes file open. For every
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
structure with element counts, taking screenshots, then measuring
responsive breakpoints (Chrome shows a "started debugging this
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
`capture_qa` contains 12 checks, each with `pass`, `fail` or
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
Pick Header, Pick Footer, Cancel (disabled), Breakpoints, Clear
Capture and Export Master Prompt, plus a controls summary above them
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

### Step 16: Pill Scan Header, Scan Footer, Breakpoints, Export

1. Click **Scan Header**, wait for its status. Then **Scan Footer**.
2. Click **Scan Full Page** again so a full Blueprint is stored.
3. Click **Breakpoints**. Chrome shows the debugging banner.
4. Click **Export Master Prompt**.

Expected: header/footer statuses match Step 11 wording. Breakpoints
ends with "Breakpoints measured at widths: 1440, 1366, ... px" and
your viewport returns to normal size. Export downloads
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

## How to report a failure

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

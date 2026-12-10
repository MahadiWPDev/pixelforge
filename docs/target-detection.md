# PixelForge target detection: browser-visible signal inventory

Phase 3 Group I (owner decision D2, v4 section 8.3, audit gap G8,
open questions Q7/Q8). This document is the I1 inventory: which
target facts a browser extension can honestly observe on a page the
user designates and opens themselves, and what each signal proves,
merely suggests, or cannot prove.

Scope rules (hard, from the Phase 3 to-do):

- Signals are read only from a page the user designates, only after
  a user gesture. No signal is collected from any other page.
- Reading is passive observation of rendered markup, meta tags and
  asset URLs already served to the browser. No network request is
  made by the reader, nothing is clicked, no form is submitted, no
  login or admin page is opened, and no admin endpoint is fetched.
- Input values, passwords, cookies, tokens, hidden form values and
  inline script/config contents are never read. Inline configuration
  objects a page may carry are excluded by the privacy rule even
  where they might name environment facts; only asset URLs (script
  and stylesheet `src`/`href` attributes) are observed, with query
  strings stripped except a version-looking `ver` value kept as a
  labelled hint.
- Absence of a signal is Not Detected, never proof of absence,
  unless a row below says the evidence standard allows more. None
  of the rows below proves a negative about the target site.
- Every claim here is tested against a local fixture page
  (`tests/fixtures/target-*.html`, exercised in
  `tests/capture/phase3-groups-i-j.test.js`) or marked untested.
  Fixture testing is LV (local verification). Nothing here is
  Chrome-verified (CV) and no real target site was read to build
  this inventory; markup shapes come from the Knowledge Pack render
  samples (`knowledge-pack/samples/`, read-only) and the pack
  whitelist, which record identifiers as facts.

## Signal inventory

### S1. Rendered widget type attributes (`data-widget_type`)

- Signal: elements carrying `data-widget_type="<slug>.<skin>"`
  (shape recorded in pack render samples, for example
  `heading.default`), usually with `data-element_type="widget"`.
- Proves: a widget of that slug was rendered on the designated
  page. That widget is available on that site (I4), at read time.
- Suggests: Elementor rendered the page; a slug the baseline pack
  records as Pro suggests Elementor Pro is present (another plugin
  registering the same slug is conceivable, so this stays a
  suggestion, confidence Medium).
- Cannot prove: the full widget registry, any widget not rendered
  on this page, Elementor/Pro version, licence state, experiments,
  or that the widget is still registered now (cached HTML can
  outlive a plugin change).
- Tested: fixture `target-elementor-classic.html` (LV).

### S2. Widget wrapper classes (`elementor-widget-<slug>`)

- Signal: class names of the form `elementor-widget-<slug>` (pack
  render samples), with or without S1 attributes.
- Proves: nothing on its own. Classes can be copied by a theme,
  a migration, or hand-written markup imitating Elementor output.
- Suggests: the named widget rendered here, especially when S1
  agrees. Class-only evidence is weak and makes the whole reading
  ambiguous, not detected.
- Cannot prove: availability, registry, version, Pro presence.
- Tested: fixture `target-ambiguous.html` (class-only, LV).

### S3. Container and section markup

- Signal: `data-element_type="container"` (or legacy
  `section`/`column`), `e-con` / `e-flex` / `e-con-boxed` classes
  (pack container sample), `elementor-element` wrappers.
- Proves: classic container/section structure rendered on the
  designated page, when the data attributes are present.
- Suggests: the classic editor model is in use on that page.
- Cannot prove: the editor default for new pages, the Atomic
  experiment state, or anything about other pages.
- Tested: fixture `target-elementor-classic.html` (LV).

### S4. Atomic element markup (`data-e-type="e-..."`)

- Signal: `data-e-type` values naming Atomic elements (the 23
  excluded Atomic slugs in the pack whitelist, for example
  `e-heading`, `e-button`), or `data-widget_type` with an Atomic
  slug.
- Proves: Atomic elements were rendered on the designated page.
- Suggests: the Atomic experiment/feature was active when that
  page was built or rendered.
- Cannot prove: the current experiment setting, that classic
  widgets are unavailable (classic and Atomic markup coexist; the
  baseline pack environment itself had the Atomic experiment
  active while its builds were classic), or that the user must
  change any setting. PixelForge warns only (J5); it never
  recommends enabling or disabling anything on a live site.
- Tested: fixture `target-atomic.html` (LV). The exact class
  names Atomic elements carry on a real site are untested; the
  reader keys on `data-e-type` / widget slug identifiers recorded
  in the pack, not on guessed classes.

### S5. Theme Builder location markup

- Signal: `data-elementor-type="header"` / `"footer"` (also
  `popup`, `wp-page`, `wp-post`) and `elementor-location-header` /
  `elementor-location-footer` classes on a rendered template
  wrapper.
- Proves: a template of that location type rendered on the
  designated page (data attribute present).
- Suggests: Theme Builder is available on the target (it is a Pro
  feature in the baseline pack), confidence Medium.
- Cannot prove: Theme Builder availability when no location
  renders on this page, display conditions, or licence state.
  Absence is Not Detected.
- Tested: fixture `target-elementor-classic.html` (LV). The
  attribute/class identifiers are recorded as facts to look for;
  their presence on any real site is untested until the owner
  Chrome session.

### S6. Generated CSS file references

- Signal: stylesheet URLs under an Elementor generated-CSS path
  (for example `.../uploads/elementor/css/post-<id>.css`,
  `global.css`), read from `link[href]` attributes only.
- Proves: the served page references generated Elementor CSS
  files.
- Suggests: Elementor rendered the page and generated styles for
  it; a `post-<id>` name suggests that document id.
- Cannot prove: version, enabled breakpoints, Custom CSS control
  availability (generated CSS mixes native settings and any custom
  CSS indistinguishably), or current plugin state (cached pages
  keep old references).
- Tested: fixture `target-elementor-classic.html` (LV).

### S7. Plugin asset URLs and version hints

- Signal: script/stylesheet URLs under an Elementor or Elementor
  Pro plugin asset path, and a version-looking `ver` query value
  on such a URL.
- Proves: the served page references those asset files.
- Suggests: the corresponding plugin was active when the page was
  rendered; a Pro asset path suggests Pro presence; the `ver`
  value suggests a version. All suggestions only: optimisation
  plugins rewrite, combine and strip asset URLs and version
  parameters, CDNs and caches serve stale HTML, and a file version
  is not guaranteed to equal the plugin version. A version hint
  never becomes a detected version field; the declared version
  (ask-and-label) stays the only version value.
- Cannot prove: installed/active state now, exact version,
  licence state, registry.
- Tested: fixtures `target-elementor-classic.html` and
  `target-ambiguous.html` (asset-only reading stays ambiguous,
  LV).

### S8. Breakpoint media queries in served stylesheets

- Signal: media query texts in stylesheets the browser already
  loaded for the designated page, attributed to Elementor only
  when the stylesheet URL is a generated-CSS reference (S6).
  Cross-origin stylesheets whose rules the browser will not expose
  are counted as inaccessible, never fetched another way.
- Proves: rules at those widths were served in that stylesheet
  for this page.
- Suggests: responsive settings exist at those widths, which
  suggests the corresponding device modes are or were enabled
  with values near those widths.
- Cannot prove: the enabled breakpoint set or its exact values
  (a mode with no per-device settings emits no rules; theme and
  plugin CSS use their own widths; a disabled mode is invisible,
  not proven disabled). Enablement stays declare-or-unknown (I5,
  J3); observed widths are recorded as suggestions beside the
  declared/baseline state, never as the enabled set.
- Tested: fixture `target-elementor-classic.html` with fabricated
  stylesheet objects including an inaccessible sheet (LV). Real
  generated-CSS media query shapes are untested.

### S9. Body and document classes

- Signal: `elementor-page`, `elementor-kit-<id>` style classes on
  the document body, where present.
- Proves: nothing on its own (same copying caveat as S2).
- Suggests: Elementor built the page; a kit class suggests the
  active Kit id.
- Cannot prove: version, registry, experiments, availability.
- Tested: fixture `target-elementor-classic.html` (LV) as a
  corroborating suggestion only. Which body classes a real target
  emits is untested.

### S10. Generator meta tag

- Signal: `<meta name="generator">` content.
- Proves: only what the tag literally claims about the generator
  that emitted it (commonly WordPress itself).
- Suggests: nothing reliable about Elementor; no Elementor
  generator claim is relied on.
- Cannot prove: Elementor presence, version, or anything else in
  v4 section 8.3. Recorded verbatim when present, never upgraded.
- Tested: fixture `target-non-elementor.html` (LV).

### Excluded signals (never read)

- Inline script/configuration contents, even where a page exposes
  environment-shaped data there: excluded by the privacy hard
  rule (secrets may live in inline config). Untested by design.
- Admin screens, `wp-admin`, REST/AJAX endpoints, login state,
  cookies, local storage: never opened, fetched or read. The
  reader makes no network call and no synthetic click; a test
  asserts both counters stay zero and that a non-designated page
  is not read at all.
- Form field values of any kind, including hidden fields on a
  rendered Elementor form: the form widget's presence (S1) is the
  signal, never its contents.

## What detection can and cannot settle (I4/I5 summary)

- Widget registry: only the rendered subset is observed. A widget
  observed rendered is available there; a widget not observed is
  Not Detected, not absent; the full registry is claimed only
  from a user-provided export (slug list the user supplies; format
  and privacy limits in `schemas/README.md` Groups I-J), and even
  then it is labelled user-provided, not detected.
- Third-party widgets: a rendered slug outside the baseline
  whitelist, absence records and Atomic list is observed with
  unknown origin (third-party plugin or a newer Elementor widget
  are both possible). Nothing third-party is assumed installed
  for the build (J4).
- Experiments: only Atomic markup (S4) leaves a page trace, and
  only as observed-on-this-page. Other experiments are
  declare-or-unknown.
- Enabled breakpoints: suggestions only (S8). Declare-or-unknown.
- Custom CSS availability: no page signal can prove the editor
  control exists. Declare-or-unknown, always.
- Theme Builder: location markup suggests availability (S5);
  absence proves nothing. Declare-or-detected-suggestion.
- Versions: hints only (S7). Declare-or-unknown.
- Licence state: no signal. Never claimed.

Unknown states stay unknown in decisions, with the safe defaults
from Group H/J: classic containers and widgets planned, Atomic
targets warned, unverified dependences flagged with the fallback
named.

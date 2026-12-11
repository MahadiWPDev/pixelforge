# PixelForge Phase 7 - Site Candidates for Owner Approval

## Approval record (2026-12-11)

Owner approved all 15 primary sites on 2026-12-11 (Asia/Dhaka),
by name, as listed in the candidate table below. Run sheets for
the approved primaries are in `docs/phase-7-run-sheets.md`, with
tracking and variant parameters stripped and functional
parameters kept, per the notes in each slot. Reserves are not
approved by this record: a reserve swapped in during the session
still needs the owner's per-site approval for that exact site,
recorded on both run sheets, before it is opened.

Prepared 2026-12-10 (Asia/Dhaka) from `docs/phase-7-validation-kit.md`
and `docs/phase-7-todo.md`. Research only: nothing was captured,
no login was used, no form was submitted, and no client site was
touched. Every candidate below was checked by fetching its public
page text, and every URL is copied verbatim from a search result or
a fetched page. Nothing here authorizes opening a site. The owner
approves each site by exact name before it is opened, and swaps are
allowed at approval time and recorded on the run sheets.

Method limit, stated plainly: fetching public page text proves a
page exists, is publicly reachable, and shows its content
structure. It does not prove exact colours, gradient counts, column
counts, breakpoints, font loading, consent banners, or bot
protection in a real Chrome session. Slots where the evidence is
indirect say so, and those need a visual confirmation pass in
Chrome before capture.

URLs that carry tracking or variant parameters are listed verbatim
as found, with a note to strip those parameters when the approved
URL is recorded on the run sheet, per the kit rule.

## Candidate table

| Slot | Category | Primary candidate | Reserve candidate |
| --- | --- | --- | --- |
| 1 | Custom-coded landing page | Astro homepage | Tailwind CSS homepage |
| 2 | Custom-coded complex page | Apple MacBook Air page (Ireland) | MDN Array reference page |
| 3 | WordPress non-Elementor | NASA homepage | TechCrunch Startups category |
| 4 | WordPress Elementor | Elementor website builder page | JE Dunn Construction homepage |
| 5 | Shopify-like or other CMS | Gymshark store (rest of world) | Allbirds Canada collection |
| 6 | Heavy animation page | GSAP Scroll plugins page | LottieFiles homepage animations |
| 7 | Mega menu site | IKEA USA homepage | Argos UK homepage |
| 8 | WooCommerce-style product page | Allbirds product page | WooCommerce Marketplace product page |
| 9 | Form-heavy page | SAP Concur UK contact sales form | Zendesk contact page |
| 10 | RTL or Bengali site | Prothom Alo homepage | Jugantor homepage |
| 11 | Dark design | Linear campaign page | Raycast download page |
| 12 | Gradient-heavy design | Framer agency builder page | Figma tools page |
| 13 | Simple landing page | HEY homepage | Basecamp features page |
| 14 | Responsive grid and cards | Coursera courses page | Dribbble shots page |
| 15 | Restricted assets and custom fonts | Adobe Fonts browse page | Apple iPhone page (Malta) |

No slot is unfilled. The weakest evidence is in Slot 2 (Apple page
complexity is certain, custom-coded stack is unproven), Slot 4
(built with Elementor evidence is dated 2021), and Slots 11 and 12
(dark and gradient evidence is at design system level, not proven
for the exact page by text fetch). Details and limits are below.

## Slot 1 - Custom-coded landing page

Stresses: section boundaries without CMS markup, geometry accuracy.

Primary: Astro homepage
URL: https://astro.build/
Evidence: fetched page shows hero, feature trio, Islands section,
code block, a 12-card feature grid, themes and partner sections,
and a sponsor footer area. Search evidence describes the
astro.build repository as a content-driven website built with Astro
itself, styled with Tailwind CSS, and fetched image URLs sit under
an `_astro` asset path. Stack confidence: high.
Risks: low. Possible island scripts, sponsor logo churn, version
badge changes. No consent or login wall observed in fetched text.

Reserve: Tailwind CSS homepage
URL: https://tailwindcss.com/
Evidence: search evidence says the official Tailwind CSS website
source is built with Next.js, and the fetched hero image sits under
a `_next` asset path. Fetched page has hero, sponsor, feature, and
showcase sections. Stack confidence: high to medium, since
repository evidence can lag the live site.
Risks: interactive demos, theme toggle state, search overlay.

## Slot 2 - Custom-coded complex page

Stresses: long page capture, lazy loading, screenshot seams.

Primary: Apple MacBook Air product page, Ireland locale
URL: https://www.apple.com/ie/macbook-air/
Evidence: fetched text runs through Design, Performance, AI,
macOS, Continuity, Display, Camera and Audio, Ports, Security,
model comparison, accessories, trade-in, and education sections,
with 25 images listed. Complexity confidence: high. Stack
confidence: low to medium. No direct public evidence naming the
page technology was found, so custom-coded status is not asserted
as proven.
Risks: heavy scripts and scroll animation are likely, locale
redirect or pricing changes are possible, consent prompts may
appear in some regions, and Shop links must not be followed into
buying flows. The page changes with each hardware cycle.

Reserve: MDN Web Docs, Array reference page
URL: https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array
Evidence: fetched page text is very long, with code blocks, tables,
and dense cross-links. Mozilla's own platform post describes MDN
moving to the Yari platform with content in a Git repository and a
JAMstack approach, good evidence for a custom, non-CMS platform.
Stack confidence: high.
Risks: far less visual lazy loading than the Apple page, browser
compatibility tables may be script rendered, sidebar behaviour
differs by width.

Slot note: this slot cannot offer both proven stack and maximum
visual stress in one page. If stack proof matters most, promote
MDN to primary. If lazy loading and screenshot seams matter most,
keep Apple and record the stack as unproven.

## Slot 3 - WordPress non-Elementor

Stresses: non-Elementor source mapping, theme header and footer
patterns.

Primary: NASA homepage
URL: https://www.nasa.gov/
Evidence: the build partner case study covers rebuilding NASA's
flagship website on WordPress, and other search evidence says the
site moved from Drupal to WordPress on WordPress.com VIP using
Gutenberg's block based approach. That supports WordPress and
argues against Elementor, though absence of Elementor is not
directly proven. WordPress confidence: high. Non-Elementor
confidence: medium to high.
Risks: fetched text was sparse, which suggests script driven hero
and news modules. Content rotates daily, media is heavy, and live
event banners can change page height between runs.

Reserve: TechCrunch Startups category page
URL: https://techcrunch.com/category/startups/
Evidence: search evidence places TechCrunch on WordPress VIP with
the Gutenberg block editor and a custom theme, and fetched image
URLs sit under `wp-content/uploads`, observed directly. The
fetched page is a dense article card list. Stack confidence: high
for WordPress, medium to high for non-Elementor.
Risks: consent prompts, ads, newsletter units, Cloudflare in
front, constant content churn.

## Slot 4 - WordPress Elementor

Stresses: source already in Elementor, widget choice sanity against
a known Elementor structure.

Primary: Elementor website builder product page
URL: https://elementor.com/products/website-builder/
Evidence: Elementor's own 2021 redesign post says the new pages,
including Homepage, tools, and features, were all exclusively
built using Elementor. Fetched image URLs sit under
`wp-content/uploads`, confirming WordPress. Limit: the statement
is from 2021, so the current product page could have changed
builder since. Stack confidence: medium.
Risks: marketing animation, pricing and plan modules, possible
popups or consent banner, AI product naming that could confuse
widget mapping.

Reserve: JE Dunn Construction homepage
URL: https://jedunn.com
Evidence: a 2026 Elementor examples collection lists JE Dunn among
sites with public Elementor references, and technology detection
results in search list Elementor and Hello Elementor for the
domain. Fetched page shows video, stat counters, market cards,
project cards, testimonials, and news sections. Stack confidence:
medium.
Risks: third-party detection can be stale or conflicting, video
hero, likely cookie banner.

## Slot 5 - Shopify-like or other CMS

Stresses: non-WordPress DOM and asset patterns, product grids.

Primary: Gymshark official store, rest-of-world storefront
URL: https://row.gymshark.com/
Evidence: Shopify's own case study says Gymshark replatformed from
Adobe Commerce to Shopify Plus. Fetched page shows a large category
menu tree and product cards with US dollar prices. Limit: the case
study results date from 2017, so current platform status rests
partly on continuity. Stack confidence: medium to high.
Risks: geo redirect to a regional storefront, consent banner, bot
protection on retail sites, sale popups, currency changes. Account
and checkout links must stay untouched.

Reserve: Allbirds Canada, men's running shoes collection
URL: https://allbirds.ca/collections/mens-running-shoes
Evidence: Shopify's published case material covers Allbirds using
Shopify POS and ship-from-store, and the fetched collection page
image URLs sit under a `cdn/shop` path, observed directly. The
page is a strong product grid test: filters, roughly 50 product
cards, size quick-add rows, and a Recently Viewed section. Stack
confidence: medium to high.
Risks: quick-add and cart drawer behaviour, filter scripts, consent
banner, regional storefront differences.

## Slot 6 - Heavy animation page

Stresses: animation inventory honesty, screenshot normalization,
pinned and scrubbed sections.

Primary: GSAP Scroll plugins page
URL: https://www.gsap.com/scroll/
Evidence: fetched page is built around live scroll-animation
demos, including ScrollTrigger, a pinned windmill demo, and
ScrollSmoother, plus community demo sections. The page itself
demonstrates the techniques it describes. Confidence: high.
Risks: heavy JavaScript by design. Pinned sections and smooth
scrolling can distort full-page screenshots and section geometry,
which is the stress wanted, but expect capture seams. Consent
banner not observed in text fetch.

Reserve: LottieFiles, Free Homepage Animations
URL: https://lottiefiles.com/free-animations/homepage
Evidence: fetched page lists 69 free homepage animations as a grid
of animated previews with category sections below. Stresses many
simultaneous looping vector animations rather than scroll
choreography.
Risks: marketplace grid churn, premium upsells, many third-party
preview assets. Some downloads sit behind account actions, but the
listing page itself is public.

## Slot 7 - Mega menu site

Stresses: nav structure, mega menu open capture, header guide
depth, collapsed menu behaviour.

Primary: IKEA USA homepage
URL: https://www.ikea.com/us/en/?ref=bklyner.com
Note: the `ref` parameter is part of the verbatim URL as found.
Strip it when recording the approved URL on the run sheet.
Evidence: homepage fetch confirms the US storefront and room and
category structure. IKEA's own accessibility statement describes a
header with main areas divided into subcategories, and a 2026
navigation review describes hovering Products opening a categorized
mega panel with product photos. Limit: header and nav markup did
not appear in the text fetch, so menu depth is evidenced by search
sources, not directly observed. The owner should visually confirm
at approval. Confidence: medium to high.
Risks: geo or locale redirects possible from Bangladesh, cookie
consent banner likely, heavy retail scripts, A/B variants.

Reserve: Argos UK homepage
URL: https://www.argos.co.uk/?sRefURL=https://
Note: the `sRefURL` parameter is part of the verbatim URL as found
and looks truncated. The fetch succeeded with it. Strip it when
recording the approved URL.
Evidence: fetched homepage confirms the UK catalogue retailer with
seasonal and category carousels. Argos's own help text describes a
top navigation bar of main product categories opening dropdowns of
sub-categories. Header markup was not present in the text fetch.
Risks: UK geo and consent handling, heavy retail scripts and
carousels.

## Slot 8 - WooCommerce-style product page

Stresses: product layout, gallery, price and button mapping, absent
WooCommerce widget records. Public product page only. Cart and
checkout stay untouched.

Primary: Allbirds, Women's Wool Runner NZ Waterproof (Dark Navy)
URL: https://www.allbirds.com/products/womens-wool-runner-nz-waterproof-dark-navy?size=8-5&variant=41313645232208
Note: size and variant parameters are part of the verbatim URL as
found. Strip them when recording the approved URL, and note the
specific variant may sell out.
Evidence: fetch shows product title, 150.00 USD price, InStock
availability, a variant table with 14 variants, details and care
accordions, and related product images. This is a Shopify-style
product page, so it tests honest mapping rather than native
WooCommerce widgets. Limit: the fetch surfaced related-product
images rather than the main gallery, and no add-to-cart button
text, so gallery and button presence is inferred from the page
type. Confidence: medium to high.
Risks: consent banner, cart drawer scripts, final sale stock
changes, back-in-stock notify form present on the page. Do not
proceed to cart or checkout.

Reserve: WooCommerce Marketplace, Extend Product Page Customizer
URL: https://woo.com/products/wholesale-product-page-customizer-for-woocommerce/
Evidence: fetched page is a genuine WooCommerce-ecosystem product
page with price, in-stock state, feature sections with screenshots,
and buy steps. Weaker as a classic product page because it is a
digital extension with no size or colour variants, but it is the
on-platform option if a real Woo product page is preferred.
Risks: low bot risk. Screenshots are vendor assets.

## Slot 9 - Form-heavy page

Stresses: form field capture without values, field grouping, Pro
form mapping, privacy spot checks. The form is never submitted.

Primary: SAP Concur UK, Contact Sales form
URL: https://www.concur.co.uk/forms/customer-interest
Evidence: fetch explicitly lists two field groups, Company
Information and Contact information, with company name, address,
postal code, country, number of employees, business email, first
name, last name, phone, and contact email, plus two consent
statements and a human-verification question. Eleven or more
fields of mixed types. Confidence: high.
Risks: captcha or human check present (capture only, never solve
in order to submit), consent checkboxes must stay untouched, UK
locale, form may render differently in Chrome than in text fetch.
No login required to view.

Reserve: Zendesk, Contact us
URL: https://www.zendesk.com/contact/
Evidence: fetched page states the sales form invitation with
support and phone alternatives and office listings, on a clean
stable URL. Limit: individual field labels did not appear in the
text fetch because the form is script rendered, so field count and
types are unconfirmed. Visual confirmation needed before this
fills the slot.
Risks: script-rendered form differences, consent banner possible.

## Slot 10 - RTL or Bengali site

Stresses: Bengali typography and font inventory, conjunct-heavy
headlines, Bengali digits, dense news grid layout. Note: Bengali
script is left to right, so this slot tests Bengali typography,
not RTL direction. If true RTL coverage is required, this slot
does not provide it and the owner should say so at approval.

Primary: Prothom Alo homepage
URL: https://www.prothomalo.com/
Evidence: fetch returned a full Bengali homepage with Bengali
masthead, dozens of Bengali headlines across Bangladesh, sports,
opinion, and entertainment sections, and Bengali relative
timestamps. Confidence: high for Bengali, not RTL.
Risks: ad-heavy news page with lazy-loaded ads and possible
consent or overlay, constantly changing content (record date and
time on the run sheet), heavy scripts. Some article content may
sit behind registration prompts, but the homepage itself is public.

Reserve: Jugantor homepage
URL: https://www.jugantor.com/
Evidence: fetch returned a full Bengali news homepage with many
section blocks and Bengali dates and digits, arguably denser
section structure than the primary.
Risks: same as primary. Ads, churn, heavy scripts, left-to-right
Bengali, not RTL.

## Slot 11 - Dark design

Stresses: colour roles, contrast, overlay and shadow analysis.

Primary: Linear campaign page
URL: https://linear.app/ale
Evidence: fetched successfully, a public Linear marketing page
about its product development system. Search evidence for Linear's
marketing design describes a dark, minimal system: near-black
background, elevated dark surfaces, off-white text, hairline
borders, and radial spotlight gradients. Confidence: medium. Dark
evidence is strong for Linear's marketing system, but fetched text
does not prove this exact campaign page uses the same treatment.
Risks: campaign pages can disappear or be redesigned sooner than a
homepage. Heavy product imagery, scripts, and animation are
plausible but were not measured. Sign-up and log-in steps appear in
the copy, although the page itself was reachable without login.

Reserve: Raycast download page
URL: https://www.raycast.com/download/unsupported
Evidence: fetched successfully, showing Raycast navigation,
download links for older macOS versions, and footer links. Search
evidence describes Raycast as dark-first with a black or near-black
canvas and a single dark mode. Confidence: medium to low for this
exact page, which is a download page rather than the richer
homepage.
Risks: less representative than the homepage. Download links must
not be clicked during validation.

## Slot 12 - Gradient-heavy design

Stresses: gradient parsing, pattern gap CSS, background
reconstruction.

Primary: Framer agency website builder page
URL: https://www.framer.com/solutions/agency-website-builder/
Evidence: fetched successfully. Copy covers custom client sites,
reusable systems, typography, motion, interactions, and responsive
layouts, with Framer-hosted images present. Search evidence
describes Framer's marketing design as a near-black canvas with
oversized vibrant gradient atmosphere panels and cards in magenta,
violet, orange, and coral. Confidence: medium. Gradient evidence
is strong at marketing-system level, but fetched text does not
prove how many gradients appear on this specific page. It also
overlaps with dark design.
Risks: heavy motion, interactions, and large imagery are plausible
but were not measured. Marketing pages change often. Consent
prompts or bot protection cannot be ruled out in Chrome.

Reserve: Figma tools page
URL: https://www.figma.com/tools/
Evidence: fetched successfully, showing a public tools directory
with Gradient Generator and Gradient Library cards alongside colour
palette, contrast, font, and type tools. Confidence: low. The page
contains gradient-related cards and imagery, but fetched text does
not prove the page design itself is gradient-heavy.
Risks: large thumbnail images, possible consent prompts, frequent
marketing changes.

## Slot 13 - Simple landing page

Stresses: baseline demonstrations end to end without complexity
excuses.

Primary: HEY homepage
URL: https://www.hey.com/
Evidence: fetched successfully. Short, letter-style copy about
email, privacy, purpose-built boxes, and an integrated calendar,
in about 40 text lines, supporting a comparatively simple narrative
landing structure. Confidence: high for content simplicity. Fetched
text does not prove exact visual layout or script weight.
Risks: sign-up or account links may exist on the real page, but
content was reachable without login. The visual page may contain
more sections than text extraction shows.

Reserve: Basecamp features page
URL: https://basecamp.com/features
Evidence: fetched successfully, with plainspoken sections and
testimonials covering projects, message boards, to-dos, Hill
Charts, card tables, chat, calendar, docs, reports, and search.
Confidence: medium. Structure is straightforward, but the page is
long and screenshot-heavy, so it is a weaker simple baseline than
HEY.
Risks: page length and many product screenshots may stress lazy
loading more than baseline simplicity.

## Slot 14 - Responsive grid and card layout

Stresses: breakpoint discovery, stacking, card pattern exceptions.

Primary: Coursera courses page
URL: https://www.coursera.org/courses?languages=en
Note: the language parameter is part of the verbatim URL and is
functional, not tracking. Keep it unless a different exact URL is
approved.
Evidence: fetched page shows repeated course entries with images,
skills lists, star ratings, review counts, level, credential type,
duration, and labels such as Bestseller and Recently updated. A
prompt block appears between entries, useful as a pattern exception
inside a repeated catalogue. Confidence: medium to high for
repeated card structure. Fetched text does not prove column counts,
breakpoints, or stacking.
Risks: heavy scripts, personalization, consent prompts, bot
protection, and dynamic catalogue changes are plausible. Course
order and content may change often.

Reserve: Dribbble shots colour-filter page
URL: https://dribbble.com/shots?color=BDBEBF
Note: the colour-filter parameter is part of the verbatim URL.
Evidence: fetched successfully with the design inspiration title,
though text extraction mainly exposed tag filters and view controls
rather than individual cards. Search evidence supports a repeated
visual card grid of shot entries. Confidence: medium to low.
Risks: sign-up prompts, infinite or lazy loading, ads, heavy media,
bot protection, rapidly changing content. User-generated design
images create asset licence complexity, and validation must not
claim licence status.

## Slot 15 - Restricted assets and custom fonts

Stresses: asset status honesty, font source classification,
download limits.

Primary: Adobe Fonts filtered browse page
URL: https://fonts.adobe.com/fonts?classification=gothic&languages=ja
Note: the filter parameters are part of the verbatim URL. This is a
filtered browse view, not a generic homepage.
Evidence: fetched successfully. The page exposes extensive filters
for language, classification, weight, width, contrast, technology,
OpenType features, foundries, and designers, with many specimen
images from Adobe Fonts asset hosts. Search evidence describes
Adobe Fonts as a subscription-linked licensed library where web
fonts must be served through Adobe's embed code and self-hosting
font files is not allowed. Confidence: high for restricted and
licensed font handling. The correct validation expectation is
honest restricted or not-downloadable reporting, not assumed
downloads.
Risks: heavy scripts, dynamic filtering, consent prompts, bot
protection, and sign-in prompts for font activation are plausible.
Add family actions must not be used. Specimen images and font
assets must not be treated as freely licensed.

Reserve: Apple iPhone page, Malta regional version
URL: https://apple.com/mt/iphone
Evidence: fetched successfully. Public product marketing copy with
proprietary product images from Apple asset paths. Search evidence
supports the custom-font angle: Apple uses its in-house San
Francisco typeface across products, marketing, and apple.com, under
a restrictive licence that does not permit use as a web font on
third-party sites. Confidence: medium to high.
Risks: heavy scripts and media, regional redirects, consent
prompts, bot protection, frequent product-page changes. Buy, shop,
or account links may exist on the real page. Validation stays on
the public marketing page. Asset licence must not be claimed.

## Approval instruction

Owner: approve, replace, or remove each candidate above by exact
site name. Approval is per site, never a blanket yes. A reserve
replaces a primary only through the same per-site approval, and the
swap is recorded on both run sheets. Client live sites are not in
this list. If a client site is ever wanted, it needs authorization
for that exact site by name before it is opened, and a non-client
alternative above stays available for every slot.

Before capture, visually confirm the indirect-evidence slots in
Chrome: Slot 2 stack expectation, Slot 4 Elementor structure,
Slot 7 mega menu depth, Slot 8 gallery and buy button, Slot 11
dark treatment, and Slot 12 gradient density. If a page has
changed, moved behind a login, or shows a consent or bot wall that
cannot be passed without interaction beyond dismissing a banner,
swap in the reserve and record the reason. Never force a page with
a login, a form submission, or a purchase.

# PixelForge: সম্পূর্ণ প্ল্যান (Complete Plan)

তৈরি: 10 December 2026 | Product: PixelForge, "Any Website to Native Elementor Converter"
Repo: MahadiWPDev/pixelforge | Plugin slug: pixelforge | REST namespace: pixelforge/v1
ভিত্তি: Final Plan v3 (9 December 2026 এ Mahadi এর অনুমোদিত) + Elementor Knowledge Pack (10 December 2026, live data) + 10 December এর নতুন নির্দেশ

## 1. প্রোডাক্টটা কী

PixelForge একটা অনুমোদিত website এর visual design browser এ capture করে, তারপর সেটা Elementor এর native Flexbox Container আর native widget দিয়ে editable page হিসেবে আবার বানায়। যেখানে native setting এ হয় না, সেখানে শুধু সেই element এ scoped Custom CSS (`selector` keyword দিয়ে)।

দুটো অংশ:

1. **Chrome Extension (Manifest V3):** page scan করে Design Blueprint বানায়, আর Master Build Prompt export করে।
2. **WordPress Companion Plugin:** Blueprint নিয়ে paired REST API দিয়ে draft page build করে, media import করে, Kit এ global color/font বসায়, header/footer Theme Builder template বানায়।

প্রবাহ: Capture → Analyze → Map → Build → Compare → Correct → Report।

## 2. লক করা সিদ্ধান্ত

1. শুধু Classic Elementor + Elementor Pro। Atomic Editor, Atomic element, Classes, Variables কখনো না।
2. HTML widget সম্পূর্ণ নিষিদ্ধ (blacklist)। Shortcode widget শুধু form/slider plugin এর শেষ উপায়, report এ উল্লেখ থাকবে।
3. সব content (text, image, link, placeholder) widget এর native editable field এ। Custom CSS শুধু look এর জন্য, content কখনো CSS এ না।
4. Default output Draft Page। Production page কখনো overwrite হবে না।
5. আগে private tool। 10 থেকে 15টা real site এ test এর পর public এর সিদ্ধান্ত।
6. Target site এ Elementor + Elementor Pro লাগবে।
7. কোনো converter 100 percent literal clone দেয় না। যা পারবে না, সেটা আগে report হবে, চুপচাপ ভাঙা clone বানানো হবে না।
8. Extension plain JavaScript (TypeScript আপাতত না, codebase বড় হলে hardening এর সময় সিদ্ধান্ত আবার দেখা হবে)।
9. Pretty permalink (Post name) বাধ্যতামূলক, plain permalink এ /wp-json/ route ভাঙে।
10. PixelForge এর সব test শুধু dev site এ হবে, client এর live site এ কখনো না (Mahadi এর order, 10 December 2026)।
11. Plugin বা theme কখনো Mahadi কে না জিজ্ঞেস করে update হবে না।

## 3. Knowledge Pack: আমাদের হাতে এখন যা data আছে

জায়গা: `~/workspace/pixelforge/knowledge-pack/`। তোলা হয়েছে globaltransport.info থেকে (WordPress 7.2, PHP 8.3.37, theme Hello Elementor Child 2.0.0, Elementor 4.4.3, Elementor Pro 4.4.2)।

| বিষয় | সংখ্যা / তথ্য |
| --- | --- |
| মোট widget | 153 (Free 69, Pro 84) |
| Classic whitelist | 130টা widget (whitelist.json) |
| Atomic excluded | 23টা (e- দিয়ে শুরু, excluded_atomic তালিকায়) |
| মোট control dump | 48,665 (shared stack সহ) |
| Unique control | 10,961 (non-advanced 10,666) |
| Pro Advanced shared stack | 295টা control, advanced-shared.json এ এক জায়গায় |
| Advanced selector flavour | 95টা widget এ {{WRAPPER}}, 33টা widget এ {{WRAPPER}} > .elementor-widget-container, প্রতিটা widget ফাইলে advanced_selector_target এ লেখা |
| Group control | 16টা type, 2,286টা field (typography, background, border, box-shadow, motion_fx ইত্যাদি), group-controls.json এ |
| Behaviour note | 95টা widget এ full, 58টা partial (coverage ফাইলে চিহ্নিত) |
| Render sample | প্রতিটা widget এর default render HTML আর output CSS class, samples/ এ |
| Container | আসল render structure তোলা আছে (e-flex, e-con-boxed, .e-con-inner), container.json আর samples/container-sample.html এ |

**Breakpoint data (live):** Active শুধু Mobile 767 (max) আর Tablet 1024 (max)। বন্ধ: Mobile Extra 880, Tablet Extra 1200, Laptop 1366, Widescreen 2400 (min)। Kit viewport: md 768, lg 1025।

**Custom CSS যাচাই (real test render দিয়ে প্রমাণিত):** control id `custom_css`। `selector { ... }` লিখলে Elementor সেটাকে page-scoped selector দিয়ে বদলে দেয়: `.elementor-<page id> .elementor-element.elementor-element-<element id>`, আর rule টা page এর CSS ফাইলে (post-<id>.css) comment header সহ লেখে।

**Atomic Editor এর আসল অবস্থা:** Elementor 4.4 এ e_atomic_elements experiment runtime এ default active, atomic widget registered ও আছে। কিন্তু pack আর build সব classic দিয়েই হবে, whitelist এর বাইরের কিছু বসবে না।

**Test gallery page 449:** কাজ শেষে Mahadi এর order এ permanently delete করা হয়েছে (10 December 2026)। post-449.css গেছে, postmeta 0, options/transients এ leftover নেই। Gallery data local এ samples/gallery-data.json এ সংরক্ষিত।

## 4. Elementor Pro source study (নতুন, 10 December 2026)

Mahadi এর নির্দেশ: তার দেওয়া elementor-pro-4.4.2.zip ফাইলটা ভালো না খারাপ, বৈধ না অবৈধ, সেটা বিচার করার বিষয় না। কাজ হলো:

- Zip এর ভেতরের source পড়ে Pro widget গুলো কীভাবে বানানো, widget এর style গুলো কীভাবে দেওয়া (control এর selector structure, render wrapper, conditional output) সেটা বের করা।
- বের করা knowledge Knowledge Pack এ যোগ করা: প্রতিটা widget এর behaviour note আরও সমৃদ্ধ করা (how_it_works, render_structure, settings_behaviour, dependencies, limitations)।
- পাশাপাশি assets/data/responsive-widgets.json আর default CSS selector structure দরকার হলে cross-check করা।
- এই knowledge extension এর mapping engine আর prompt export দুটোতেই কাজে লাগবে।


## 5. Module A: Chrome Extension (Phase 0 MVP)

Directory: `~/workspace/pixelforge/extension/`। ফাইল: manifest.json, background.js (service worker), content.js, mapper.js, prompt-generator.js, pill-ui.css।

**UI:** activeTab এ minimal floating pill bar, 4টা button:

1. **Scan Section:** user এর বেছে দেওয়া একটা section capture।
2. **Scan Full Page:** পুরো page capture (নিয়ন্ত্রিত auto scroll, infinite scroll এ নির্দিষ্ট সীমায় থামা)।
3. **Breakpoints:** সব breakpoint এ responsive capture চালানো।
4. **Export Master Prompt:** section-by-section Master Build Prompt তৈরি (নিচে section 7 দেখো)।

**Multi-breakpoint capture (chrome.debugger, high-fidelity mode):**

- `Emulation.setDeviceMetricsOverride` দিয়ে width ladder: Elementor এর 7টা breakpoint 2400, 1440, 1366, 1200, 1024, 880, 767, সাথে 3টা mobile sub-width 480, 390, 320।
- কোন width এ padding, margin, size, font, direction বদলাল, শুধু সেই বদলটুকু Elementor device mode অনুযায়ী আলাদা (base, _tablet, _mobile, custom breakpoint suffix)।
- `CSS.getMatchedStylesForNode` দিয়ে আসল authored rule আর unit (%, px, vw, clamp, auto)। Computed px হুবহু বসবে না, unit সংরক্ষণ হবে। `margin: 0 auto` হলে alignment setting।

**যা যা capture হবে:**

- DOM: tag, class, attribute, text, image src, link href, bounding rect, position, z-index, overflow, transform, opacity।
- ::before আর ::after pseudo-element (overlay এর জন্য জরুরি)।
- :hover আর :focus state, `CSS.forcePseudoState` দিয়ে জোর করে চালু করে পড়া।
- Background: image, video, gradient, solid color, overlay color + opacity (ancestor chain ধরে)।
- Border-radius, box-shadow, form field (type, label, placeholder, width; input এর value কখনো না)।
- Animation: AOS, WOW.js, GSAP, CSS transition/keyframes, Lottie চেনা। Elementor Motion Effects এ মিললে সেখানে, না মিললে approximate flag।
- Font: @font-face scan, woff2 URL। Google Fonts সরাসরি, custom font Elementor Custom Fonts এ (licensing user এর দায়িত্ব)।
- Screenshot: debugger mode এ Page.captureScreenshot (captureBeyondViewport), fallback captureVisibleTab + stitch।

**Privacy নিয়ম:** password, cookie, token, input value, hidden field, inline script এর secret কখনো সংগ্রহ হবে না। Login, form submit, purchase নিজে থেকে চালানো যাবে না।

## 6. Module B: Mapping আর Custom CSS Gap Engine

1. Layout এর জন্য Container, content এর জন্য widget। খালি wrapper div বাদ, তবে যে parent এ background/layout/position দরকার সেটা থাকবে।
2. Pattern চিনলে সবচেয়ে specific native widget। Confidence কম হলে ভুল widget না বসিয়ে generic Container + Heading/Text/Image/Button।
3. Style সবচেয়ে উঁচু level এ (section background Container এ, প্রতিটা widget এ আলাদা না)।
4. Mapping শুধু whitelist এর 130টা classic widget আর Flexbox Container এ। Widget নাম hardcode না, Knowledge Pack আর target site এর registry থেকে।
5. প্রতিটা extracted style আগে widget এর native control list (knowledge-pack/widgets/<widget>.json + advanced-shared.json) এর সঙ্গে মেলানো হবে। মিললে native setting, breakpoint suffix সহ।
6. **Gap Engine:** native control এ না মিললে (বা 390px/320px sub-width tweak লাগলে) `selector` keyword দিয়ে পরিষ্কার, ready-to-paste Custom CSS। প্রতিটা widget এর advanced_selector_target ({{WRAPPER}} নাকি {{WRAPPER}} > .elementor-widget-container) মেনে লেখা হবে। প্রতিটা CSS ব্যবহার report এ থাকবে।
7. Absolute/fixed element: Advanced > Position, offset, z-index, parent এ position। Negative margin native margin এ।
8. Static card grid এ Loop Grid না। Loop Grid শুধু আসল CMS/product query তে।

**Widget Placement Rulebook (সংক্ষেপ):**

| Source এ যা | Elementor এ যা বসবে |
| --- | --- |
| Section/row/column wrapper | Container (direction, justify, align, gap, content width) |
| Hero, background image/video, overlay | Container background + overlay, ভিতরে Heading, Text Editor, Button |
| বামে text, ডানে form | Row container, 2 child container, ডানে Pro Form |
| Contact form | Pro Form (field width দিয়ে row) |
| Card grid | Grid/wrap flex container, card = Icon Box/Image Box, না মিললে child container |
| Pill/badge | Button (link ছাড়া) বা ছোট container |
| Pricing | Price Table (toggle থাকলে plugin recommendation) |
| Nav menu/dropdown | Theme Builder header এ Nav Menu + আসল WP Menu |
| Mega menu | Registry তে থাকলে Mega Menu widget, না থাকলে addon recommendation |
| Slider | Slides, Image Carousel, Media Carousel |
| FAQ | Accordion বা Toggle |
| Testimonial slider | Testimonial Carousel বা Reviews |
| Footer | Theme Builder Footer, একবারই |
| CMS/product grid | Loop Grid + Loop Item |

**Plugin Recommendation Rule:** native এ ঠিকমতো না হলে system বলবে কোন plugin লাগবে। Pricing toggle/data table: Essential Addons। Mega menu: ElementsKit বা Essential Addons। জটিল slider: Smart Slider 3 বা Prime Slider। Multi-step/conditional form: Fluent Forms বা Gravity Forms। পুরো site এ সর্বোচ্চ একটা general addon pack।

## 7. Master Build Prompt (Export)

Export Master Prompt button যে structured prompt বানাবে, সেটা শুধু settings এর তালিকা না। Mahadi এর নির্দেশ (10 December 2026) অনুযায়ী prompt টা এমনভাবে export হবে যেন যিনি prompt টা পাবেন, তিনি আগে থেকেই জানেন:

- কোন widget কী কাজ করতে পারে, কতটুকু করতে পারে (capability + limitation, Knowledge Pack এর behaviour note থেকে)।
- কোন section এ কোন widget টা ব্যবহার করতে হবে, আর কেন ওইটাই।
- Design হুবহু copy করতে গিয়ে widget এর limitation এ আটকালে, সেই gap এর জন্য তৈরি Custom CSS prompt এর ভেতরেই লেখা থাকবে।

প্রতিটা section এর জন্য prompt এ থাকবে:

1. Exact container hierarchy।
2. প্রতিটা widget এর native settings, breakpoint অনুযায়ী আলাদা (base/_tablet/_mobile/custom)।
3. Widget এর capability summary আর known limitation (short note)।
4. Copy-pasteable `selector` Custom CSS block, যেখানে native এ হয়নি।
5. Plugin recommendation, যেখানে native Pro widget যথেষ্ট না।
6. Content fields আলাদা করে (heading text, button text + link, image + alt, form placeholder), যাতে content কখনো CSS এর সঙ্গে মিশে না যায়।

এই knowledge prompt এর ভেতরে বসানো থাকায়, receiver এর জন্য প্রতিটা design হুবহু copy করা সহজ হবে।


## 8. Module C: WordPress Companion Plugin

Directory: `~/workspace/pixelforge/plugin/pixelforge/` (pixelforge.php, includes/ এ preflight, REST, builder, blueprint validator, admin)।

**Secure pairing:** WP dashboard এ pairing request, extension এ one-time code, verify হলে scoped short-lived token। যেকোনো সময় revoke। Extension এ কোনো secret key রাখা যায় না, নিরাপত্তা আসবে token + HTTPS + server-side validation থেকে।

**Endpoints (pixelforge/v1):** pair, capabilities, blueprint, assets, build, jobs/{id}, rollback/{id}, revoke। প্রতিটায় আলাদা permission callback, capability check, input schema validation।

**Build ধাপ:**

1. Preflight: Elementor/Pro version, Atomic বন্ধ কিনা (চালু থাকলে build শুরু হবে না, warning; plugin নিজে setting বদলাবে না), widget registry পড়া, ছোট test page (container + heading) দিয়ে classic structure render যাচাই।
2. Blueprint validate (schema version, size limit)।
3. Asset import: Media Library তে upload, নতুন attachment ID, alt text + original source সংরক্ষণ। Queue/chunk, যাতে PHP timeout না হয়।
4. Global color/font Elementor Kit এ, custom font Custom Fonts এ।
5. Header/footer একবার Theme Builder template, display condition সহ।
6. প্রতিটা page এর Elementor data লেখা (template: Elementor Full Width বা Canvas)। পুরনো data এর backup আগে। লেখা `wp_slash(wp_json_encode(...))` দিয়ে (এটা ছাড়া data corrupt হওয়ার অভিজ্ঞতা আমাদের আগের কাজে আছে)।
7. Read back করে JSON valid যাচাই। Invalid হলে সাথে সাথে rollback।
8. Elementor CSS cache regenerate।
9. Build history সংরক্ষণ: source URL, capture ID, version, generated CSS, asset mapping, report।

**Security নিয়ম:**

- HTTPS only, capability check, rate limit, payload size limit, timestamp + replay protection।
- Blueprint এর সব text/HTML/CSS untrusted: text এ wp_kses; CSS এ `</style>`, @import, বাইরের url(), unsafe selector ছেঁকে ফেলা।
- SVG sanitize বাধ্যতামূলক। MIME/extension allowlist।
- বাইরের URL fetch এ private IP, localhost, unsafe redirect বন্ধ (SSRF protection)।
- Source site এর JavaScript target site এ কখনো execute হবে না।
- Audit log; draft ছাড়া কিছু publish করতে explicit approval।

## 9. Blueprint (Extension থেকে Plugin এ যাওয়া data)

Versioned JSON। অচেনা বা ভাঙা schema সরাসরি build হবে না।

- **Top level:** schema_version, capture_id, source (url, title), viewports, design_tokens (colors, typography, spacing, shadows, radius), assets, pages, limitations।
- **প্রতিটা component এ:** stable ID, type, parent, children, bounding box, layout rules, styles, responsive variation, interactions, asset reference, confidence score, Elementor mapping recommendation।

## 10. Module D: QA Compare

- Development এ Playwright (একই browser, viewport, font)। Product এ extension এর ভেতরে screenshot + Pixelmatch compare।
- Normalization: font load পর্যন্ত অপেক্ষা, animation freeze, carousel প্রথম slide, cookie banner/chat widget mask।
- Compare এর ধরন: full page, section ভিত্তিক, text, link href, image position, element geometry।
- Score আলাদা: structure, visual, responsive, interaction। Pixel diff একটা metric, একমাত্র pass/fail না।
- Threshold: শুরুতে 2 থেকে 5 percent diff ধরে real test থেকে calibrate (অনুমান, মাপা নয়)।
- Loop: সর্বোচ্চ 5 iteration। একই mismatch বারবার এলে থেমে manual review report।

## 11. Module E: Correction (Phase 3 থেকে)

অগ্রাধিকার: container size, layout direction, gap, padding/margin, typography, image, color, border/shadow, hover, animation। আগে native setting। প্রতিটা correction এ পুরনো মান, নতুন মান, কারণ, before/after। প্রতিটা iteration এর পর build validation।

## 12. Roadmap

**Phase 0: Proof of Concept (এখন শুরু)**
- Pill bar (Scan Section, Scan Full Page, Breakpoints, Export Master Prompt), DOM + computed/authored style capture, সরল Blueprint।
- Knowledge Pack mapping + Custom CSS gap engine এর প্রথম version।
- Master Build Prompt export (widget knowledge সহ)।
- Pairing code + token, classic build, draft page।
- Test page: একটা single page landing page, hero + 3 column card grid (form না, form Phase 2 তে)। Test শুধু dev site এ।
- Pass শর্ত: HTML widget নেই, native container আছে, heading/text/image/button editable, Elementor editor এ page ঠিকমতো খোলে, সরল screenshot compare চলে।

**Phase 1: Capture আর Design Tokens**
- Authored CSS পূর্ণাঙ্গ, responsive ladder, hover/focus, background/overlay, animation detection। Media + font import, Kit global, breakpoint mapping।

**Phase 2: Pro widget আর Theme Builder**
- Form, Accordion, Tabs, Nav Menu, Slides, Price Table। Header/footer template, plugin recommendation engine।

**Phase 3: QA আর Correction**
- Section ভিত্তিক compare, responsive compare, scoring, correction loop, final report।

**Phase 4: Whole site**
- Multi-page crawler (max page, depth, URL pattern configurable), shared header/footer, internal link রূপান্তর।

**Phase 5: Novamira channel (optional)**
- নিজের site এর জন্য section by section build + live check। Core dependency না।

**Phase 6: Hardening**
- 10 থেকে 15টা real site এ test, security audit, Elementor version test, recovery test, documentation। তারপর public এর সিদ্ধান্ত।

## 13. Hard limits

- Form দেখতে হুবহু হবে, কিন্তু submit কোথায় যাবে (email, CRM, webhook) নতুন site এ আবার set করতে হবে।
- Login, checkout, search, dashboard এর backend clone হবে না, শুধু front-end look।
- জটিল GSAP choreography, canvas, WebGL, closed shadow DOM, অন্য domain এর iframe approximate থাকবে বা flag হবে।
- Image/font/লেখার copyright আর source site এর terms যাচাই user এর দায়িত্ব।
- Font না মিললে pixel diff শূন্য হবে না।

## 14. যাচাই বাকি (নিশ্চিত না)

1. Atomic বন্ধ থাকলে classic Container/Grid option target version এ ঠিকমতো আছে কিনা।
2. Elementor document save API meta + CSS regenerate নিজে সামলায় কিনা (না হলে raw meta + wp_slash)।
3. Content script থেকে cross-origin media fetch এ CORS আটকায় কিনা, background service worker এ host permission লাগে কিনা।
4. Page.captureScreenshot এর captureBeyondViewport লম্বা page এ নির্ভরযোগ্য কিনা।
5. Sub-767 width (480/390/320) এর tweak Elementor এ custom breakpoint চালু না করে Custom CSS দিয়েই সামলানো ঠিক পথ কিনা, নাকি target site এ Mobile Extra জাতীয় breakpoint চালু রাখতে হবে।

## 15. বর্তমান অবস্থা (10 December 2026)

- Knowledge Pack সম্পূর্ণ: 153 widget, 130 classic whitelist, behaviour notes, breakpoints, Custom CSS test verified। Pack size প্রায় 8MB।
- **Extension v0.0.02 (Mahadi এর নির্দেশে version 0.0.02 ই আছে):** popup capture (Scan Website, Capture Page, Capture Section), multi-breakpoint capture (chrome.debugger দিয়ে 10টা width: 1440, 1366, 1200, 1024, 880, 768, 600, 480, 375, 360; difference গুলো Elementor device mode এ merge হয়), header/footer আলাদা Blueprint record (Theme Builder এর জন্য), built-in Elementor knowledge base (knowledge/elementor-knowledge.js: widget settings inventory, output class, known limit, CSS fallback), Visual Build Prompt export (Download Build Prompt .md), screenshot compare। Phase 0 এর full live test 2026-12-09 এ pass করেছে (WordPress 7.2, Elementor 4.4.3, Atomic preflight gate সহ)। Locally validated, real Chrome এ এখনো live test হয়নি এমন অংশও আছে, সেটা আলাদা করে চিহ্নিত।
- **WordPress plugin:** REST blueprint/build route, preflight (Atomic gate, version check), builder, blueprint validator, admin। Pretty permalink (Post name) বাধ্যতামূলক।
- Phase 0 এর নতুন brief (floating pill bar: Scan Section, Scan Full Page, Breakpoints, Export Master Prompt; debugger high-fidelity capture; prompt এ widget knowledge বসানো) PixelForge chat এ পাঠানো হয়েছে, সেই অনুযায়ী extension এর পরের ধাপের কাজ চলবে।
- পরের ধাপ: Pro zip study দিয়ে pack সমৃদ্ধ করা, তারপর Phase 0 test page (hero + 3 column card grid) dev site এ।

---

## সংশোধনী, 10 December 2026: Plugin বাদ, শুধু Extension

Mahadi এর নির্দেশে WordPress Companion Plugin এর development বন্ধ। Plugin v0.0.02 যেমন আছে তেমনই repo তে থাকবে, frozen, আর এগোবে না। এখন থেকে পুরো জোর শুধু Chrome Extension এ: extension এতটাই detail Master Build Prompt দেবে যে সেই prompt অনুসরণ করলেই design হুবহু তৈরি হয়ে যাবে। Plan এর বাকি অংশ (capture, knowledge pack, mapping rule, prompt এর গঠন) আগের মতোই প্রযোজ্য, শুধু Build ধাপটা plugin এর বদলে prompt অনুসরণ করে মানুষ বা AI করবে।

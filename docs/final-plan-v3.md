# PixelForge: Final Plan v3 (Working Plan)

Adopted by Mahadi on 2026-12-09 as the working plan, with the 4 review fixes applied (marked FIX 1 to FIX 4). The V2.0 Master Technical Specification stays as reference.

তৈরি: 9 December 2026 | Product: PixelForge | Target: Classic Elementor + Elementor Pro (Atomic বাদ)

## 1. লক্ষ্য আর লক করা সিদ্ধান্ত

Chrome Extension একটা অনুমোদিত website এর visual design capture করবে। WordPress Companion Plugin সেটা Elementor এর native container আর widget দিয়ে editable draft page হিসেবে বানাবে। যেখানে native setting যথেষ্ট না, সেখানে Advanced > Custom CSS।

**লক করা সিদ্ধান্ত**

1. শুধু classic Elementor (container + widget) আর Elementor Pro widget। Atomic Editor, Atomic Element, Classes, Variables কখনো ব্যবহার হবে না।
2. HTML widget নিষিদ্ধ। Shortcode widget শুধু form বা slider plugin এর শেষ উপায়, আর report এ লেখা থাকবে।
3. সব content (heading, text, button, image, form field) widget এর নিজের field এ থাকবে। Custom CSS শুধু look এর জন্য।
4. Default output Draft Page। Production page overwrite হবে না।
5. আগে private tool। 10 থেকে 15টা real site এ পরীক্ষার পর public এর সিদ্ধান্ত।
6. Target site এ Elementor আর Elementor Pro লাগবে (Custom CSS, Form, Theme Builder, Nav Menu এর জন্য)।
7. কোনো converter 100 percent literal clone দেয় না। যা পারবে না সেটা আগে report হবে, চুপচাপ ভাঙা clone বানানো হবে না।

## 2. Atomic Editor বাদ রাখার নিয়ম

Elementor এর নিজের FAQ অনুযায়ী এপ্রিল 2026 থেকে নতুন site এ Atomic default চালু, আর সেটা WP Admin > Elementor > Editor > Settings > Atomic Editor থেকে বন্ধ করা যায়। তাই:

- Target site এ Atomic বন্ধ রাখতে হবে।
- Plugin এর preflight check: Atomic চালু দেখলে build শুরু হবে না, warning দেবে। Plugin নিজে setting বদলাবে না।
- Plugin কখনো atomic element type (নামের শুরুতে e- থাকা type) লিখবে না। Widget registry থেকে শুধু classic widget whitelist হবে।
- Preflight এ ছোট একটা test page (container + heading) বানিয়ে classic structure ঠিকমতো render হচ্ছে কিনা দেখে তবেই আসল build।
- Plugin এ test করা Elementor আর Pro version এর তালিকা থাকবে। তালিকার বাইরের version এ warning।

## 3. সিস্টেমের ৫টা module

- **A. Chrome Extension:** capture
- **B. Analyzer + Mapper:** Blueprint থেকে Elementor tree
- **C. Companion Plugin:** build, media, Kit, Theme Builder
- **D. QA Compare:** source বনাম clone
- **E. Correction:** Phase 3 থেকে

প্রবাহ: Capture > Blueprint > Map > Draft Build > Compare > Correct > Report।

## 4. Module A: Chrome Extension

- Manifest V3, plain JavaScript (FIX 4: TypeScript আপাতত না। Phase 0 আর Phase 1 plain JavaScript এই চলবে, যেভাবে extension টা ইতিমধ্যে বানানো হয়েছে। Codebase বড় হলে hardening এর সময় TypeScript এ যাওয়ার সিদ্ধান্ত আবার দেখা হবে)। Permission: activeTab, scripting। `chrome.debugger` নিজের ব্যবহারে default on (user এর opt in সহ), কারণ আসল CSS unit, hover state আর ভালো screenshot এটা ছাড়া কঠিন। Browser এ warning bar আসবে।
- UI: ছোট pill bar: Scan, Capture Section, Responsive Scan, Send to WordPress। স্থায়ী sidebar নেই।
- **DOM capture:** tag, class, attribute, text, image src, link href, computed style, bounding rect, position, z-index, overflow, transform, opacity, ::before আর ::after।
- **Authored CSS:** `CSS.getMatchedStylesForNode` দিয়ে আসল rule আর unit (%, vw, clamp, auto)। Computed px সরাসরি Elementor এ বসবে না। `margin: 0 auto` হলে alignment setting।
- **Responsive:** 1440, 768, 390 width এ capture (`Emulation.setDeviceMetricsOverride`)। সাথে source এর media query থেকে আসল breakpoint পড়ে Elementor এর কাছের breakpoint এ map হবে।
- **Hover আর focus:** `CSS.forcePseudoState` দিয়ে জোর করে চালু করে style পড়া।
- **Animation:** AOS, WOW.js, GSAP, CSS transition আর keyframes, Lottie চেনা। যেটা Elementor Motion Effects এ মেলে সেখানে যাবে। Intersection Observer বা জটিল GSAP সবসময় ধরা যায় না, তাই approximate হিসেবে flag হবে।
- **Form:** type, label, placeholder, width। Input এর value কখনো না।
- **Background:** image, video, gradient, solid color, overlay এর color আর opacity, ancestor chain ধরে।
- **Lazy load:** নিয়ন্ত্রিত auto scroll, scan limit, infinite scroll এ নির্দিষ্ট সীমায় থামা।
- **Media:** প্রথমে browser থেকে fetch, fallback হিসেবে server fetch। CORS আর hotlink failure report হবে।
- **Font:** `@font-face` scan করে woff2 URL। Google Fonts সরাসরি, নিজস্ব font Elementor Custom Fonts এ। Licensing user এর দায়িত্ব।
- **Screenshot:** debugger mode এ `Page.captureScreenshot` (captureBeyondViewport)। Fallback `captureVisibleTab` scroll আর stitch (rate limit আছে, sticky element এ duplicate হতে পারে)।

**Privacy নিয়ম:** password, cookie, token, input value, hidden field আর inline script এর secret কখনো সংগ্রহ হবে না। Login, form submit, purchase নিজে থেকে চালানো যাবে না।

## 5. Module B: Mapping নিয়ম

1. Layout এর জন্য container, content এর জন্য widget। খালি wrapper div বাদ। তবে যে parent এ background, layout বা position দরকার সেটা বাদ যাবে না।
2. Pattern চিনলে সবচেয়ে specific native widget। Confidence কম হলে ভুল widget না বসিয়ে generic container + Heading, Text, Image, Button।
3. Style সবচেয়ে উঁচু level এ। Section এর background container এ, প্রতিটা widget এ আলাদা না।
4. আগে native setting, শেষে Custom CSS। Custom CSS শুধু এসবে: pseudo-element, blend mode, gradient text বা border, জটিল hover, custom keyframe, native control এ না মেলা spacing। প্রতিটা rule selector দিয়ে scoped, আর প্রতিটা ব্যবহার report এ।
5. Absolute বা fixed element: Advanced > Position, offset, z-index, আর parent এ position। Negative margin native margin setting এ। Badge card container এর ভিতরে absolute।
6. Relative unit সংরক্ষণ হবে (%, vw, clamp)।
7. Static card grid এ Loop Grid নিষেধ। Loop Grid শুধু আসল CMS বা product query তে।
8. Repeated component আপাতত consistent structure হিসেবে। Elementor template দিয়ে reuse পরের ধাপে, কারণ এতে editability কমতে পারে।
9. **Widget নাম hardcode নয়।** Target site এর registry থেকে আসল widget আর control schema পড়ে mapping হবে। Registry তে না থাকলে unsupported report।

**Widget Placement Rulebook**

| Source এ যা দেখা যাবে | Elementor এ যা বসবে |
| --- | --- |
| Section, row, column wrapper | Container (direction, justify, align, gap, content width) |
| Hero, background image বা video, overlay | Container এর background আর overlay, ভিতরে Heading, Text Editor, Button |
| বামে text, ডানে form | Row container, 2 child container, ডানে card container এ Pro Form |
| Contact form | Pro Form (field width দিয়ে row) |
| Card grid | Grid বা wrap flex container, card = Icon Box বা Image Box, না মিললে child container |
| Pill বা badge | Button (link ছাড়া) বা ছোট container |
| Pricing | Price Table |
| Monthly/yearly toggle | Native নেই, plugin recommendation |
| Nav menu, dropdown | Theme Builder header এ Nav Menu + আসল WP Menu |
| Mega menu | Registry তে Mega Menu থাকলে সেটা, না থাকলে addon recommendation |
| Slider | Slides, Image Carousel বা Media Carousel |
| Gallery | Basic Gallery বা Pro Gallery |
| FAQ | Accordion বা Toggle |
| Testimonial slider | Testimonial Carousel বা Reviews |
| Footer | Theme Builder Footer, একবারই |
| CMS বা product grid | Loop Grid + Loop Item |

**Plugin Recommendation Rule:** native এ ঠিকমতো না হলে system বলবে কোন plugin লাগবে। Pricing toggle বা data table: Essential Addons। Mega menu: ElementsKit বা Essential Addons। জটিল slider: Smart Slider 3 বা Prime Slider। Conditional বা multi step form: Fluent Forms বা Gravity Forms। পুরো site এ সর্বোচ্চ একটা general addon pack।

## 6. Module C: WordPress Companion Plugin

**Secure pairing:** WordPress dashboard এ plugin pairing request তৈরি করে, extension এ one-time code দিলে verify হয়, তারপর scoped আর short-lived token। যেকোনো সময় revoke করা যাবে।

**Endpoints** (namespace: pixelforge/v1): pair, capabilities, blueprint, assets, build, jobs/{id}, rollback/{id}, revoke। প্রতিটায় আলাদা permission callback, capability check আর input schema validation।

**Build ধাপ**

1. Preflight: Elementor আর Pro version, Atomic বন্ধ কিনা, registry পড়া।
2. Blueprint validate (schema version, size limit)।
3. Asset import: Media Library তে upload, নতুন attachment ID বসানো, alt text আর original source সংরক্ষণ। Queue আর chunk দিয়ে, যাতে PHP timeout না হয়।
4. Global color আর font Elementor Kit এ। Custom font হলে Custom Fonts এ।
5. Header আর footer একবার Theme Builder template হিসেবে, display condition সহ।
6. প্রতিটা page এর জন্য Elementor data লেখা। Template: Elementor Full Width বা Canvas।
7. পুরনো data এর backup। লেখা `wp_slash(wp_json_encode(...))` দিয়ে। আমাদের Libasul কাজের অভিজ্ঞতায় এটা ছাড়া data corrupt হয়েছিল।
8. Read back করে JSON valid কিনা যাচাই। Invalid হলে সাথে সাথে rollback।
9. Elementor CSS cache regenerate।
10. Page এর Elementor template JSON export, আর build history (source URL, capture ID, version, generated CSS, asset mapping, report)।

**Security নিয়ম**

- HTTPS only, capability check, rate limit, payload size limit, timestamp আর replay protection।
- Extension এ কোনো secret key লুকানো যায় না। তাই নিরাপত্তা আসবে short-lived token, HTTPS আর server side validation থেকে।
- Blueprint এর সব text, HTML আর CSS untrusted। Text এ `wp_kses`। CSS এ `</style>`, `@import`, বাইরের `url()`, unsafe selector ছেঁকে ফেলা।
- SVG upload এর আগে sanitize বাধ্যতামূলক। MIME আর extension allow list।
- বাইরের URL fetch এ private IP, localhost, unsafe redirect বন্ধ (SSRF protection)।
- Source site এর JavaScript target site এ কখনো execute হবে না।
- Audit log, আর draft ছাড়া কিছু publish করতে explicit approval।

## 7. Blueprint (extension থেকে plugin এ যাওয়া data)

Versioned JSON। অচেনা বা ভাঙা schema সরাসরি build হবে না।

- **Top level:** schema\_version, capture\_id, source (url, title), viewports, design\_tokens (colors, typography, spacing, shadows, radius), assets, pages, limitations।
- **প্রতিটা component এ:** stable ID, type, parent, children, bounding box, layout rules, styles, responsive variation, interactions, asset reference, confidence score, Elementor mapping recommendation।

## 8. Module D: QA Compare

- **Development এ:** Playwright, একই browser, viewport আর font।
- **Product এ:** extension এর ভিতরেই screenshot আর Pixelmatch compare।
- **Normalization:** font load, animation freeze, carousel প্রথম slide এ, cookie banner আর chat widget mask।
- **Compare এর ধরন:** full page, section ভিত্তিক, text, link href, image position, element geometry।
- **Score আলাদা:** structure, visual, responsive, interaction। Pixel diff একটা metric, একমাত্র pass/fail না।
- **Threshold:** শুরুতে 2 থেকে 5 percent diff ধরে real test থেকে calibrate করা (এটা আমার অনুমান, মাপা নয়)।
- **Loop:** সর্বোচ্চ 5 iteration। একই mismatch বারবার এলে থেমে manual review report।

## 9. Module E: Correction (Phase 3 থেকে)

অগ্রাধিকার: container size, layout direction, gap, padding আর margin, typography, image, color, border আর shadow, hover, animation। আগে native setting। প্রতিটা correction এ পুরনো মান, নতুন মান, কারণ, before/after। প্রতিটা iteration এর পর build validation।

## 10. Roadmap

**Phase 0: Proof of Concept**

- Pill bar, DOM আর computed style capture, সরল Blueprint।
- Pairing code + token (একদম শুরু থেকে), classic build, draft page।
- Test page: hero আর একটা 3 column card grid। সাথে সরল screenshot compare।
- Pass: HTML widget নেই, native container আছে, heading, text, image, button editable, Elementor editor এ page খোলে।

**Phase 1: Capture আর Design Tokens**

- Authored CSS, responsive, hover আর focus, background আর overlay, animation detection।
- Media আর font import, Kit global, তিন breakpoint।

**Phase 2: Pro widget আর Theme Builder**

- Form, Accordion, Tabs, Nav Menu, Slides, Price Table।
- Header আর footer template, plugin recommendation।

**Phase 3: QA আর Correction**

- Section ভিত্তিক compare, responsive compare, scoring, correction loop, final report।

**Phase 4: Whole site**

- Multi page crawler (max page, depth, URL pattern configurable), shared header আর footer, internal link রূপান্তর।

**Phase 5: Novamira channel (optional)**

- নিজের site এর জন্য section by section build আর live check। এটা core dependency না।

**Phase 6: Hardening**

- 10 থেকে 15টা real site, security audit, Elementor version test, recovery test, documentation। তারপর public এর সিদ্ধান্ত।

## 11. Hard limits

- Form দেখতে হুবহু হবে, কিন্তু submit কোথায় যাবে (email, CRM, webhook) নতুন site এ আবার set করতে হবে।
- Login, checkout, search, dashboard এর backend clone হবে না, শুধু front end দেখতে একই।
- জটিল GSAP choreography, canvas, WebGL, closed shadow DOM, অন্য domain এর iframe approximate থাকবে বা flag হবে।
- Image, font আর লেখার copyright আর source site এর terms যাচাই করা user এর দায়িত্ব।
- Font না মিললে pixel diff শূন্য হবে না।

## 12. যাচাই করা বাকি (আমি নিশ্চিত নই)

1. Atomic বন্ধ থাকলে classic Container আর Grid layout option আপনার target version এ ঠিকমতো আছে কিনা।
2. Elementor এর document save API ব্যবহার করলে meta আর CSS regenerate নিজে সামলায় কিনা (না হলে raw meta + `wp_slash`)।
3. Elementor এর default breakpoint (tablet 1024, mobile 767 বলে আমার মনে হয়)।
4. Content script থেকে cross-origin media fetch এ CORS আটকায় কিনা, background service worker এ host permission লাগে কিনা।
5. Widget Advanced > Custom CSS আর Popup builder Pro এর feature কিনা, আপনার license এ আছে কিনা।
6. `Page.captureScreenshot` এর captureBeyondViewport দীর্ঘ page এ ঠিকমতো কাজ করে কিনা।

## 13. বাকি সিদ্ধান্ত

1. Phase 0 এর test website (FIX 3, একটাই shape লক করা হলো): একটা single page landing page, hero আর 3 column card grid। Form এই test page এ থাকবে না, কারণ form Phase 2 এর কাজ, form সহ test page Phase 2 তে আসবে।
2. Plugin আর extension এর নাম: ঠিক হয়ে গেছে (FIX 2): **PixelForge**। GitHub repo: MahadiWPDev/pixelforge, plugin slug: pixelforge, REST namespace: pixelforge/v1।
3. Private থেকে public হবে কিনা, হলে licensing আর Chrome Web Store policy এর extra কাজ।

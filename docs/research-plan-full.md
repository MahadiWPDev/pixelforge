# Any Website to Elementor Converter: Full Proof Plan

তৈরি: 9 December 2026
প্রজেক্ট: যেকোনো website (যেকোনো CMS বা custom code) visually capture করে Elementor তে native container আর native widget দিয়ে pixel perfect, fully editable clone বানানোর system।
Research ভিত্তি: Elementor official developer docs, Elementor help, WordPress.org, Chrome extension docs, MDN, Playwright আর BackstopJS docs থেকে যাচাই করা।

---

## 1. Research এর মূল রায়

System টা বানানো সম্ভব, এবং architecture টা এখন পরিষ্কার। তবে একটা সত্যি research বারবার নিশ্চিত করেছে: পৃথিবীর কোনো converter ই প্রতিটা website এর 100 percent literal clone auto দিতে পারে না। যেটা সম্ভব এবং যেটাই আমাদের target:

- যেসব জিনিস মাপা যায় (layout, spacing, size, radius, color, font, image, form field, placeholder, background, overlay) সেগুলোতে screenshot diff একটা agreed threshold এর নিচে নামানো, তিনটা breakpoint এই।
- যেসব জিনিস rendered page থেকে পাওয়াই যায় না (backend logic, form এর আসল processing, checkout, login system, canvas/WebGL অংশ, GSAP ScrollTrigger এর জটিল choreography, closed shadow DOM, অন্য domain এর iframe) সেগুলো system আগেই চিহ্নিত করে report দেবে, চুপচাপ ভাঙা clone বানাবে না।

বাজারের existing converter গুলোর অবস্থা research এ দেখা গেছে: AI to Elementor একবারে একটা page convert করে, nav আর form free version এ HTML widget হয়ে আসে। WPConvert rule based div mapping এ spacing আর breakpoint ভাঙে বলে নিজেরাই স্বীকার করে। htmltoelementor নিজেই বলে 100 percent হবে না। আমাদের পার্থক্য হবে এই জায়গাগুলোতে: live page থেকে computed style capture, Kit এ global color/font তোলা, media library তে asset import, header/footer আলাদা করে Theme Builder এ বানানো, আর screenshot compare loop।

---

## 2. সিস্টেমের ৪টা অংশ

### অংশ A: Chrome Extension (চোখ)
Manifest V3 extension। কোনো sidebar বা side panel খুলবে না। Extension icon এ click করলে ছোট একটা pill bar আসবে, তাতে মাত্র কয়েকটা option: Scan, Capture, Breakpoints, Send to WordPress।

ভিতরে যেভাবে কাজ করবে:
- Content script খোলা page এর rendered DOM হাঁটবে। প্রতিটা element এর জন্য window.getComputedStyle() দিয়ে আসল render হওয়া value নেবে, ::before আর ::after pseudo element সহ (overlay ধরার জন্য এটাই পথ)। getBoundingClientRect() দিয়ে pixel মাপ নেবে।
- Capture শুরুর আগে সে নিজে নিজে পুরো page টা ধীরে ধীরে scroll করবে, যাতে lazy load image আর scroll reveal animation গুলো load হয়ে যায়। Infinite scroll page হলে একটা সীমায় থেমে সেটা report এ জানাবে।
- Breakpoint capture হবে Chrome DevTools Protocol দিয়ে (chrome.debugger permission, user এর opt in সহ): Emulation.setDeviceMetricsOverride দিয়ে user এর window resize না করেই 1440 (desktop), 768 (tablet), 390 বা 375 (mobile) width এ page সাজিয়ে প্রতিটা width এর style আলাদা করে নেবে।
- Animation detection: data-aos attribute দেখলে AOS, window.gsap আর .pin-spacer দেখলে GSAP ScrollTrigger, .wow class দেখলে WOW.js চিনবে। যেটা Elementor Motion Effects এ মেলে সেটা সেখানে যাবে, GSAP এর জটিল scroll choreography hard limit হিসেবে flag হবে।
- Form detection: form এর ভিতরের প্রতিটা input এর type, width, label, placeholder text হুবহু তুলবে।
- Background detection: কোনো section এর পেছনে image, video, gradient নাকি solid color, এবং তার উপর overlay আছে কিনা, overlay এর color আর opacity, ancestor chain ধরে যাচাই করে নেবে।
- Permission: মূলত activeTab আর scripting, যাতে user যেই page এ click করবে শুধু সেখানেই চলবে। Debugger permission টা optional high fidelity mode হিসেবে আলাদা করে চাইবে, কারণ ওটা দিলে browser এ warning bar দেখায়।

### অংশ B: Mapping Engine (মস্তিষ্ক)
Extension থেকে পাওয়া raw DOM আর style data কে Elementor এর ভাষায় বদলানোর engine। এটা extension এর ভিতরেও চলতে পারে, companion plugin এর ভিতরেও, মূল নিয়মগুলো একই থাকবে।

মূল নীতি:
1. Layout এর জন্য container, content এর জন্য widget। শুধু wrapper হিসেবে থাকা div গুলো বাদ যাবে, না হলে Navigator এ অযথা শত শত খালি container ভরে যাবে।
2. Pattern চিনলে সবচেয়ে specific native widget টাই বসবে। Card মানে Icon Box বা Image Box, FAQ মানে Accordion, শুধু কিছুই না মিললে Heading বা Text Editor fallback।
3. Style বসবে সবচেয়ে উঁচু level এ যেখানে সেটা থাকে। Section এর background container এ, প্রতিটা widget এ আলাদা করে না।
4. যেটা native setting এ হয় সেটা native তে, যেটা হয় না শুধু সেটাই ওই element এর Advanced > Custom CSS এ selector দিয়ে। Custom CSS এর প্রতিটা ব্যবহার build report এ লেখা থাকবে, কারণ ওটা editability র দিক থেকে একটা ছোট খরচ।
5. HTML widget সম্পূর্ণ blacklist। Shortcode widget শুধু তখন, যখন কোনো form বা slider plugin এর output বসানো ছাড়া পথ নেই, এবং সেটা report এ স্পষ্ট লেখা থাকবে।

### অংশ C: WordPress Companion Plugin (হাত)
Target WordPress site এ install থাকবে। কাজ:
- Extension থেকে Design Blueprint JSON receive করা (site এর নিজস্ব token দিয়ে secure connection)।
- সব image, video, SVG download করে WP Media Library তে upload করা, নতুন attachment ID বসানো। বাইরের site এর hotlink রাখা হবে না, পরে link ভাঙার risk থাকে।
- Global color আর font গুলো Elementor Kit এ বসানো (system_colors, system_typography), যাতে পরে এক জায়গা থেকে পুরো site এর color বদলানো যায়।
- Header আর footer একবার বানিয়ে Theme Builder template হিসেবে সেভ করা (header, footer template type, পুরো site এ include condition), প্রতিটা page এ আলাদা করে না।
- প্রতিটা page এর জন্য _elementor_data লেখা, page template set করা: Elementor Full Width (elementor_header_footer, header/footer থাকবে) অথবা Elementor Canvas (elementor_canvas, header/footer থাকবে না) যেই page এ যেটা লাগে।
- Data লেখার পর Elementor এর CSS cache flush করা (post CSS regenerate), না হলে front end এ নতুন design দেখাবে না।
- প্রতিটা page এর একটা করে Elementor template JSON export ও রেখে দেওয়া, যাতে page টা অন্য site এ import করা যায় বা backup থাকে।
- Novamira channel (optional): Mahadi র নিজের workflow এর জন্য, একই data Novamira MCP দিয়ে পাঠিয়ে একটার পর একটা section বানানো আর প্রতিটার পর live check করার সুযোগ থাকবে। এটা core dependency না, কারণ Novamira connection মাঝে মাঝে পড়ে যায়।

### অংশ D: Compare Loop (যাচাই)
- Playwright দিয়ে source আর clone, দুটোই একই browser, একই viewport, একই font load অবস্থায় screenshot নেওয়া। Animation freeze করে, carousel প্রথম slide এ থামিয়ে, cookie banner আর chat widget mask করে।
- Pixelmatch বা Resemble.js দিয়ে full page diff আর প্রতিটা section এর আলাদা diff। Section diff থেকে বোঝা যাবে ঠিক কোন container এ ভুল আছে।
- শুধু pixel না, DOM check ও হবে: text মিলল কিনা, link এর href, image, আর মূল landmark গুলোর position কত pixel সরল।
- Pass এর মানদণ্ড আগে থেকে ঠিক করা থাকবে, যেমন প্রতি viewport এ diff ratio 0.1 থেকে 1 percent এর নিচে, এবং কোনো section এর আকার বদলে যাওয়া চলবে না।
- Loop চলবে যতক্ষণ সব section pass না করে। শেষে একটা human report: কোন section কতটা মিলল, কোথায় Custom CSS ব্যবহার হয়েছে, কোন অংশ hard limit এর জন্য approximate থাকল, কোন জায়গায় আলাদা plugin লাগল।

---

## 3. Widget তালিকা (HTML widget বাদে সব)

Research থেকে পাওয়া তালিকা। একটা গুরুত্বপূর্ণ সতর্কতা: Elementor কোনো একটাই official machine readable widget তালিকা প্রকাশ করে না, আর Pro বন্ধ code, তাই widget এর internal নাম (widgetType) version অনুযায়ী কিছুটা বদলায়। এজন্য আমাদের plugin কোনো নাম hardcode করবে না। Target site এ install হওয়ার পর plugin নিজে ওই site এর Elementor widget registry থেকে আসল তালিকা আর নাম পড়ে নেবে। এটাই সবচেয়ে নিরাপদ পথ।

### Free widgets (প্রায় 40টা)
Heading (heading), Text Editor (text-editor), Image (image), Video (video), Button (button), Divider (divider), Spacer (spacer), Google Maps (google_maps), Icon (icon), Image Box (image-box), Icon Box (icon-box), Star Rating (star-rating), Basic Gallery (image-gallery), Image Carousel (image-carousel), Icon List (icon-list), Counter (counter), Progress Bar (progress), Testimonial (testimonial), Tabs আর Nested Tabs (tabs, nested-tabs), Accordion আর Nested Accordion (accordion, nested-accordion), Toggle (toggle), Social Icons (social-icons), Alert (alert), SoundCloud, Shortcode (shortcode, শুধু escape hatch), Menu Anchor (menu-anchor), Sidebar (sidebar), Read More (read-more), Text Path (text-path), Link in Bio, আর WordPress এর নিজের widgets (wp-widget-*)।

### Pro widgets
Form (form), Nav Menu (nav-menu), Mega Menu (mega-menu), Slides (slides), Media Carousel (media-carousel), Testimonial Carousel (testimonial-carousel), Reviews (reviews), Posts (posts), Portfolio (portfolio), Loop Grid আর Loop Carousel (loop-grid, loop-carousel), Price Table (price-table), Price List (price-list), Flip Box (flip-box), Call to Action (call-to-action), Gallery (gallery), Animated Headline (animated-headline), Countdown (countdown), Share Buttons (share-buttons), Blockquote (blockquote), Template (template), Login (login), Lottie (lottie), Hotspot (hotspot), Video Playlist (video-playlist), Code Highlight (code-highlight), Progress Tracker (progress-tracker), Table of Contents (table-of-contents), PayPal Button, Stripe Button, Search Form (search-form), Sitemap (sitemap)।

### Theme Builder widgets (header, footer, single, archive template এর ভিতরে)
Site Logo, Site Title, Page Title, Post Title, Post Content, Post Excerpt, Featured Image, Author Box, Post Comments, Post Navigation, Post Info, Archive Title, Archive Posts, Search Form, Breadcrumbs।

### WooCommerce widgets (WooCommerce active থাকলে)
Products (woocommerce-products), Product Categories, Menu Cart, WooCommerce Breadcrumbs, আর single product এর পুরো family: Product Title, Price, Rating, Short Description, Stock, Add To Cart, Meta, Data Tabs, Images, Upsells, Related Products, Additional Information। এছাড়া Cart, Checkout, My Account page এর widgets।

### Version সতর্কতা
Elementor 4.x এ Atomic elements এসেছে (e-flexbox, e-grid জাতীয় নতুন structure)। Target site কোন version এ আছে সেটা plugin প্রথমেই check করবে, এবং classic container/widget পদ্ধতি সেই version এ ঠিকমতো render হচ্ছে কিনা একটা test page দিয়ে যাচাই করে তবেই আসল build শুরু হবে।

---

## 4. Widget Placement Rulebook (কোন জায়গায় কোন widget)

| Source এ যা দেখা যাবে | Elementor এ যা বসবে | মূল setting |
|---|---|---|
| Section, row, column, header, footer, nav এর wrapper | Container | flex direction, justify, align, gap, content width |
| Background video সহ hero, উপরে overlay | Container তে background video, ভিতরে boxed container এ Heading, Text, Button | background_background: video, background_overlay color আর opacity, min height 100vh |
| বামে heading আর paragraph, ডানে form (hero) | Row container, দুইটা child container (যেমন 55/45), বামে Heading + Text + Button, ডানে card container এর ভিতরে Pro Form | Form এর form_fields: প্রতিটা field এর type, label, placeholder, width; card এর background, radius, shadow, padding |
| শুধু form (contact, quote) | Pro Form widget | field width দিয়ে field এর row সাজানো; submit button text আর style |
| Card grid | Grid container বা wrap সহ flex container; card হয় Icon Box / Image Box, না মিললে child container এ Image + Heading + Text + Button | gap, equal height এর জন্য align stretch, card এর radius, shadow, hover transition |
| Pill বা badge | Button widget (link ছাড়া) বা Icon + Text সহ ছোট container | border radius 999px, ছোট padding, uppercase text, letter spacing |
| Pricing table | Pro Price Table, পাশাপাশি 3 বা 4টা | price, currency, period, features তালিকা, Popular plan এ ribbon |
| Monthly/yearly pricing toggle | Native widget নেই | Recommendation লাগবে, নিচে দেখুন |
| Nav menu, dropdown সহ | Theme Builder header এ Pro Nav Menu, পেছনে আসল WP Menu তৈরি করে | menu layout, dropdown animation, mobile hamburger breakpoint |
| Mega menu (বড় বহু column dropdown) | Pro Mega Menu (নতুন version এ), না থাকলে addon recommendation | - |
| Slider, hero slides | Pro Slides; শুধু image হলে Image Carousel; মেশানো media হলে Media Carousel | slides to show, autoplay, speed, arrows, pagination |
| Gallery | Free Basic Gallery বা Pro Gallery | columns, gap, lightbox, caption |
| FAQ | Accordion (একটা খোলা) বা Toggle (একাধিক খোলা) বা Nested Accordion | item title আর content, icon |
| Testimonial carousel | Pro Testimonial Carousel বা Reviews | slides to show, autoplay, navigation |
| Footer | Theme Builder Footer template, একবারই | column container, Social Icons, Icon List বা menu, copyright text |
| Product grid (আসল CMS product) | Loop Grid, একটা Loop Item template দিয়ে | query, columns, gap, pagination |
| Static card grid (CMS item না) | সাধারণ container দিয়েই | Loop Grid এখানে ব্যবহার হবে না, edit করা কঠিন হয়ে যায় |

### Custom CSS কখন ব্যবহার হবে
শুধু এই ক্ষেত্রে: pseudo element দিয়ে বানানো design, blend mode, gradient text বা gradient border, জটিল hover state, Motion Effects এ না মেলা keyframe animation, আর native control এ পৌঁছানো যায় না এমন একটা দুটো spacing। প্রতিটা ব্যবহার build report এ লেখা থাকবে।

### Plugin Recommendation Rule (Mahadi র নিয়ম)
Native Elementor আর Pro দিয়ে ঠিকমতো না হলে system চুপ করে ভাঙা জিনিস বানাবে না। সে বলবে কোন plugin লাগবে:
- Monthly/yearly pricing toggle বা বড় comparison table: Essential Addons (pricing toggle, advanced data table)।
- Mega menu বা advanced header: ElementsKit অথবা Essential Addons।
- জটিল slider (thumbnail sync, 3D effect): Prime Slider বা Smart Slider 3 (Smart Slider হলে edit ওই plugin এর ভিতরে হবে, সেটাও report এ লেখা থাকবে)।
- Conditional logic বা multi step জটিল form: Fluent Forms বা Gravity Forms, Elementor তে বসবে তাদের widget বা shortcode দিয়ে।
- Live Google review: Essential Addons এর Google Reviews জাতীয় widget।
নিয়ম: পুরো site এ সর্বোচ্চ একটা general addon pack। একাধিক pack একসাথে site ভারী করে আর নিজেদের মধ্যে conflict করে।

---

## 5. Editable Content Rule (Mahadi র নিয়ম)

Design Custom CSS দিয়ে হলেও content কখনো CSS বা code এর ভিতরে আটকে থাকবে না।
- প্রতিটা heading Heading widget এর title তে, paragraph Text Editor এ, button এর লেখা Button widget এ, image Image widget এ, form এর placeholder Form widget এর field setting এ থাকবে।
- পরে যে কেউ Elementor editor খুলে content বদলাতে পারবে, CSS ছোঁয়ার দরকার হবে না।
- Custom CSS শুধু look এর জন্য (size, color, radius, shadow, effect), content এর জন্য কখনো না।

---

## 6. Data যেভাবে তৈরি হবে

- _elementor_data: JSON array, প্রতিটা node এ id, elType (container বা widget), widgetType, settings, elements (ভিতরের node গুলো)।
- Setting এর value format Elementor এর নিয়মে: padding/margin হলো {unit, top, right, bottom, left, isLinked}, image হলো {id, url}, global color ব্যবহার হলে __globals__ এ Kit এর reference।
- Responsive: desktop value মূল key তে, tablet value তে _tablet suffix, mobile value তে _mobile suffix।
- Template export: প্রতিটা page Saved Template JSON হিসেবেও export হবে। পুরো site সরাতে হলে Elementor Kit export/import পথটাও plan এ থাকবে।
- Copy paste পথটা মূল পথ না। Research এ দেখা গেছে cross site paste Elementor 3.11 থেকে আছে, কিন্তু তার signature পদ্ধতি official ভাবে documented না। তাই সরাসরি plugin দিয়ে page বানানোই নির্ভরযোগ্য পথ, paste হবে পরীক্ষামূলক extra।

---

## 7. বাস্তব করতে যা যা লাগবে

1. Chrome browser আর extension developer mode (পরে Chrome Web Store এ publish চাইলে developer account)।
2. একটা test WordPress site, Elementor আর Elementor Pro active, Flexbox Container feature চালু। Version টা যেই site গুলোতে কাজ হবে তার সাথে মিলিয়ে রাখা।
3. Phase 0 এর জন্য একটা সহজ test website (একটা landing page, form আর card সহ হলে সবচেয়ে ভালো test হবে)।
4. কোনো paid API লাগবে না। Capture, mapping, build, compare, সব local code এ হবে। AI শুধু Phase 2 তে optional, জটিল Custom CSS সাজানোর সাহায্যের জন্য, সেটাও চাইলে।
5. Compare loop এর জন্য Playwright আর Pixelmatch জাতীয় open source tool, এগুলো free।

---

## 8. Roadmap

- Phase 0 (Proof): Extension এর pill bar, একটা section এ click বা পুরো page scan, auto scroll, একটা সহজ page এর capture, সেটা থেকে Elementor draft page। একটা page এই পুরো পথটা প্রমাণ হবে।
- Phase 1 (Core build): পুরো widget rulebook, Kit globals, media import, header/footer Theme Builder, Full Width আর Canvas সিদ্ধান্ত, তিন breakpoint।
- Phase 2 (Interactive): Form, slider, accordion, tabs, menu, animation mapping, plugin recommendation engine।
- Phase 3 (Whole site): একাধিক page crawl, প্রতিটা page template আকারেও save, link গুলো নতুন site এর ভিতরের link এ বদলানো।
- Phase 4 (Compare loop): Auto screenshot diff, section ভিত্তিক report, pass threshold, hard limit এর তালিকা সহ final report।
- Phase 5 (Novamira channel): Mahadi র নিজের site গুলোর জন্য Novamira দিয়ে section by section build আর live check mode।

---

## 9. Hard limits, আগেই পরিষ্কার

- Form দেখতে হুবহু হবে, কিন্তু form submit গিয়ে কোথায় যাবে (email, CRM, webhook) সেটা নতুন site এ আবার set করতে হবে। Source দেখে সেটা জানা যায় না।
- Login, checkout, search, user dashboard এর মতো backend অংশ clone হবে না, শুধু দেখতে যেমন সেরকম front end টা হবে।
- GSAP ScrollTrigger এর জটিল scroll choreography, canvas আর WebGL এর অংশ approximate থাকবে, system সেগুলো flag করে দেবে।
- অন্যের site এর image, font আর লেখা ব্যবহারে copyright এর বিষয়টা user এর সিদ্ধান্ত। System শুধু technical clone করবে।
- Font আলাদা হলে pixel diff কখনোই শূন্য হবে না, তাই source এর font টাই load করা গেলে সবচেয়ে কাছাকাছি ফল আসবে।

---

## 10. এখন যেসব সিদ্ধান্ত বাকি

1. Phase 0 এর test website কোনটা হবে।
2. Plugin আর extension এর নাম কি হবে।
3. এটা কি শুধু নিজের ব্যবহারের জন্য থাকবে, নাকি পরে public product হবে (public হলে licensing আর store policy র extra কাজ আছে)।

---

## 11. Amendment: Gemini review থেকে যোগ করা ৭টা technical point (9 December 2026)

Gemini র দেওয়া review Mahadi পাঠিয়েছেন। ৭টা point ই যাচাই করে সঠিক পাওয়া গেছে, তাই plan এ যোগ করা হলো। এর মধ্যে ৭ নম্বর point টা আমাদের নিজের কাজের অভিজ্ঞতাতেই প্রমাণিত: Libasul site এ December 2 আর 3 তারিখে wp_slash ছাড়া _elementor_data লিখতে গিয়ে দুইটা page এর data corrupt হয়েছিল, পরে history থেকে restore করতে হয়েছিল।

### 11.1 Relative unit এর ফাঁদ (অংশ A আর B তে যোগ)
getComputedStyle() সবসময় হিসাব করা pixel value দেয়। Source এ width: 50% থাকলে 1440px screen এ সে 720px বলবে, কিন্তু 720px বসিয়ে দিলে ছোট laptop এ design ভেঙে যাবে।
নিয়ম: শুধু computed style না, chrome.debugger এর CSS.getMatchedStylesForNode দিয়ে আসল CSS rule ও পড়তে হবে, যাতে বোঝা যায় আসল unit কি ছিল: %, vw, vh, clamp(), auto নাকি px। Elementor setting এ সেই আসল unit ই বসবে। Margin: 0 auto এর মতো case এ pixel না ধরে alignment setting (justify/align center) দিয়ে প্রকাশ করতে হবে।

### 11.2 Hover আর focus state capture (অংশ A তে যোগ)
সাধারণ capture এ hover state আসে না। Button, link আর card এর জন্য CDP CSS.forcePseudoState দিয়ে :hover আর :focus জোর করে চালু করে সেই অবস্থার style আলাদা করে পড়তে হবে। ফল Elementor এ যাবে widget এর Hover tab এর setting এ, আর সেখানে না মিললে selector:hover আকারে ওই element এর Custom CSS এ।

### 11.3 Custom font handling (অংশ A আর C তে যোগ)
Source site এর @font-face rule scan করে custom font এর .woff2 file এর URL সংগ্রহ হবে। Google Fonts হলে Elementor সরাসরি load করতে পারে, কিন্তু নিজস্ব server থেকে আসা premium font companion plugin download করে Elementor Custom Fonts এ register করবে, যাতে typography হুবহু মেলে আর font এর অভাবে pixel diff না বাড়ে। Font এর licensing এর দায়িত্ব user এর, system শুধু technical কাজটা করবে।

### 11.4 Browser থেকে media download (অংশ A আর C তে যোগ)
Cloudflare বা hotlink protection থাকা site থেকে WordPress server fetch করলে 403 আসতে পারে। যেহেতু user এর browser এ page টা load হয়েই আছে, extension নিজে image, video আর SVG এর blob data fetch করে WordPress এ পাঠাবে। Server fetch হবে শুধু fallback, প্রথম পথ browser fetch।

### 11.5 Overlap, absolute position, negative margin (Section 4 rulebook এ যোগ)
নতুন rule:
- কোনো element এর position: absolute বা fixed থাকলে Elementor এ Advanced > Position: Absolute বসবে, সাথে Horizontal আর Vertical Offset, এবং দরকার হলে z-index। Parent container এর position থাকতে হবে যাতে offset ঠিক জায়গা থেকে হিসাব হয়।
- Negative margin (যেমন hero র নিচে card overlap, margin-top: -60px) Elementor এ container বা widget এর native margin setting এই বসবে, Custom CSS এ ঠেলে দেওয়া হবে না।
- Badge বা floating element card এর corner এ থাকলে সেটা card container এর ভিতরে absolute position এ বসবে।

### 11.6 Compare loop দুই স্তরে (অংশ D তে যোগ)
- Development আর testing এর সময়: Playwright, কারণ এটা শক্তিশালী আর repeatable।
- আসল product এ: extension এর ভিতরেই compare। chrome.tabs.captureVisibleTab দিয়ে source tab আর WordPress preview tab এর screenshot, আর Pixelmatch (JavaScript library) দিয়ে diff, সব browser এর ভিতরে, কোনো Node.js server ছাড়া। এতে যেকোনো user এর computer এ setup ছাড়াই চলবে।
সতর্কতা: captureVisibleTab শুধু visible অংশ ধরে আর rate limit আছে (research অনুযায়ী প্রতি second এ সর্বোচ্চ 2 বার), তাই full page পেতে scroll আর stitch পদ্ধতিই লাগবে, যেটা plan এ আগেই আছে।

### 11.7 _elementor_data save এর সতর্কতা (অংশ C তে যোগ, বাধ্যতামূলক)
- Companion plugin অবশ্যই wp_slash ব্যবহার করবে: update_post_meta($post_id, '_elementor_data', wp_slash(wp_json_encode($elements)))। না হলে WordPress backslash খেয়ে ফেলে, Custom CSS আর quoted content ভেঙে পুরো page এর data corrupt হয়। এটা আমাদের নিজের Libasul কাজে December 2026 এ ঘটেছে এবং প্রমাণিত।
- Save এর পর data read back করে JSON valid কিনা যাচাই করা বাধ্যতামূলক। Valid না হলে আগের version এ ফিরে যাওয়া (প্রতিটা build এর আগে আগের _elementor_data এর backup রাখা হবে)।
- SVG upload এর আগে sanitizer দিয়ে পরিষ্কার করা বাধ্যতামূলক, না হলে XSS attack এর পথ খোলা থাকে।

### 11.8 Section 10 এর সিদ্ধান্তে Gemini র পরামর্শ (Mahadi র সিদ্ধান্ত বাকি)
- Test website: একটা single page SaaS বা agency landing page, যাতে hero তে বামে text আর ডানে form, 3 column feature card grid, আর নিচে FAQ accordion থাকে। এক page এই flex layout, Pro form আর widget mapping সব test হয়ে যাবে।
- Private আগে, public পরে: প্রথমে নিজের production কাজের জন্য বানিয়ে 10 থেকে 15টা real client site এ ব্যবহার করে edge case গুলো ধরা, তারপর refactor করে public product হিসেবে ছাড়া।
এই দুটো পরামর্শ যুক্তিসঙ্গত, তবে final সিদ্ধান্ত Mahadi র।

---

## 12. Amendment: ChatGPT review থেকে Production Architecture আপগ্রেড (9 December 2026)

ChatGPT plan টা review করে 8.5/10 দিয়েছে, verdict: Buildable। ওর মূল পরামর্শ: এটাকে সাধারণ screenshot converter হিসেবে না বানিয়ে Visual Reverse Engineering and Native Elementor Reconstruction Engine হিসেবে বানানো। নিচের আপগ্রেডগুলো যাচাই করে plan এ নেওয়া হলো। যেখানে এই section আগের section এর সাথে সাংঘর্ষিক, সেখানে এই section ই চূড়ান্ত।

### 12.1 Capture এখন তিন স্তরে (Section 2 অংশ A আপডেট)
প্রতিটা element এর জন্য তিন ধরনের তথ্য: Computed Style (browser আসলে যা দেখাচ্ছে), Authored CSS (আসল declaration, CDP CSS.getMatchedStylesForNode দিয়ে, CSS variable, media query আর container query সহ), আর Layout Geometry (আসল position, dimension, parent child সম্পর্ক)।

### 12.2 Breakpoint এখন adaptive (তিনটা fixed না)
1440, 768, 390 মূল viewport থাকবে, কিন্তু তার সাথে source CSS এর media query scan করে আসল breakpoint গুলো (1280, 1024, 992, 767, 480 জাতীয়) ধরা হবে, এবং সেই breakpoint এর আশেপাশে layout পরীক্ষা করে Elementor এ সমতুল্য responsive setting তৈরি হবে।

### 12.3 Animation আলাদা classification
Animation শুধু library চেনা না, প্রতিটার জন্য initial state, final state, duration, delay, easing, trigger, direction, transform, opacity, scroll dependency আলাদা করে ধরা হবে। Source হতে পারে CSS keyframes, transition, Intersection Observer, Web Animations API, JavaScript timeline, GSAP, Lottie। Scroll animation এর ক্ষেত্রে একাধিক scroll position এ visual sampling হবে, শুধু DOM দেখে choreography বোঝা যাবে না। Hover/focus capture শুধু button না, card, image, nav link, dropdown সহ সব interactive element এ চলবে।

### 12.4 Mapping Engine এখন তিন স্তর, Confidence Score সহ (Section 4 আপডেট)
- স্তর 1, Structural Intelligence: DOM tree থেকে section আর component boundary বোঝা।
- স্তর 2, Semantic Intelligence: element টা আসলে কি, hero, feature, pricing, testimonial, product card নাকি সাধারণ card, সেটা বোঝা। একই HTML structure দিয়ে অনেক রকম card হয়, তাই শুধু tag দেখে widget ঠিক হবে না।
- স্তর 3, Elementor Compilation: semantic blueprint থেকে native container, widget, responsive setting আর Custom CSS তৈরি।
প্রতিটা detection এ confidence score থাকবে। Confidence কম হলে ভুল specific widget না বসিয়ে general container, heading, text, image, button দিয়ে নিরাপদ structure তৈরি হবে, এবং বিষয়টা report এ থাকবে।

### 12.5 Elementor Compatibility Adapter (নতুন)
Companion plugin target site এ গিয়ে আগে পরীক্ষা করবে: Elementor version, Pro active কিনা, Classic container support, Atomic elements support (e-heading, e-paragraph জাতীয় atomic widget, যাদের data তে version, styles, interactions জাতীয় extra field থাকে), available widget registry, প্রতিটা widget এর control schema (শুধু নাম না), responsive control support, Custom CSS support, addon widgets, WooCommerce active কিনা। তারপর সেই site এ যা সত্যিই available, শুধু তাই ব্যবহার হবে।

### 12.6 Companion Plugin Security Hardening (Section 2 অংশ C আপডেট, বাধ্যতামূলক)
- Authentication: static token একা না। User initiated pairing, one time pairing code, short lived access token, request signature, timestamp validation, replay attack prevention, token revocation। প্রতিটা REST route এ proper permission_callback আর capability check। Nonce কখনো authorization এর বিকল্প না।
- JSON validation: extension থেকে আসা data সরাসরি লেখা যাবে না। Schema validation, payload size limit, allowed widget type তালিকা, allowed settings যাচাই, nested depth limit, URL validation, CSS sanitization, duplicate element ID check।
- Media security: MIME type যাচাই, file size limit, allowed extension তালিকা, SVG থেকে script আর event attribute সরানো, external reference filtering, upload permission check, filename sanitization।
- Privacy rule (নতুন, কঠোর): extension কখনো capture করবে না password field এর value, login session token, hidden CSRF token, cookie value, user এর টাইপ করা form input, API key বা credential। শুধু field এর structure, label আর placeholder যাবে।
- Save পদ্ধতি: সম্ভব হলে Elementor এর document/data layer দিয়ে save, direct post meta write হবে fallback। দুই ক্ষেত্রেই wp_slash, read back validation, আগের data এর backup, restore পথ আর build log বাধ্যতামূলক (Section 11.7 এর সাথে মিলিয়ে)।

### 12.7 Global Design System Extractor (নতুন module)
শুধু per widget style না, পুরো site এর design token বের হবে: primary, secondary, accent color, body আর heading font, container width, section padding, card radius, button radius, shadow মান, typography scale (H1 থেকে H6, body, small)। এগুলো Elementor Kit এর Global Colors আর Global Fonts এ বসবে, এবং widget setting এ global reference ব্যবহার হবে, যাতে পরে এক জায়গা থেকে পুরো site এর রঙ আর typography বদলানো যায়।

### 12.8 Asset Intelligence Engine (Section 2 অংশ C সম্প্রসারণ)
Media শুধু URL ধরে import না। প্রতিটা asset এর role চেনা হবে: hero background, section background, card image, logo, SVG icon, illustration, video, custom font। Image এর ক্ষেত্রে dimensions এর পাশাপাশি object-fit, object-position, position, overlay আর background attachment ও map হবে, না হলে Elementor এ বসালে দৃশ্য মিলবে না। Font এর ক্ষেত্রে license আর access যাচাই, WOFF2 এর পাশাপাশি variable font support, এবং weight/style অনুযায়ী register করা।

### 12.9 Compare Engine পুনর্গঠন (Section 2 অংশ D আর 11.6 আপডেট)
captureVisibleTab এর সীমা মেনে নেওয়া হলো: ওটা শুধু active tab এর visible অংশ ধরে, দুটো inactive tab একসাথে ধরা যায় না। তাই:
- Development এ: Playwright + Pixelmatch।
- Product এ: Chrome DevTools Protocol এর Page.captureScreenshot দিয়ে দুটো tab এই একই viewport আর scroll position এ screenshot।
- প্রয়োজনে optional local companion service।
আর একটাই pass threshold না রেখে তিনটা আলাদা score হবে: Structural Similarity, Visual Similarity, Responsive Similarity। তার সাথে unsupported elements আর functionality status আলাদা করে দেখানো হবে। Font antialiasing আর dynamic content এর কারণে সামান্য pixel difference স্বাভাবিক, সেটা score এ আলাদা করে বোঝা যাবে।

### 12.10 Header/Footer Intelligence (সম্প্রসারণ)
Header এর ধরন আলাদা করে detect হবে: transparent, sticky, sticky on scroll, mega menu, multi row, mobile drawer, announcement bar, floating CTA। একই site এ page ভেদে আলাদা header থাকলে (যেমন home এ transparent, ভিতরের page এ solid) Theme Builder এর display condition সেভাবেই map হবে।

### 12.11 Dry Run আর Human Approval (নতুন, বাধ্যতামূলক flow)
Extension সরাসরি WordPress এ লিখে ফেলবে না। Flow হবে: scan, blueprint তৈরি, blueprint validation, widget compatibility check, asset check, unsupported feature report, user approval, draft page তৈরি, visual comparison, final approval এর পর publish। এটা Mahadi র নিজের strict permission নিয়মের সাথেও মেলে।

### 12.12 Final Architecture: ৮টা Module
1. Chrome Capture Extension
2. Website Intelligence Engine
3. Design System Extractor
4. Elementor Mapping and Compiler
5. Asset and Font Manager
6. WordPress Companion Plugin (secure)
7. Visual QA and Comparison
8. Auto Correction and Final Report
AI বাধ্যতামূলক না। আগে deterministic rule based engine, পরে কঠিন semantic recognition আর CSS correction এ AI optional। এতে API খরচ ছাড়াই মূল system চলবে, যেটা আগের সিদ্ধান্তের সাথেই মেলে।

### 12.13 আরও পাঁচটা নতুন অংশ
- Full Website Crawler: internal link discovery, page তালিকা, header/footer consistency, repeated component detection, page navigation mapping, shared section এর reusable template। একই header/footer বারবার তৈরি হবে না।
- Interaction Reconstruction Engine: hover, dropdown, accordion, tabs, carousel, sticky, scroll reveal, popup, smooth scroll আলাদা করে পুনর্গঠন। Visual Clone আর Functional Clone আলাদা হিসেবে গণনা হবে। যেখানে functional clone native দিয়ে সম্ভব না, সেখানে স্পষ্ট report।
- Component Reuse Engine: একই card design অনেক জায়গায় থাকলে signature মিলিয়ে reusable template, shared design token, variation tracking। Navigator অযথা বড় হবে না।
- Dynamic Content Detection: product grid, blog grid, portfolio, team member জাতীয় dynamic অংশ Loop Grid, Loop Item বা CMS compatible structure এ যাবে, static widget এ আটকে যাবে না। অন্য CMS এর database source page থেকে পাওয়া যায় না, সেক্ষেত্রে নতুন WordPress data model বা content import লাগবে, সেটা report এ থাকবে।
- Build History আর Version Management: প্রতিটা build এর source URL, capture time, blueprint version, Elementor version, mapping log, generated CSS, আগের backup, comparison report, build status সংরক্ষণ। নতুন scan এ পুরোনো page মুছে না ফেলে difference দেখে update করার পথ থাকবে।

### 12.14 Revised Roadmap (আগের Phase 0-5 এর বদলে)
- Phase 0, Technical Proof of Concept: extension, DOM/CSS capture, একটা landing page scan, basic structural detection, native container/widget, draft page, প্রথম screenshot comparison। Success: একটা সাধারণ landing page HTML widget ছাড়া Elementor এ তৈরি হবে এবং editor এ edit করা যাবে।
- Phase 1, Capture Intelligence: computed + authored CSS, responsive analysis, hover/focus, animation sampling, asset extraction, font detection, design system extraction।
- Phase 2, Elementor Compiler: widget registry, Classic + Atomic compatibility, semantic mapping, native settings, Custom CSS generation, responsive values, component reuse।
- Phase 3, WordPress Integration: secure pairing, companion plugin, media import, Kit, Theme Builder, draft creation, backup/rollback।
- Phase 4, Interactive Reconstruction: menu, tabs, accordion, form, carousel, popup, animation, sticky।
- Phase 5, Whole Website: multi page crawler, URL mapping, shared component, dynamic content, page templates।
- Phase 6, Visual QA and Auto Correction: Playwright, Pixelmatch, section comparison, DOM verification, responsive verification, auto correction, final report।
- Phase 7, Product Hardening: 10 থেকে 15টা real website এ test, version compatibility, security audit, performance, error recovery, extension publishing প্রস্তুতি।
Phase 0 তে AI নেই। আগে প্রমাণ হবে সাধারণ HTML/CSS থেকে native Elementor structure হয় কিনা।

### 12.15 যেসব সিদ্ধান্ত বদলাবে না
HTML widget সম্পূর্ণ বাদ। Custom CSS শুধু design এর জন্য, content কখনো CSS তে না। Media Library তে import, hotlink না। Global color/typography Kit এ। Header/footer Theme Builder এ। Screenshot comparison দিয়ে যাচাই। Unsupported feature এর report লুকানো যাবে না। Private first, public পরে।

### 12.16 পরের কাজ
এই plan টাকে এখন একটানা সাজিয়ে Version 2.0 Production Architecture Specification আকারে নতুন করে লেখা উচিত, যেখানে থাকবে: পুরো technical architecture আর module dependency, extension ও plugin এর API contract, Classic ও Atomic compatibility strategy, security/validation/backup specification, phase অনুযায়ী development ও testing criteria, এবং প্রতিটা গুরুত্বপূর্ণ technical সিদ্ধান্তের পাশে official documentation reference। বর্তমান file টা Section 1 থেকে 12 পর্যন্ত জোড়া দেওয়া অবস্থায় আছে, v2 হবে পরিষ্কার একটাই document।

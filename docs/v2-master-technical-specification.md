# ANY WEBSITE TO ELEMENTOR CONVERTER

## V2.0 — Master Technical Specification

Project Type: Chrome Extension + WordPress Companion Plugin
Primary Goal: Any Website → Native Elementor Reconstruction
Architecture: Capture → Analyze → Compile → Build → Compare → Correct
Development Strategy: Private First, Public Product Later
HTML Widget: Strictly Prohibited

Source note: This specification was written by ChatGPT at Mahadi's request (he confirmed with a second yes there) and relayed to Muse on 2026-12-09. Adopted as the project's official master specification. It consolidates plan Sections 1 to 12.

---

## 1. PROJECT VISION

একটি Chrome Extension তৈরি করা হবে, যেটি ব্যবহারকারীকে যেকোনো অনুমোদিত ওয়েবসাইটের সম্পূর্ণ visual design, layout, typography, spacing, media, interaction এবং responsive behavior capture করার সুযোগ দেবে।

Captured information একটি structured Design Blueprint-এ রূপান্তরিত হবে।

তারপর WordPress Companion Plugin-এর মাধ্যমে সেই Blueprint ব্যবহার করে Elementor-এর Native Containers, Native Widgets এবং Native Settings দিয়ে সম্পূর্ণ editable website তৈরি হবে।

যেখানে Elementor-এর native controls দিয়ে source design পুনর্নির্মাণ সম্ভব নয়, সেখানে scoped Custom CSS ব্যবহার করা হবে।

Core Principles

1. Native Elementor elements first.
2. Editable content always.
3. Custom CSS for design only.
4. No full-page HTML widget.
5. No unnecessary third-party dependencies.
6. Responsive reconstruction is mandatory.
7. Automated visual verification.
8. Safe WordPress integration.
9. Unsupported features must be reported.
10. Never silently produce a broken reconstruction.

Expected Result

ব্যবহারকারী Elementor Editor খুলে প্রতিটি section, heading, paragraph, image, button, card, form এবং অন্যান্য supported elements আলাদাভাবে edit করতে পারবেন।

---

## 2. SYSTEM ARCHITECTURE

System-এর আটটি প্রধান module থাকবে।

Module 01 — Chrome Capture Extension

Responsibilities:

* DOM extraction
* Computed CSS extraction
* Authored CSS extraction
* Element geometry
* Responsive capture
* Hover/focus capture
* Animation detection
* Media identification
* Interaction inspection
* Screenshot capture

Module 02 — Website Intelligence Engine

Responsibilities:

* Section identification
* Semantic component detection
* Parent-child relationship analysis
* Flexbox/Grid reconstruction
* Component boundary detection
* Repeated component identification
* Confidence scoring

Module 03 — Design System Extractor

Responsibilities:

* Global color detection
* Typography extraction
* Spacing scale
* Container widths
* Border radius
* Shadows
* Button styles
* Breakpoint detection
* CSS variable extraction

Module 04 — Elementor Mapping & Compiler

Responsibilities:

* Elementor widget discovery
* Widget compatibility checking
* Native widget selection
* Container hierarchy generation
* Responsive settings generation
* Custom CSS generation
* Elementor document compilation

Module 05 — Asset & Font Manager

Responsibilities:

* Image extraction
* Background media extraction
* SVG processing
* Video processing
* Font identification
* Asset transfer
* WordPress Media Library integration

Module 06 — WordPress Companion Plugin

Responsibilities:

* Secure authentication
* Blueprint reception
* Elementor data generation
* Global Kit integration
* Theme Builder integration
* Page creation
* Template export
* Backup and rollback

Module 07 — Visual QA & Comparison Engine

Responsibilities:

* Screenshot comparison
* Section-level comparison
* DOM verification
* Responsive verification
* Pixel difference calculation
* Structural similarity analysis

Module 08 — Auto Correction Engine

Responsibilities:

* Spacing correction
* Typography correction
* Layout correction
* Image positioning correction
* Color correction
* CSS refinement
* Repeated comparison
* Final report generation

---

## 3. CHROME EXTENSION SPECIFICATION

### 3.1 Platform

* Chrome Extension Manifest V3
* JavaScript or TypeScript
* Content Scripts
* Background Service Worker
* Chrome Debugger API (optional high-fidelity mode)
* Chrome Storage for temporary configuration

### 3.2 Interface

Extension icon click করলে একটি compact floating pill interface দেখা যাবে।

Primary controls:

* Scan Website
* Capture Page
* Capture Section
* Responsive Scan
* Interaction Scan
* Send to WordPress

কোনো স্থায়ী sidebar বাধ্যতামূলক নয়।

### 3.3 DOM Capture

প্রতিটি relevant element-এর জন্য capture করতে হবে:

* Element tag
* Semantic role
* Class names
* Relevant attributes
* Parent element
* Child elements
* Text content
* Image source
* Link destination
* Computed styles
* Bounding rectangle
* Visibility
* Position
* Z-index
* Overflow
* Transform
* Opacity

Pseudo-elements:

* ::before
* ::after

বিশেষভাবে background overlay, decorative elements এবং generated content শনাক্ত করতে হবে।

Password, session token, cookie এবং ব্যক্তিগত form input value কখনো সংগ্রহ করা যাবে না।

### 3.4 CSS Capture

দুই ধরনের CSS data সংগ্রহ করতে হবে।

Computed CSS: ব্রাউজারে বাস্তবে render হওয়া final values।

Authored CSS: Source stylesheet-এর original declarations এবং media queries।

গুরুত্বপূর্ণ properties:

* Width / Height
* Min-width / Max-width
* Margin / Padding
* Display
* Flex properties
* Grid properties
* Gap
* Position
* Background
* Border
* Border radius
* Box shadow
* Font family
* Font size
* Font weight
* Line height
* Letter spacing
* Object fit
* Object position
* Transition
* Transform
* Animation

Relative units, CSS variables এবং clamp() expressions সংরক্ষণ করতে হবে।

Computed pixel value-কে সরাসরি Elementor-এ বসিয়ে responsive design নষ্ট করা যাবে না।

### 3.5 Responsive Capture

Default viewport profiles:

* Desktop: 1440px
* Tablet: 768px
* Mobile: 390px

এছাড়া source website-এর media queries এবং গুরুত্বপূর্ণ breakpoint শনাক্ত করতে হবে।

Responsive scan-এ capture করতে হবে:

* Element visibility
* Direction changes
* Column changes
* Font scaling
* Spacing changes
* Container width
* Image positioning
* Navigation changes

### 3.6 Interaction Capture

Capture targets:

* Hover
* Focus
* Active
* Dropdown
* Accordion
* Tabs
* Carousel
* Sticky navigation
* Scroll reveal
* Popup
* Button states

কোনো destructive action, form submission, purchase বা login automatically execute করা যাবে না।

### 3.7 Animation Detection

সমর্থিত detection targets:

* CSS Transitions
* CSS Keyframes
* AOS
* WOW.js
* GSAP
* Web Animations API
* Lottie
* Intersection Observer

প্রতিটি animation-এর trigger, duration, delay, easing, direction এবং transform information সংগ্রহ করতে হবে।

জটিল scroll choreography unsupported বা approximate হিসেবে চিহ্নিত করতে হবে।

### 3.8 Lazy Loading

Capture-এর আগে controlled auto-scroll চালাতে হবে।

* Lazy images load করা
* Scroll-triggered content reveal করা
* Background media শনাক্ত করা
* Infinite scroll সীমাবদ্ধ করা
* Maximum scan duration নির্ধারণ করা

একটি configurable scan limit থাকতে হবে।

---

## 4. WEBSITE INTELLIGENCE ENGINE

এটি raw capture-কে meaningful website structure-এ রূপান্তর করবে।

### 4.1 Structural Detection

Identify:

* Header
* Navigation
* Hero
* Content sections
* Columns
* Card grids
* CTA
* Pricing
* FAQ
* Testimonials
* Gallery
* Footer

### 4.2 Semantic Detection

| Source Pattern | Classification |
|---|---|
| Large heading + description + CTA | Hero |
| Repeated image and text groups | Feature Cards |
| Multiple price columns | Pricing |
| Repeated question-answer rows | FAQ |
| Customer quote and identity | Testimonial |
| Logo collections | Logo Grid |
| Image with overlay text | Banner |
| Form and descriptive content | Contact Section |

### 4.3 Confidence Score

প্রতিটি detected component-এর confidence score থাকবে।

Low confidence হলে ভুল specific widget নির্বাচন না করে generic native container structure ব্যবহার করতে হবে।

Confidence score বাস্তব dataset দিয়ে calibrate করতে হবে।

### 4.4 Component Reuse

Repeated components শনাক্ত করে reusable Elementor templates অথবা consistent widget structures তৈরি করতে হবে।

একই design-এর component বারবার নতুনভাবে তৈরি করা যাবে না, যদি reusable structure ব্যবহার করা সম্ভব হয়।

---

## 5. DESIGN SYSTEM EXTRACTOR

পুরো website-এর visual language বের করতে হবে।

### 5.1 Global Colors

* Primary
* Secondary
* Accent
* Background
* Surface
* Text
* Muted
* Border
* Success / Warning / Error

### 5.2 Typography

* Primary font
* Heading font
* Body font
* H1–H6
* Paragraph
* Small text
* Button typography
* Font weights
* Line heights
* Letter spacing

### 5.3 Spacing System

* Section padding
* Container padding
* Element gaps
* Card padding
* Heading margins
* Button spacing

### 5.4 Visual Tokens

* Border radius
* Box shadow
* Border width
* Gradient
* Overlay
* Container width
* Breakpoint values

### 5.5 Elementor Integration

Global tokens Elementor Site Settings / Kit-এ map করতে হবে।

একই global token বারবার hardcode না করে shared references ব্যবহার করতে হবে।

---

## 6. ELEMENTOR COMPILER

### 6.1 Compatibility Detection

Build শুরু করার আগে detect করতে হবে:

* WordPress version
* Elementor version
* Elementor Pro status
* Available widgets
* Available controls
* Container support
* Atomic element support
* Custom CSS support
* WooCommerce status
* Installed addon packs

### 6.2 Compatibility Adapter

একটি adapter layer থাকবে। এটি Classic এবং Atomic Elementor structures-এর মধ্যে compatibility পরিচালনা করবে।

কোনো widget-এর internal name বা setting structure অনুমান করে ব্যবহার করা যাবে না। Target installation-এর actual widget registry এবং control definitions থেকে mapping তৈরি করতে হবে।

যে widget বা control available নয়, সেটি unsupported হিসেবে report করতে হবে।

### 6.3 Widget Mapping Priority

Priority:

1. Native Elementor Widget
2. Native Elementor Container
3. Native Responsive Controls
4. Native Motion Effects
5. Scoped Custom CSS
6. Approved third-party widget
7. Unsupported feature report

HTML Widget সর্বাবস্থায় নিষিদ্ধ।

### 6.4 Mapping Examples

| Source Design | Elementor Reconstruction |
|---|---|
| Hero | Container + Heading + Text + Button |
| Image Card | Container + Image + Heading + Text |
| Icon Card | Icon Box অথবা Container composition |
| CTA | Container + Heading + Button |
| FAQ | Accordion |
| Tabs | Tabs |
| Contact Form | Pro Form |
| Navigation | WordPress Menu + Nav Menu |
| Pricing | Price Table অথবা native containers |
| Product Grid | Loop Grid |
| Gallery | Gallery |
| Footer | Theme Builder Footer |

### 6.5 Container Rules

Container ব্যবহার হবে: Layout structure, Flexbox, Grid, Alignment, Background, Overlay, Padding, Margin, Gap, Positioning।

অপ্রয়োজনীয় wrapper বাদ দিতে হবে। কিন্তু এমন parent container বাদ দেওয়া যাবে না, যার background, layout, positioning বা responsive behavior প্রয়োজনীয়।

### 6.6 Custom CSS Rules

Custom CSS শুধু visual reconstruction-এর জন্য।

Allowed: Complex hover, Pseudo-elements, Gradient borders, Gradient text, Unsupported visual effects, Custom keyframes, Special positioning।

Not allowed: Heading content, Paragraph content, Button text, Image content, Form labels, Main page content।

প্রতিটি CSS rule section বা widget-এর সঙ্গে scoped থাকতে হবে। CSS injection, unsafe selectors এবং global style conflicts প্রতিরোধ করতে হবে।

---

## 7. ASSET & FONT MANAGER

### 7.1 Asset Types

Images, SVG, Videos, Background images, Logos, Icons, Illustrations, Fonts।

### 7.2 Media Processing

প্রথমে browser-side accessible asset transfer চেষ্টা করতে হবে। Fallback হিসেবে server-side fetch করা যেতে পারে। CORS, hotlink protection, authentication এবং signed URL failure report করতে হবে।

### 7.3 WordPress Media Library

প্রতিটি imported asset-এর জন্য: New attachment ID, File URL, MIME type, Dimensions, Alt text, Original source reference সংরক্ষণ করতে হবে।

### 7.4 SVG Security

SVG sanitization বাধ্যতামূলক। Script, event handlers, dangerous external references এবং unsafe embedded content বাদ দিতে হবে।

### 7.5 Fonts

WOFF2 support, Font family detection, Weight detection, Variable font support, Elementor Custom Fonts integration। Font licensing এবং permission যাচাইয়ের দায়িত্ব ব্যবহারকারীর।

---

## 8. WORDPRESS COMPANION PLUGIN

### 8.1 Responsibilities

Secure connection, Blueprint reception, Data validation, Media import, Elementor page creation, Global Kit update, Theme Builder integration, CSS regeneration, Backup, Rollback, Build history।

### 8.2 Secure Pairing

Connection flow:

1. User WordPress Dashboard-এ plugin install করবে।
2. Plugin pairing request তৈরি করবে।
3. User extension থেকে pairing শুরু করবে।
4. One-time pairing code verify হবে।
5. Scoped access token তৈরি হবে।
6. Token securely store হবে।
7. User চাইলে connection revoke করতে পারবে।

Access token short-lived হবে এবং প্রয়োজনে refresh করতে হবে। প্রতিটি request-এ authentication, timestamp validation এবং replay protection থাকবে। WordPress REST API permission callbacks এবং capability checks বাধ্যতামূলক।

### 8.3 API Endpoints

প্রস্তাবিত endpoints:

* POST /wp-json/website-converter/v1/pair
* GET /wp-json/website-converter/v1/capabilities
* POST /wp-json/website-converter/v1/blueprint
* POST /wp-json/website-converter/v1/assets
* POST /wp-json/website-converter/v1/build
* GET /wp-json/website-converter/v1/jobs/{job_id}
* POST /wp-json/website-converter/v1/rollback/{job_id}
* POST /wp-json/website-converter/v1/revoke

প্রতিটি endpoint-এর জন্য আলাদা permission এবং input validation থাকবে।

### 8.4 Elementor Data

Elementor document tree তৈরি করতে হবে। Node structure: id, elType, widgetType, settings, elements। Nested elements সঠিকভাবে তৈরি করতে হবে। Responsive values Elementor-এর actual control schema অনুযায়ী generate করতে হবে।

### 8.5 Data Persistence

_elementor_data write করার আগে JSON encoding সফল হয়েছে কিনা যাচাই করতে হবে। WordPress post meta save করার সময় wp_slash() ব্যবহার করতে হবে। Save-এর পরে data read-back এবং JSON validation বাধ্যতামূলক। Previous version backup রাখতে হবে। কোনো validation failure হলে build abort করে rollback করতে হবে। Direct internal metadata usage Elementor version compatibility tests-এর অধীন থাকবে।

### 8.6 Theme Builder

Header এবং Footer আলাদা Theme Builder templates হিসেবে তৈরি করতে হবে। একই header/footer প্রতিটি page-এ duplicate করা যাবে না। Source website-এ conditional header থাকলে corresponding display conditions তৈরি করতে হবে।

### 8.7 Page Templates

Page requirements অনুযায়ী Elementor Full Width অথবা Canvas ব্যবহার করতে হবে। Original page-এর content area এবং global header/footer behavior পরীক্ষা করতে হবে।

### 8.8 Build History

প্রতিটি build-এর সঙ্গে সংরক্ষণ করতে হবে: Source URL, Capture ID, Blueprint version, Elementor version, Build timestamp, Generated CSS, Asset mapping, Previous data backup, Comparison report, Build status।

---

## 9. BLUEPRINT DATA CONTRACT

Extension এবং Companion Plugin-এর মধ্যে একটি versioned JSON contract থাকবে।

```json
{
  "schema_version": "1.0",
  "capture_id": "unique-capture-id",
  "source": {
    "url": "https://example.com/",
    "title": "Example Website"
  },
  "viewports": [
    { "name": "desktop", "width": 1440, "height": 900 },
    { "name": "tablet", "width": 768, "height": 1024 },
    { "name": "mobile", "width": 390, "height": 844 }
  ],
  "design_tokens": {
    "colors": [],
    "typography": [],
    "spacing": [],
    "shadows": [],
    "radius": []
  },
  "assets": [],
  "pages": [
    {
      "source_path": "/",
      "sections": []
    }
  ],
  "limitations": []
}
```

প্রতিটি section-এর জন্য আলাদা structured record থাকবে। প্রতিটি record-এ থাকতে হবে: Stable component ID, Component type, Parent ID, Children, Bounding box, Layout rules, Styles, Responsive variations, Interactions, Asset references, Confidence score, Elementor mapping recommendation।

Blueprint versioning বাধ্যতামূলক। কোনো malformed বা unsupported schema সরাসরি build করা যাবে না।

---

## 10. FULL WEBSITE CRAWLER

একাধিক page capture করার জন্য আলাদা crawler module থাকবে।

Responsibilities: Internal link discovery, URL normalization, Duplicate URL prevention, Page classification, Shared header/footer detection, Shared component detection, Page hierarchy, Navigation mapping, Asset reuse।

Crawler-এর জন্য configurable: Maximum pages, Maximum depth, Allowed URL patterns, Excluded URL patterns, Scan timeout।

Authentication-protected page কেবল ব্যবহারকারীর অনুমোদিত session এবং explicit action-এর মাধ্যমে scan করা যাবে।

---

## 11. INTERACTION RECONSTRUCTION

প্রতিটি interaction-এর জন্য আলাদা mapping strategy থাকবে।

| Source Interaction | Target |
|---|---|
| Dropdown | Native Menu |
| Accordion | Accordion |
| Tabs | Tabs |
| Carousel | Native Carousel |
| Sticky Header | Sticky Position |
| Scroll Reveal | Motion Effects |
| Simple Hover | Native Hover Controls |
| Complex Hover | Scoped CSS |
| Popup | Elementor Popup |
| Multi-step Form | Supported Form Plugin |

Visual appearance এবং functional behavior আলাদাভাবে যাচাই করতে হবে। শুধু দেখতে একই হলেই functional reconstruction complete হিসেবে গণ্য হবে না।

---

## 12. VISUAL QA & COMPARISON

### 12.1 Development Testing

Playwright দিয়ে source এবং clone একই browser environment-এ পরীক্ষা করতে হবে।

### 12.2 Production Comparison

Chrome-side screenshot capture এবং Pixelmatch comparison ব্যবহার করা যেতে পারে। Full-page comparison-এর জন্য scroll-based capture এবং stitching প্রয়োজন হলে সেটি ব্যবহার করতে হবে।

Muse note (from plan Section 12.9, kept as a refinement): production screenshot capture-এর মূল পথ হবে CDP Page.captureScreenshot, কারণ captureVisibleTab শুধু active tab-এর visible অংশ ধরে।

### 12.3 Comparison Types

1. Full-page screenshot
2. Section-level screenshot
3. Typography comparison
4. Image position comparison
5. Layout geometry comparison
6. DOM text comparison
7. Link verification
8. Responsive comparison

### 12.4 Normalization

Comparison-এর আগে: Fonts loaded, Same viewport, Same scroll position, Animation controlled, Carousel state fixed, Dynamic content handled, Cookie banners handled, Chat overlays handled। Source এবং clone-এ সমতুল্য অবস্থার screenshot নিতে হবে।

### 12.5 Scoring

আলাদা score: Structural Similarity, Visual Similarity, Responsive Similarity, Interaction Similarity। Pixel difference একটি metric হবে, একমাত্র pass/fail metric নয়। Threshold configurable এবং বাস্তব test data দিয়ে নির্ধারণ করতে হবে।

---

## 13. AUTO CORRECTION ENGINE

Comparison report থেকে correction candidate তৈরি হবে।

Correction priority:

1. Incorrect container dimensions
2. Incorrect layout direction
3. Incorrect gaps
4. Padding and margin
5. Typography
6. Image sizing and positioning
7. Colors
8. Borders and shadows
9. Hover states
10. Animation differences

Correction system native Elementor settings-কে অগ্রাধিকার দেবে। প্রতিটি correction-এর জন্য: Original value, Proposed value, Reason, Confidence, Affected element, Before/after comparison রাখতে হবে। প্রতিটি iteration-এর পরে build validation চালাতে হবে। Maximum correction iterations configurable থাকবে। একই mismatch বারবার হলে correction loop থামিয়ে manual review report তৈরি করতে হবে।

---

## 14. SECURITY SPECIFICATION

Mandatory security controls: Authentication, Authorization, Capability checking, Request signature, Replay prevention, Input schema validation, Payload size limit, MIME validation, File extension validation, SVG sanitization, CSS validation, URL validation, SSRF protection, CSRF protection, Token revocation, Build backup, Rollback, Audit logs।

বিশেষভাবে external asset URL import করার সময় private IP, localhost, internal network এবং unsafe redirects প্রতিরোধ করতে হবে। Blueprint-এর text এবং HTML-like content untrusted data হিসেবে বিবেচনা করতে হবে। কোনো source website-এর JavaScript target WordPress site-এ সরাসরি execute করা যাবে না।

---

## 15. FAILURE HANDLING

প্রতিটি major operation-এর জন্য explicit error status থাকবে।

Examples: CAPTURE_FAILED, CSS_EXTRACTION_INCOMPLETE, UNSUPPORTED_COMPONENT, WIDGET_UNAVAILABLE, ASSET_IMPORT_FAILED, FONT_IMPORT_FAILED, BLUEPRINT_INVALID, ELEMENTOR_BUILD_FAILED, CSS_REGENERATION_FAILED, VISUAL_COMPARISON_FAILED, ROLLBACK_FAILED।

কোনো failure হলে partial result report করতে হবে। Production page overwrite করা যাবে না। Default output হবে Draft Page।

---

## 16. DEVELOPMENT ROADMAP

Phase 0 — Proof of Concept

Build: Basic Chrome Extension, Scan button, DOM capture, Computed CSS capture, Section detection, Basic Blueprint, WordPress connection, Elementor draft generation।

Test page: Hero section, Two-column layout, Three-column cards, Contact form, FAQ।

Acceptance criteria: HTML Widget ব্যবহার হবে না। Native Elementor containers থাকবে। Heading, text, image এবং button editable হবে। Draft page successfully তৈরি হবে। Elementor Editor-এ page open হবে।

Phase 1 — Capture Intelligence: Authored CSS, Responsive capture, Hover/focus, Background detection, Animation detection, Asset extraction, Design System extraction।

Phase 2 — Elementor Compiler: Widget registry, Control schema discovery, Classic compatibility, Atomic compatibility, Native mapping, CSS generation, Component reuse।

Phase 3 — WordPress Integration: Secure pairing, Media Library, Global Kit, Theme Builder, Page templates, Backup and rollback, Build logs।

Phase 4 — Interactive Reconstruction: Forms, Menus, Tabs, Accordion, Carousel, Popup, Animation, Sticky elements।

Phase 5 — Full Website Reconstruction: Multi-page crawler, URL mapping, Shared components, Dynamic content, Global header/footer, Multiple templates।

Phase 6 — Visual QA: Playwright, Pixelmatch, DOM comparison, Responsive comparison, Section-level report, Auto correction।

Phase 7 — Product Hardening: 10–15 real website tests, Security audit, Performance testing, Elementor version testing, Recovery testing, Documentation, Public release preparation।

---

## 17. ACCEPTANCE CRITERIA

একটি phase complete বলা যাবে তখনই, যখন তার নির্দিষ্ট acceptance tests pass করবে।

Phase 0: একটি website capture সফল। Blueprint valid। Elementor draft created। Native widgets confirmed। Content editable। No HTML widget। No broken media।

Phase 1: Responsive variations detected। Authored CSS captured where accessible। Hover/focus state captured। Major design tokens extracted।

Phase 2: Available widget registry used। Unsupported widget detected। Native controls preferred। CSS scoped। No arbitrary widget names assumed।

Phase 3: Secure pairing works। Asset validation works। Elementor data remains valid। Backup and rollback work। Draft generation works।

Phase 6: Screenshot comparison repeatable। Major layout mismatch identified। Section-level correction works। Responsive report generated।

Final Product: Editable Elementor structure। No monolithic HTML widget। No unauthorized source code execution। No accidental production overwrite। Transparent limitation report। Reproducible build history।

---

## 18. KNOWN LIMITATIONS

নিচের বিষয়গুলো guaranteed automatic reconstruction-এর বাইরে থাকবে: Backend business logic, Authentication systems, Payment processing, Checkout logic, CRM integration, Complex server-side CMS queries, Closed Shadow DOM, Restricted cross-origin iframe, Canvas/WebGL, Complex GSAP choreography, Third-party authenticated applications।

এসবের visual approximation সম্ভব হতে পারে, কিন্তু functional equivalence দাবি করা যাবে না। Source assets, fonts এবং content ব্যবহারের ক্ষেত্রে licensing ও authorization যাচাই করতে হবে।

---

## 19. DEVELOPMENT TECHNOLOGY STACK

Chrome Extension: Manifest V3, TypeScript, JavaScript, Chrome Scripting API, Chrome Debugger API, Chrome Storage API, CSSOM / DOM APIs।

WordPress Plugin: PHP, WordPress REST API, WordPress Media API, Elementor Document/Data APIs, Elementor Widget Registry, WordPress security APIs।

Comparison: Playwright, Pixelmatch, PNG processing library, DOM geometry comparison।

Optional AI: AI ব্যবহার করা যেতে পারে complex component classification, semantic analysis, unusual layout recognition, CSS correction suggestions-এ। Core capture এবং basic compilation AI ছাড়াই চলতে হবে।

---

## 20. FINAL DEVELOPMENT RULES

1. Build must be modular.
2. Capture and compilation must remain separate.
3. Blueprint must be versioned.
4. Elementor widget availability must be detected dynamically.
5. Native widgets must always be prioritized.
6. HTML widget is permanently prohibited.
7. Content must remain editable.
8. Custom CSS must remain scoped.
9. Responsive behavior must be tested.
10. Assets must be validated.
11. WordPress data must be backed up.
12. Failed builds must be recoverable.
13. Production publishing requires explicit approval.
14. Unsupported features must be reported.
15. Every major module must have independent tests.

---

## 21. PROJECT COMPLETION DEFINITION

এই project সফল বলা হবে যখন ব্যবহারকারী একটি অনুমোদিত website খুলে Chrome Extension চালু করবেন, Capture করবেন, নিজের WordPress site connect করবেন এবং Generate চাপবেন।

System source website-এর available visual structure ও behavior বিশ্লেষণ করবে। তারপর Elementor Native Containers এবং Widgets ব্যবহার করে editable reconstruction তৈরি করবে। এরপর source এবং clone-এর screenshot ও structural comparison করবে। যেখানে প্রয়োজন correction চালাবে।

সবশেষে একটি report দেবে: Total pages captured, Total sections reconstructed, Native widgets used, Custom CSS usage, Assets imported, Responsive compatibility, Visual comparison, Unsupported features, Failed operations, Manual actions required।

Final Product Goal: Any Authorized Website → Capture → Intelligence → Native Elementor → Editable Website → Visual QA → Auto Correction।

End of V2.0 Master Technical Specification.

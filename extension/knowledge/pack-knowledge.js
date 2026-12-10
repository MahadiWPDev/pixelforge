/*
 * PixelForge: distilled Knowledge Pack (runtime knowledge), LOADER.
 *
 * GENERATED FILE. Do not edit by hand. Regenerate with:
 *   node tools/distill-knowledge.js
 * Source: knowledge-pack/ (live Elementor + Elementor Pro runtime dump).
 *
 * This loader defines window.PF_PACK with the core data and a widget
 * index WITHOUT controls or behaviour text. The full widget records
 * live in the pack-widgets-N.js chunk files listed in
 * PF_PACK.knowledge_files; load them after this file, in order, or
 * PF_PACK.widgets will only contain index entries.
 *
 * Control entries are minimal on purpose: { i: id, t: tab, y: type,
 * s: carries CSS selectors, r: responsive, g: group parent id }.
 * Defaults, options, ranges and conditions from the pack are dropped
 * to keep these files small; mapping decisions only need id, tab, type,
 * selector and responsive flags.
 *
 * The HTML widget appears only as a flagged blacklist record with no
 * controls: it is never mapped and never recommended. Atomic (v4)
 * widgets are not present at all (classic whitelist only).
 */
(function (root) {
  'use strict';
  var PF_PACK = {
 "version": "0.0.02",
 "generated_from": {
  "pack_generated_at": "2026-12-10T07:48:39.469Z",
  "site": "https://www.globaltransport.info",
  "wordpress": "7.2",
  "elementor": "4.4.3",
  "elementor_pro": "4.4.2",
  "theme": "Hello Elementor Child"
 },
 "blacklist": [
  "html"
 ],
 "counts": {
  "total": 130,
  "free": 58,
  "pro": 71,
  "blacklisted": 1,
  "controls": 10664
 },
 "knowledge_files": [
  "pack-knowledge.js",
  "pack-widgets-1.js",
  "pack-widgets-2.js",
  "pack-widgets-3.js",
  "pack-widgets-4.js",
  "pack-widgets-5.js",
  "pack-widgets-6.js",
  "pack-widgets-7.js",
  "pack-widgets-8.js",
  "pack-widgets-9.js",
  "pack-widgets-10.js"
 ],
 "widgets": {
  "nested-tabs": {
   "name": "nested-tabs",
   "title": "Tabs",
   "pro": false,
   "categories": [
    "general"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "nested-accordion": {
   "name": "nested-accordion",
   "title": "Accordion",
   "pro": false,
   "categories": [
    "general"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "common-base": {
   "name": "common-base",
   "title": "common-base",
   "pro": false,
   "categories": [
    "general"
   ],
   "advanced_selector_target": "subset-239",
   "behaviour_coverage": "partial"
  },
  "common": {
   "name": "common",
   "title": "common",
   "pro": false,
   "categories": [
    "general"
   ],
   "advanced_selector_target": "widget-container",
   "behaviour_coverage": "partial"
  },
  "common-optimized": {
   "name": "common-optimized",
   "title": "common-optimized",
   "pro": false,
   "categories": [
    "general"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "partial"
  },
  "inner-section": {
   "name": "inner-section",
   "title": "Inner Section",
   "pro": false,
   "categories": [
    "basic"
   ],
   "advanced_selector_target": "widget-container",
   "behaviour_coverage": "full"
  },
  "heading": {
   "name": "heading",
   "title": "Heading",
   "pro": false,
   "categories": [
    "basic"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "image": {
   "name": "image",
   "title": "Image",
   "pro": false,
   "categories": [
    "basic"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "text-editor": {
   "name": "text-editor",
   "title": "Text Editor",
   "pro": false,
   "categories": [
    "basic"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "video": {
   "name": "video",
   "title": "Video",
   "pro": false,
   "categories": [
    "basic"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "button": {
   "name": "button",
   "title": "Button",
   "pro": false,
   "categories": [
    "basic"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "divider": {
   "name": "divider",
   "title": "Divider",
   "pro": false,
   "categories": [
    "basic"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "spacer": {
   "name": "spacer",
   "title": "Spacer",
   "pro": false,
   "categories": [
    "basic"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "image-box": {
   "name": "image-box",
   "title": "Image Box",
   "pro": false,
   "categories": [
    "general"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "google_maps": {
   "name": "google_maps",
   "title": "Google Maps",
   "pro": false,
   "categories": [
    "basic"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "icon": {
   "name": "icon",
   "title": "Icon",
   "pro": false,
   "categories": [
    "basic"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "icon-box": {
   "name": "icon-box",
   "title": "Icon Box",
   "pro": false,
   "categories": [
    "general"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "star-rating": {
   "name": "star-rating",
   "title": "Star Rating",
   "pro": false,
   "categories": [
    "general"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "image-carousel": {
   "name": "image-carousel",
   "title": "Image Carousel",
   "pro": false,
   "categories": [
    "general"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "image-gallery": {
   "name": "image-gallery",
   "title": "Basic Gallery",
   "pro": false,
   "categories": [
    "general"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "icon-list": {
   "name": "icon-list",
   "title": "Icon List",
   "pro": false,
   "categories": [
    "general"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "counter": {
   "name": "counter",
   "title": "Counter",
   "pro": false,
   "categories": [
    "general"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "progress": {
   "name": "progress",
   "title": "Progress Bar",
   "pro": false,
   "categories": [
    "general"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "testimonial": {
   "name": "testimonial",
   "title": "Testimonial",
   "pro": false,
   "categories": [
    "general"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "tabs": {
   "name": "tabs",
   "title": "Tabs",
   "pro": false,
   "categories": [
    "general"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "accordion": {
   "name": "accordion",
   "title": "Accordion",
   "pro": false,
   "categories": [
    "general"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "toggle": {
   "name": "toggle",
   "title": "Toggle",
   "pro": false,
   "categories": [
    "general"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "social-icons": {
   "name": "social-icons",
   "title": "Social Icons",
   "pro": false,
   "categories": [
    "general"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "alert": {
   "name": "alert",
   "title": "Alert",
   "pro": false,
   "categories": [
    "general"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "audio": {
   "name": "audio",
   "title": "SoundCloud",
   "pro": false,
   "categories": [
    "general"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "shortcode": {
   "name": "shortcode",
   "title": "Shortcode",
   "pro": false,
   "categories": [
    "general"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "html": {
   "name": "html",
   "title": "HTML",
   "pro": false,
   "categories": [],
   "advanced_selector_target": "none",
   "behaviour_coverage": "none",
   "blacklisted": true,
   "blacklisted_reason": "The HTML widget is never used or recommended: its content can only be edited by editing code. PixelForge always rebuilds with native widgets instead."
  },
  "menu-anchor": {
   "name": "menu-anchor",
   "title": "Menu Anchor",
   "pro": false,
   "categories": [
    "general"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "sidebar": {
   "name": "sidebar",
   "title": "Sidebar",
   "pro": false,
   "categories": [
    "general"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "read-more": {
   "name": "read-more",
   "title": "Read More",
   "pro": false,
   "categories": [
    "general"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "rating": {
   "name": "rating",
   "title": "Rating",
   "pro": false,
   "categories": [
    "general"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "wp-widget-pages": {
   "name": "wp-widget-pages",
   "title": "Pages",
   "pro": false,
   "categories": [
    "wordpress"
   ],
   "advanced_selector_target": "widget-container",
   "behaviour_coverage": "partial"
  },
  "wp-widget-calendar": {
   "name": "wp-widget-calendar",
   "title": "Calendar",
   "pro": false,
   "categories": [
    "wordpress"
   ],
   "advanced_selector_target": "widget-container",
   "behaviour_coverage": "partial"
  },
  "wp-widget-archives": {
   "name": "wp-widget-archives",
   "title": "Archives",
   "pro": false,
   "categories": [
    "wordpress"
   ],
   "advanced_selector_target": "widget-container",
   "behaviour_coverage": "partial"
  },
  "wp-widget-media_audio": {
   "name": "wp-widget-media_audio",
   "title": "Audio",
   "pro": false,
   "categories": [
    "wordpress"
   ],
   "advanced_selector_target": "widget-container",
   "behaviour_coverage": "partial"
  },
  "wp-widget-media_image": {
   "name": "wp-widget-media_image",
   "title": "Image",
   "pro": false,
   "categories": [
    "wordpress"
   ],
   "advanced_selector_target": "widget-container",
   "behaviour_coverage": "partial"
  },
  "wp-widget-media_gallery": {
   "name": "wp-widget-media_gallery",
   "title": "Gallery",
   "pro": false,
   "categories": [
    "wordpress"
   ],
   "advanced_selector_target": "widget-container",
   "behaviour_coverage": "partial"
  },
  "wp-widget-media_video": {
   "name": "wp-widget-media_video",
   "title": "Video",
   "pro": false,
   "categories": [
    "wordpress"
   ],
   "advanced_selector_target": "widget-container",
   "behaviour_coverage": "partial"
  },
  "wp-widget-meta": {
   "name": "wp-widget-meta",
   "title": "Meta",
   "pro": false,
   "categories": [
    "wordpress"
   ],
   "advanced_selector_target": "widget-container",
   "behaviour_coverage": "partial"
  },
  "wp-widget-search": {
   "name": "wp-widget-search",
   "title": "Search",
   "pro": false,
   "categories": [
    "wordpress"
   ],
   "advanced_selector_target": "widget-container",
   "behaviour_coverage": "partial"
  },
  "wp-widget-text": {
   "name": "wp-widget-text",
   "title": "Text",
   "pro": false,
   "categories": [
    "wordpress"
   ],
   "advanced_selector_target": "widget-container",
   "behaviour_coverage": "partial"
  },
  "wp-widget-categories": {
   "name": "wp-widget-categories",
   "title": "Categories",
   "pro": false,
   "categories": [
    "wordpress"
   ],
   "advanced_selector_target": "widget-container",
   "behaviour_coverage": "partial"
  },
  "wp-widget-recent-posts": {
   "name": "wp-widget-recent-posts",
   "title": "Recent Posts",
   "pro": false,
   "categories": [
    "wordpress"
   ],
   "advanced_selector_target": "widget-container",
   "behaviour_coverage": "partial"
  },
  "wp-widget-recent-comments": {
   "name": "wp-widget-recent-comments",
   "title": "Recent Comments",
   "pro": false,
   "categories": [
    "wordpress"
   ],
   "advanced_selector_target": "widget-container",
   "behaviour_coverage": "partial"
  },
  "wp-widget-rss": {
   "name": "wp-widget-rss",
   "title": "RSS",
   "pro": false,
   "categories": [
    "wordpress"
   ],
   "advanced_selector_target": "widget-container",
   "behaviour_coverage": "partial"
  },
  "wp-widget-tag_cloud": {
   "name": "wp-widget-tag_cloud",
   "title": "Tag Cloud",
   "pro": false,
   "categories": [
    "wordpress"
   ],
   "advanced_selector_target": "widget-container",
   "behaviour_coverage": "partial"
  },
  "wp-widget-nav_menu": {
   "name": "wp-widget-nav_menu",
   "title": "Navigation Menu",
   "pro": false,
   "categories": [
    "wordpress"
   ],
   "advanced_selector_target": "widget-container",
   "behaviour_coverage": "partial"
  },
  "wp-widget-custom_html": {
   "name": "wp-widget-custom_html",
   "title": "Custom HTML",
   "pro": false,
   "categories": [
    "wordpress"
   ],
   "advanced_selector_target": "widget-container",
   "behaviour_coverage": "partial"
  },
  "wp-widget-block": {
   "name": "wp-widget-block",
   "title": "Block",
   "pro": false,
   "categories": [
    "wordpress"
   ],
   "advanced_selector_target": "widget-container",
   "behaviour_coverage": "partial"
  },
  "wp-widget-forminator_widget": {
   "name": "wp-widget-forminator_widget",
   "title": "Forminator Widget",
   "pro": false,
   "categories": [
    "wordpress"
   ],
   "advanced_selector_target": "widget-container",
   "behaviour_coverage": "partial"
  },
  "text-path": {
   "name": "text-path",
   "title": "Text Path",
   "pro": false,
   "categories": [
    "general"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "link-in-bio": {
   "name": "link-in-bio",
   "title": "Minimalist",
   "pro": false,
   "categories": [
    "link-in-bio"
   ],
   "advanced_selector_target": "widget-container",
   "behaviour_coverage": "full"
  },
  "contact-buttons": {
   "name": "contact-buttons",
   "title": "Single Chat",
   "pro": false,
   "categories": [
    "general"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "floating-bars-var-1": {
   "name": "floating-bars-var-1",
   "title": "Floating Bar CTA",
   "pro": false,
   "categories": [
    "general"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "partial"
  },
  "global": {
   "name": "global",
   "title": "Global",
   "pro": true,
   "categories": [
    "pro-elements"
   ],
   "advanced_selector_target": "none",
   "behaviour_coverage": "full"
  },
  "theme-site-logo": {
   "name": "theme-site-logo",
   "title": "Site Logo",
   "pro": true,
   "categories": [
    "theme-elements"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "theme-site-title": {
   "name": "theme-site-title",
   "title": "Site Title",
   "pro": true,
   "categories": [
    "theme-elements"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "theme-page-title": {
   "name": "theme-page-title",
   "title": "Page Title",
   "pro": true,
   "categories": [
    "theme-elements"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "theme-post-title": {
   "name": "theme-post-title",
   "title": "Post Title",
   "pro": true,
   "categories": [
    "theme-elements-single"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "theme-post-excerpt": {
   "name": "theme-post-excerpt",
   "title": "Post Excerpt",
   "pro": true,
   "categories": [
    "theme-elements-single"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "theme-post-content": {
   "name": "theme-post-content",
   "title": "Post Content",
   "pro": true,
   "categories": [
    "theme-elements-single"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "theme-post-featured-image": {
   "name": "theme-post-featured-image",
   "title": "Featured Image",
   "pro": true,
   "categories": [
    "theme-elements-single"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "theme-archive-title": {
   "name": "theme-archive-title",
   "title": "Archive Title",
   "pro": true,
   "categories": [
    "theme-elements-archive"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "archive-posts": {
   "name": "archive-posts",
   "title": "Archive Posts",
   "pro": true,
   "categories": [
    "theme-elements-archive"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "loop-grid": {
   "name": "loop-grid",
   "title": "Loop Grid",
   "pro": true,
   "categories": [
    "pro-elements"
   ],
   "advanced_selector_target": "widget-container",
   "behaviour_coverage": "full"
  },
  "loop-carousel": {
   "name": "loop-carousel",
   "title": "Loop Carousel",
   "pro": true,
   "categories": [
    "pro-elements"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "off-canvas": {
   "name": "off-canvas",
   "title": "Off-Canvas",
   "pro": true,
   "categories": [
    "pro-elements"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "posts": {
   "name": "posts",
   "title": "Posts",
   "pro": true,
   "categories": [
    "pro-elements"
   ],
   "advanced_selector_target": "widget-container",
   "behaviour_coverage": "full"
  },
  "portfolio": {
   "name": "portfolio",
   "title": "Portfolio",
   "pro": true,
   "categories": [
    "pro-elements"
   ],
   "advanced_selector_target": "widget-container",
   "behaviour_coverage": "full"
  },
  "gallery": {
   "name": "gallery",
   "title": "Gallery",
   "pro": true,
   "categories": [
    "pro-elements"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "form": {
   "name": "form",
   "title": "Form",
   "pro": true,
   "categories": [
    "pro-elements"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "login": {
   "name": "login",
   "title": "Login",
   "pro": true,
   "categories": [
    "pro-elements"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "slides": {
   "name": "slides",
   "title": "Slides",
   "pro": true,
   "categories": [
    "pro-elements"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "nav-menu": {
   "name": "nav-menu",
   "title": "WordPress Menu",
   "pro": true,
   "categories": [
    "pro-elements",
    "theme-elements"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "animated-headline": {
   "name": "animated-headline",
   "title": "Animated Headline",
   "pro": true,
   "categories": [
    "pro-elements"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "hotspot": {
   "name": "hotspot",
   "title": "Hotspot",
   "pro": true,
   "categories": [
    "pro-elements"
   ],
   "advanced_selector_target": "widget-container",
   "behaviour_coverage": "full"
  },
  "price-list": {
   "name": "price-list",
   "title": "Price List",
   "pro": true,
   "categories": [
    "pro-elements"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "price-table": {
   "name": "price-table",
   "title": "Price Table",
   "pro": true,
   "categories": [
    "pro-elements"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "flip-box": {
   "name": "flip-box",
   "title": "Flip Box",
   "pro": true,
   "categories": [
    "pro-elements"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "call-to-action": {
   "name": "call-to-action",
   "title": "Call to Action",
   "pro": true,
   "categories": [
    "pro-elements"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "media-carousel": {
   "name": "media-carousel",
   "title": "Media Carousel",
   "pro": true,
   "categories": [
    "pro-elements"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "testimonial-carousel": {
   "name": "testimonial-carousel",
   "title": "Testimonial Carousel",
   "pro": true,
   "categories": [
    "pro-elements"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "reviews": {
   "name": "reviews",
   "title": "Reviews",
   "pro": true,
   "categories": [
    "pro-elements"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "table-of-contents": {
   "name": "table-of-contents",
   "title": "Table of Contents",
   "pro": true,
   "categories": [
    "pro-elements",
    "theme-elements-single"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "countdown": {
   "name": "countdown",
   "title": "Countdown",
   "pro": true,
   "categories": [
    "pro-elements"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "share-buttons": {
   "name": "share-buttons",
   "title": "Share Buttons",
   "pro": true,
   "categories": [
    "pro-elements"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "search-form": {
   "name": "search-form",
   "title": "Search Form",
   "pro": true,
   "categories": [
    "theme-elements"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "author-box": {
   "name": "author-box",
   "title": "Author Box",
   "pro": true,
   "categories": [
    "theme-elements-single",
    "theme-elements-archive"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "post-comments": {
   "name": "post-comments",
   "title": "Post Comments",
   "pro": true,
   "categories": [
    "theme-elements-single"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "post-navigation": {
   "name": "post-navigation",
   "title": "Post Navigation",
   "pro": true,
   "categories": [
    "theme-elements-single"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "post-info": {
   "name": "post-info",
   "title": "Post Info",
   "pro": true,
   "categories": [
    "theme-elements-single"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "sitemap": {
   "name": "sitemap",
   "title": "Sitemap",
   "pro": true,
   "categories": [
    "theme-elements"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "blockquote": {
   "name": "blockquote",
   "title": "Blockquote",
   "pro": true,
   "categories": [
    "pro-elements"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "facebook-button": {
   "name": "facebook-button",
   "title": "Facebook Button",
   "pro": true,
   "categories": [
    "pro-elements"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "facebook-comments": {
   "name": "facebook-comments",
   "title": "Facebook Comments",
   "pro": true,
   "categories": [
    "pro-elements"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "facebook-embed": {
   "name": "facebook-embed",
   "title": "Facebook Embed",
   "pro": true,
   "categories": [
    "pro-elements"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "facebook-page": {
   "name": "facebook-page",
   "title": "Facebook Page",
   "pro": true,
   "categories": [
    "pro-elements"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "template": {
   "name": "template",
   "title": "Template",
   "pro": true,
   "categories": [
    "pro-elements"
   ],
   "advanced_selector_target": "widget-container",
   "behaviour_coverage": "full"
  },
  "lottie": {
   "name": "lottie",
   "title": "Lottie",
   "pro": true,
   "categories": [
    "pro-elements"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "code-highlight": {
   "name": "code-highlight",
   "title": "Code Highlight",
   "pro": true,
   "categories": [
    "pro-elements"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "video-playlist": {
   "name": "video-playlist",
   "title": "Video Playlist",
   "pro": true,
   "categories": [
    "pro-elements"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "paypal-button": {
   "name": "paypal-button",
   "title": "PayPal Button",
   "pro": true,
   "categories": [
    "pro-elements"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "stripe-button": {
   "name": "stripe-button",
   "title": "Stripe Button",
   "pro": true,
   "categories": [
    "pro-elements"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "progress-tracker": {
   "name": "progress-tracker",
   "title": "Progress Tracker",
   "pro": true,
   "categories": [
    "pro-elements",
    "theme-elements-single"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "mega-menu": {
   "name": "mega-menu",
   "title": "Menu",
   "pro": true,
   "categories": [
    "pro-elements",
    "theme-elements"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "nested-carousel": {
   "name": "nested-carousel",
   "title": "Carousel",
   "pro": true,
   "categories": [
    "pro-elements"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "taxonomy-filter": {
   "name": "taxonomy-filter",
   "title": "Taxonomy Filter",
   "pro": true,
   "categories": [
    "pro-elements"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "link-in-bio-var-2": {
   "name": "link-in-bio-var-2",
   "title": "Classic",
   "pro": true,
   "categories": [
    "link-in-bio"
   ],
   "advanced_selector_target": "widget-container",
   "behaviour_coverage": "full"
  },
  "link-in-bio-var-3": {
   "name": "link-in-bio-var-3",
   "title": "Showcase",
   "pro": true,
   "categories": [
    "link-in-bio"
   ],
   "advanced_selector_target": "widget-container",
   "behaviour_coverage": "full"
  },
  "link-in-bio-var-4": {
   "name": "link-in-bio-var-4",
   "title": "Links",
   "pro": true,
   "categories": [
    "link-in-bio"
   ],
   "advanced_selector_target": "widget-container",
   "behaviour_coverage": "full"
  },
  "link-in-bio-var-5": {
   "name": "link-in-bio-var-5",
   "title": "Services",
   "pro": true,
   "categories": [
    "link-in-bio"
   ],
   "advanced_selector_target": "widget-container",
   "behaviour_coverage": "full"
  },
  "link-in-bio-var-6": {
   "name": "link-in-bio-var-6",
   "title": "Portfolio Bio",
   "pro": true,
   "categories": [
    "link-in-bio"
   ],
   "advanced_selector_target": "widget-container",
   "behaviour_coverage": "full"
  },
  "link-in-bio-var-7": {
   "name": "link-in-bio-var-7",
   "title": "Business Card",
   "pro": true,
   "categories": [
    "link-in-bio"
   ],
   "advanced_selector_target": "widget-container",
   "behaviour_coverage": "full"
  },
  "contact-buttons-var-1": {
   "name": "contact-buttons-var-1",
   "title": "Multi Chat",
   "pro": true,
   "categories": [
    "general"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "contact-buttons-var-3": {
   "name": "contact-buttons-var-3",
   "title": "Info Button Box",
   "pro": true,
   "categories": [
    "general"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "contact-buttons-var-4": {
   "name": "contact-buttons-var-4",
   "title": "Vertical Links",
   "pro": true,
   "categories": [
    "general"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "contact-buttons-var-5": {
   "name": "contact-buttons-var-5",
   "title": "Classic",
   "pro": true,
   "categories": [
    "general"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "contact-buttons-var-6": {
   "name": "contact-buttons-var-6",
   "title": "Quick Access Bar",
   "pro": true,
   "categories": [
    "general"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "contact-buttons-var-7": {
   "name": "contact-buttons-var-7",
   "title": "Mobile Bar",
   "pro": true,
   "categories": [
    "general"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "contact-buttons-var-8": {
   "name": "contact-buttons-var-8",
   "title": "Resource Box",
   "pro": true,
   "categories": [
    "general"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "contact-buttons-var-9": {
   "name": "contact-buttons-var-9",
   "title": "Animated Classic",
   "pro": true,
   "categories": [
    "general"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "contact-buttons-var-10": {
   "name": "contact-buttons-var-10",
   "title": "Interactive",
   "pro": true,
   "categories": [
    "general"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "floating-bars-var-2": {
   "name": "floating-bars-var-2",
   "title": "Ticker",
   "pro": true,
   "categories": [
    "general"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "floating-bars-var-3": {
   "name": "floating-bars-var-3",
   "title": "Coupon",
   "pro": true,
   "categories": [
    "general"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  },
  "search": {
   "name": "search",
   "title": "Search",
   "pro": true,
   "categories": [
    "pro-elements"
   ],
   "advanced_selector_target": "wrapper",
   "behaviour_coverage": "full"
  }
 },
 "container": {
  "note": "Flexbox Container (and legacy section/column) control stack from container.json, reduced to id, tab, type, selector and responsive flags. Control entry keys: i = id, t = tab, y = type, s = carries CSS selectors, r = responsive, g = group parent control id.",
  "control_count": 454,
  "controls": [
   {
    "i": "section_layout_container",
    "t": "layout",
    "y": "section"
   },
   {
    "i": "container_type",
    "t": "layout",
    "y": "select",
    "s": 1
   },
   {
    "i": "content_width",
    "t": "layout",
    "y": "select"
   },
   {
    "i": "width",
    "t": "layout",
    "y": "slider",
    "s": 1
   },
   {
    "i": "boxed_width",
    "t": "layout",
    "y": "slider",
    "s": 1
   },
   {
    "i": "min_height",
    "t": "layout",
    "y": "slider",
    "s": 1
   },
   {
    "i": "flex_items",
    "t": "layout",
    "y": "heading"
   },
   {
    "i": "flex_direction",
    "t": "layout",
    "y": "choose",
    "s": 1
   },
   {
    "i": "flex__is_row",
    "t": "layout",
    "y": "hidden"
   },
   {
    "i": "flex__is_column",
    "t": "layout",
    "y": "hidden"
   },
   {
    "i": "flex_justify_content",
    "t": "layout",
    "y": "choose",
    "s": 1
   },
   {
    "i": "flex_align_items",
    "t": "layout",
    "y": "choose",
    "s": 1
   },
   {
    "i": "flex_gap",
    "t": "layout",
    "y": "gaps",
    "s": 1
   },
   {
    "i": "flex_wrap",
    "t": "layout",
    "y": "choose",
    "s": 1
   },
   {
    "i": "flex_align_content",
    "t": "layout",
    "y": "choose",
    "s": 1
   },
   {
    "i": "grid_items_grid",
    "t": "layout",
    "y": "heading"
   },
   {
    "i": "grid_outline",
    "t": "layout",
    "y": "switcher"
   },
   {
    "i": "grid_columns_grid",
    "t": "layout",
    "y": "slider",
    "s": 1
   },
   {
    "i": "grid_rows_grid",
    "t": "layout",
    "y": "slider",
    "s": 1
   },
   {
    "i": "grid_gaps",
    "t": "layout",
    "y": "gaps",
    "s": 1
   },
   {
    "i": "grid_auto_flow",
    "t": "layout",
    "y": "select",
    "s": 1
   },
   {
    "i": "grid_justify_items",
    "t": "layout",
    "y": "choose",
    "s": 1
   },
   {
    "i": "grid_align_items",
    "t": "layout",
    "y": "choose",
    "s": 1
   },
   {
    "i": "grid_justify_content",
    "t": "layout",
    "y": "choose",
    "s": 1
   },
   {
    "i": "grid_align_content",
    "t": "layout",
    "y": "choose",
    "s": 1
   },
   {
    "i": "grid__is_row",
    "t": "layout",
    "y": "hidden"
   },
   {
    "i": "grid__is_column",
    "t": "layout",
    "y": "hidden"
   },
   {
    "i": "section_layout_additional_options",
    "t": "layout",
    "y": "section"
   },
   {
    "i": "overflow",
    "t": "layout",
    "y": "select",
    "s": 1
   },
   {
    "i": "html_tag",
    "t": "layout",
    "y": "select"
   },
   {
    "i": "link_note",
    "t": "layout",
    "y": "alert"
   },
   {
    "i": "link",
    "t": "layout",
    "y": "url"
   },
   {
    "i": "section_background",
    "t": "style",
    "y": "section"
   },
   {
    "i": "tabs_background",
    "t": "style",
    "y": "tabs"
   },
   {
    "i": "tab_background_normal",
    "t": "style",
    "y": "tab"
   },
   {
    "i": "background_background",
    "t": "style",
    "y": "choose"
   },
   {
    "i": "background_gradient_notice",
    "t": "style",
    "y": "alert"
   },
   {
    "i": "background_color",
    "t": "style",
    "y": "color",
    "s": 1
   },
   {
    "i": "background_color_stop",
    "t": "style",
    "y": "slider"
   },
   {
    "i": "background_color_b",
    "t": "style",
    "y": "color"
   },
   {
    "i": "background_color_b_stop",
    "t": "style",
    "y": "slider"
   },
   {
    "i": "background_gradient_type",
    "t": "style",
    "y": "select"
   },
   {
    "i": "background_gradient_angle",
    "t": "style",
    "y": "slider",
    "s": 1
   },
   {
    "i": "background_gradient_position",
    "t": "style",
    "y": "select",
    "s": 1
   },
   {
    "i": "background_image",
    "t": "style",
    "y": "media",
    "s": 1
   },
   {
    "i": "background_position",
    "t": "style",
    "y": "select",
    "s": 1
   },
   {
    "i": "background_xpos",
    "t": "style",
    "y": "slider",
    "s": 1
   },
   {
    "i": "background_ypos",
    "t": "style",
    "y": "slider",
    "s": 1
   },
   {
    "i": "background_attachment",
    "t": "style",
    "y": "select",
    "s": 1
   },
   {
    "i": "background_attachment_alert",
    "t": "style",
    "y": "raw_html"
   },
   {
    "i": "background_repeat",
    "t": "style",
    "y": "select",
    "s": 1
   },
   {
    "i": "background_size",
    "t": "style",
    "y": "select",
    "s": 1
   },
   {
    "i": "background_bg_width",
    "t": "style",
    "y": "slider",
    "s": 1
   },
   {
    "i": "background_video_link",
    "t": "style",
    "y": "text"
   },
   {
    "i": "background_video_start",
    "t": "style",
    "y": "number"
   },
   {
    "i": "background_video_end",
    "t": "style",
    "y": "number"
   },
   {
    "i": "background_play_once",
    "t": "style",
    "y": "switcher"
   },
   {
    "i": "background_play_on_mobile",
    "t": "style",
    "y": "switcher"
   },
   {
    "i": "background_privacy_mode",
    "t": "style",
    "y": "switcher"
   },
   {
    "i": "background_video_fallback",
    "t": "style",
    "y": "media",
    "s": 1
   },
   {
    "i": "background_slideshow_gallery",
    "t": "style",
    "y": "gallery"
   },
   {
    "i": "background_slideshow_loop",
    "t": "style",
    "y": "switcher"
   },
   {
    "i": "background_slideshow_slide_duration",
    "t": "style",
    "y": "number"
   },
   {
    "i": "background_slideshow_slide_transition",
    "t": "style",
    "y": "select"
   },
   {
    "i": "background_slideshow_transition_duration",
    "t": "style",
    "y": "number"
   },
   {
    "i": "background_slideshow_background_size",
    "t": "style",
    "y": "select",
    "s": 1
   },
   {
    "i": "background_slideshow_background_position",
    "t": "style",
    "y": "select",
    "s": 1
   },
   {
    "i": "background_slideshow_lazyload",
    "t": "style",
    "y": "switcher"
   },
   {
    "i": "background_slideshow_ken_burns",
    "t": "style",
    "y": "switcher"
   },
   {
    "i": "background_slideshow_ken_burns_zoom_direction",
    "t": "style",
    "y": "select"
   },
   {
    "i": "handle_slideshow_asset_loading",
    "t": "style",
    "y": "hidden"
   },
   {
    "i": "tab_background_hover",
    "t": "style",
    "y": "tab"
   },
   {
    "i": "background_hover_background",
    "t": "style",
    "y": "choose"
   },
   {
    "i": "background_hover_gradient_notice",
    "t": "style",
    "y": "alert"
   },
   {
    "i": "background_hover_color",
    "t": "style",
    "y": "color",
    "s": 1
   },
   {
    "i": "background_hover_color_stop",
    "t": "style",
    "y": "slider"
   },
   {
    "i": "background_hover_color_b",
    "t": "style",
    "y": "color"
   },
   {
    "i": "background_hover_color_b_stop",
    "t": "style",
    "y": "slider"
   },
   {
    "i": "background_hover_gradient_type",
    "t": "style",
    "y": "select"
   },
   {
    "i": "background_hover_gradient_angle",
    "t": "style",
    "y": "slider",
    "s": 1
   },
   {
    "i": "background_hover_gradient_position",
    "t": "style",
    "y": "select",
    "s": 1
   },
   {
    "i": "background_hover_image",
    "t": "style",
    "y": "media",
    "s": 1
   },
   {
    "i": "background_hover_position",
    "t": "style",
    "y": "select",
    "s": 1
   },
   {
    "i": "background_hover_xpos",
    "t": "style",
    "y": "slider",
    "s": 1
   },
   {
    "i": "background_hover_ypos",
    "t": "style",
    "y": "slider",
    "s": 1
   },
   {
    "i": "background_hover_attachment",
    "t": "style",
    "y": "select",
    "s": 1
   },
   {
    "i": "background_hover_attachment_alert",
    "t": "style",
    "y": "raw_html"
   },
   {
    "i": "background_hover_repeat",
    "t": "style",
    "y": "select",
    "s": 1
   },
   {
    "i": "background_hover_size",
    "t": "style",
    "y": "select",
    "s": 1
   },
   {
    "i": "background_hover_bg_width",
    "t": "style",
    "y": "slider",
    "s": 1
   },
   {
    "i": "background_hover_video_link",
    "t": "style",
    "y": "text"
   },
   {
    "i": "background_hover_video_start",
    "t": "style",
    "y": "number"
   },
   {
    "i": "background_hover_video_end",
    "t": "style",
    "y": "number"
   },
   {
    "i": "background_hover_play_once",
    "t": "style",
    "y": "switcher"
   },
   {
    "i": "background_hover_play_on_mobile",
    "t": "style",
    "y": "switcher"
   },
   {
    "i": "background_hover_privacy_mode",
    "t": "style",
    "y": "switcher"
   },
   {
    "i": "background_hover_video_fallback",
    "t": "style",
    "y": "media",
    "s": 1
   },
   {
    "i": "background_hover_slideshow_gallery",
    "t": "style",
    "y": "gallery"
   },
   {
    "i": "background_hover_slideshow_loop",
    "t": "style",
    "y": "switcher"
   },
   {
    "i": "background_hover_slideshow_slide_duration",
    "t": "style",
    "y": "number"
   },
   {
    "i": "background_hover_slideshow_slide_transition",
    "t": "style",
    "y": "select"
   },
   {
    "i": "background_hover_slideshow_transition_duration",
    "t": "style",
    "y": "number"
   },
   {
    "i": "background_hover_slideshow_background_size",
    "t": "style",
    "y": "select",
    "s": 1
   },
   {
    "i": "background_hover_slideshow_background_position",
    "t": "style",
    "y": "select",
    "s": 1
   },
   {
    "i": "background_hover_slideshow_lazyload",
    "t": "style",
    "y": "switcher"
   },
   {
    "i": "background_hover_slideshow_ken_burns",
    "t": "style",
    "y": "switcher"
   },
   {
    "i": "background_hover_slideshow_ken_burns_zoom_direction",
    "t": "style",
    "y": "select"
   },
   {
    "i": "background_hover_transition",
    "t": "style",
    "y": "slider",
    "s": 1
   },
   {
    "i": "background_motion_fx_motion_fx_scrolling",
    "t": "style",
    "y": "switcher"
   },
   {
    "i": "background_motion_fx_translateY_effect",
    "t": "style",
    "y": "popover_toggle"
   },
   {
    "i": "background_motion_fx_translateY_direction",
    "t": "style",
    "y": "select"
   },
   {
    "i": "background_motion_fx_translateY_speed",
    "t": "style",
    "y": "slider"
   },
   {
    "i": "background_motion_fx_translateY_affectedRange",
    "t": "style",
    "y": "slider"
   },
   {
    "i": "background_motion_fx_translateX_effect",
    "t": "style",
    "y": "popover_toggle"
   },
   {
    "i": "background_motion_fx_translateX_direction",
    "t": "style",
    "y": "select"
   },
   {
    "i": "background_motion_fx_translateX_speed",
    "t": "style",
    "y": "slider"
   },
   {
    "i": "background_motion_fx_translateX_affectedRange",
    "t": "style",
    "y": "slider"
   },
   {
    "i": "background_motion_fx_opacity_effect",
    "t": "style",
    "y": "popover_toggle"
   },
   {
    "i": "background_motion_fx_opacity_direction",
    "t": "style",
    "y": "select"
   },
   {
    "i": "background_motion_fx_opacity_level",
    "t": "style",
    "y": "slider"
   },
   {
    "i": "background_motion_fx_opacity_range",
    "t": "style",
    "y": "slider"
   },
   {
    "i": "background_motion_fx_blur_effect",
    "t": "style",
    "y": "popover_toggle"
   },
   {
    "i": "background_motion_fx_blur_direction",
    "t": "style",
    "y": "select"
   },
   {
    "i": "background_motion_fx_blur_level",
    "t": "style",
    "y": "slider"
   },
   {
    "i": "background_motion_fx_blur_range",
    "t": "style",
    "y": "slider"
   },
   {
    "i": "background_motion_fx_rotateZ_direction",
    "t": "style",
    "y": "select"
   },
   {
    "i": "background_motion_fx_rotateZ_speed",
    "t": "style",
    "y": "slider"
   },
   {
    "i": "background_motion_fx_rotateZ_affectedRange",
    "t": "style",
    "y": "slider"
   },
   {
    "i": "background_motion_fx_scale_effect",
    "t": "style",
    "y": "popover_toggle"
   },
   {
    "i": "background_motion_fx_scale_direction",
    "t": "style",
    "y": "select"
   },
   {
    "i": "background_motion_fx_scale_speed",
    "t": "style",
    "y": "slider"
   },
   {
    "i": "background_motion_fx_scale_range",
    "t": "style",
    "y": "slider"
   },
   {
    "i": "background_motion_fx_devices",
    "t": "style",
    "y": "select2"
   },
   {
    "i": "background_motion_fx_range",
    "t": "style",
    "y": "select"
   },
   {
    "i": "background_motion_fx_motion_fx_mouse",
    "t": "style",
    "y": "switcher"
   },
   {
    "i": "background_motion_fx_mouseTrack_effect",
    "t": "style",
    "y": "popover_toggle"
   },
   {
    "i": "background_motion_fx_mouseTrack_direction",
    "t": "style",
    "y": "select"
   },
   {
    "i": "background_motion_fx_mouseTrack_speed",
    "t": "style",
    "y": "slider"
   },
   {
    "i": "background_motion_fx_tilt_direction",
    "t": "style",
    "y": "select"
   },
   {
    "i": "background_motion_fx_tilt_speed",
    "t": "style",
    "y": "slider"
   },
   {
    "i": "background_handle_motion_fx_asset_loading",
    "t": "style",
    "y": "hidden"
   },
   {
    "i": "section_background_overlay",
    "t": "style",
    "y": "section"
   },
   {
    "i": "tabs_background_overlay",
    "t": "style",
    "y": "tabs"
   },
   {
    "i": "tab_background_overlay",
    "t": "style",
    "y": "tab"
   },
   {
    "i": "background_overlay_background",
    "t": "style",
    "y": "choose",
    "s": 1
   },
   {
    "i": "background_overlay_gradient_notice",
    "t": "style",
    "y": "alert"
   },
   {
    "i": "background_overlay_color",
    "t": "style",
    "y": "color",
    "s": 1
   },
   {
    "i": "background_overlay_color_stop",
    "t": "style",
    "y": "slider"
   },
   {
    "i": "background_overlay_color_b",
    "t": "style",
    "y": "color"
   },
   {
    "i": "background_overlay_color_b_stop",
    "t": "style",
    "y": "slider"
   },
   {
    "i": "background_overlay_gradient_type",
    "t": "style",
    "y": "select"
   },
   {
    "i": "background_overlay_gradient_angle",
    "t": "style",
    "y": "slider",
    "s": 1
   },
   {
    "i": "background_overlay_gradient_position",
    "t": "style",
    "y": "select",
    "s": 1
   },
   {
    "i": "background_overlay_image",
    "t": "style",
    "y": "media",
    "s": 1
   },
   {
    "i": "background_overlay_position",
    "t": "style",
    "y": "select",
    "s": 1
   },
   {
    "i": "background_overlay_xpos",
    "t": "style",
    "y": "slider",
    "s": 1
   },
   {
    "i": "background_overlay_ypos",
    "t": "style",
    "y": "slider",
    "s": 1
   },
   {
    "i": "background_overlay_attachment",
    "t": "style",
    "y": "select",
    "s": 1
   },
   {
    "i": "background_overlay_attachment_alert",
    "t": "style",
    "y": "raw_html"
   },
   {
    "i": "background_overlay_repeat",
    "t": "style",
    "y": "select",
    "s": 1
   },
   {
    "i": "background_overlay_size",
    "t": "style",
    "y": "select",
    "s": 1
   },
   {
    "i": "background_overlay_bg_width",
    "t": "style",
    "y": "slider",
    "s": 1
   },
   {
    "i": "background_overlay_video_link",
    "t": "style",
    "y": "text"
   },
   {
    "i": "background_overlay_video_start",
    "t": "style",
    "y": "number"
   },
   {
    "i": "background_overlay_video_end",
    "t": "style",
    "y": "number"
   },
   {
    "i": "background_overlay_play_once",
    "t": "style",
    "y": "switcher"
   },
   {
    "i": "background_overlay_play_on_mobile",
    "t": "style",
    "y": "switcher"
   },
   {
    "i": "background_overlay_privacy_mode",
    "t": "style",
    "y": "switcher"
   },
   {
    "i": "background_overlay_video_fallback",
    "t": "style",
    "y": "media",
    "s": 1
   },
   {
    "i": "background_overlay_slideshow_gallery",
    "t": "style",
    "y": "gallery"
   },
   {
    "i": "background_overlay_slideshow_loop",
    "t": "style",
    "y": "switcher"
   },
   {
    "i": "background_overlay_slideshow_slide_duration",
    "t": "style",
    "y": "number"
   },
   {
    "i": "background_overlay_slideshow_slide_transition",
    "t": "style",
    "y": "select"
   },
   {
    "i": "background_overlay_slideshow_transition_duration",
    "t": "style",
    "y": "number"
   },
   {
    "i": "background_overlay_slideshow_background_size",
    "t": "style",
    "y": "select",
    "s": 1
   },
   {
    "i": "background_overlay_slideshow_background_position",
    "t": "style",
    "y": "select",
    "s": 1
   },
   {
    "i": "background_overlay_slideshow_lazyload",
    "t": "style",
    "y": "switcher"
   },
   {
    "i": "background_overlay_slideshow_ken_burns",
    "t": "style",
    "y": "switcher"
   },
   {
    "i": "background_overlay_slideshow_ken_burns_zoom_direction",
    "t": "style",
    "y": "select"
   },
   {
    "i": "background_overlay_opacity",
    "t": "style",
    "y": "slider",
    "s": 1
   },
   {
    "i": "css_filters_css_filter",
    "t": "style",
    "y": "popover_toggle"
   },
   {
    "i": "css_filters_blur",
    "t": "style",
    "y": "slider",
    "s": 1,
    "g": "css_filters_css_filter"
   },
   {
    "i": "css_filters_brightness",
    "t": "style",
    "y": "slider",
    "g": "css_filters_css_filter"
   },
   {
    "i": "css_filters_contrast",
    "t": "style",
    "y": "slider",
    "g": "css_filters_css_filter"
   },
   {
    "i": "css_filters_saturate",
    "t": "style",
    "y": "slider",
    "g": "css_filters_css_filter"
   },
   {
    "i": "css_filters_hue",
    "t": "style",
    "y": "slider",
    "g": "css_filters_css_filter"
   },
   {
    "i": "overlay_blend_mode",
    "t": "style",
    "y": "select",
    "s": 1
   },
   {
    "i": "tab_background_overlay_hover",
    "t": "style",
    "y": "tab"
   },
   {
    "i": "background_overlay_hover_background",
    "t": "style",
    "y": "choose",
    "s": 1
   },
   {
    "i": "background_overlay_hover_gradient_notice",
    "t": "style",
    "y": "alert"
   },
   {
    "i": "background_overlay_hover_color",
    "t": "style",
    "y": "color",
    "s": 1
   },
   {
    "i": "background_overlay_hover_color_stop",
    "t": "style",
    "y": "slider"
   },
   {
    "i": "background_overlay_hover_color_b",
    "t": "style",
    "y": "color"
   },
   {
    "i": "background_overlay_hover_color_b_stop",
    "t": "style",
    "y": "slider"
   },
   {
    "i": "background_overlay_hover_gradient_type",
    "t": "style",
    "y": "select"
   },
   {
    "i": "background_overlay_hover_gradient_angle",
    "t": "style",
    "y": "slider",
    "s": 1
   },
   {
    "i": "background_overlay_hover_gradient_position",
    "t": "style",
    "y": "select",
    "s": 1
   },
   {
    "i": "background_overlay_hover_image",
    "t": "style",
    "y": "media",
    "s": 1
   },
   {
    "i": "background_overlay_hover_position",
    "t": "style",
    "y": "select",
    "s": 1
   },
   {
    "i": "background_overlay_hover_xpos",
    "t": "style",
    "y": "slider",
    "s": 1
   },
   {
    "i": "background_overlay_hover_ypos",
    "t": "style",
    "y": "slider",
    "s": 1
   },
   {
    "i": "background_overlay_hover_attachment",
    "t": "style",
    "y": "select",
    "s": 1
   },
   {
    "i": "background_overlay_hover_attachment_alert",
    "t": "style",
    "y": "raw_html"
   },
   {
    "i": "background_overlay_hover_repeat",
    "t": "style",
    "y": "select",
    "s": 1
   },
   {
    "i": "background_overlay_hover_size",
    "t": "style",
    "y": "select",
    "s": 1
   },
   {
    "i": "background_overlay_hover_bg_width",
    "t": "style",
    "y": "slider",
    "s": 1
   },
   {
    "i": "background_overlay_hover_video_link",
    "t": "style",
    "y": "text"
   },
   {
    "i": "background_overlay_hover_video_start",
    "t": "style",
    "y": "number"
   },
   {
    "i": "background_overlay_hover_video_end",
    "t": "style",
    "y": "number"
   },
   {
    "i": "background_overlay_hover_play_once",
    "t": "style",
    "y": "switcher"
   },
   {
    "i": "background_overlay_hover_play_on_mobile",
    "t": "style",
    "y": "switcher"
   },
   {
    "i": "background_overlay_hover_privacy_mode",
    "t": "style",
    "y": "switcher"
   },
   {
    "i": "background_overlay_hover_video_fallback",
    "t": "style",
    "y": "media",
    "s": 1
   },
   {
    "i": "background_overlay_hover_slideshow_gallery",
    "t": "style",
    "y": "gallery"
   },
   {
    "i": "background_overlay_hover_slideshow_loop",
    "t": "style",
    "y": "switcher"
   },
   {
    "i": "background_overlay_hover_slideshow_slide_duration",
    "t": "style",
    "y": "number"
   },
   {
    "i": "background_overlay_hover_slideshow_slide_transition",
    "t": "style",
    "y": "select"
   },
   {
    "i": "background_overlay_hover_slideshow_transition_duration",
    "t": "style",
    "y": "number"
   },
   {
    "i": "background_overlay_hover_slideshow_background_size",
    "t": "style",
    "y": "select",
    "s": 1
   },
   {
    "i": "background_overlay_hover_slideshow_background_position",
    "t": "style",
    "y": "select",
    "s": 1
   },
   {
    "i": "background_overlay_hover_slideshow_lazyload",
    "t": "style",
    "y": "switcher"
   },
   {
    "i": "background_overlay_hover_slideshow_ken_burns",
    "t": "style",
    "y": "switcher"
   },
   {
    "i": "background_overlay_hover_slideshow_ken_burns_zoom_direction",
    "t": "style",
    "y": "select"
   },
   {
    "i": "background_overlay_hover_opacity",
    "t": "style",
    "y": "slider",
    "s": 1
   },
   {
    "i": "background_overlay_hover_transition",
    "t": "style",
    "y": "slider",
    "s": 1
   },
   {
    "i": "css_filters_hover_css_filter",
    "t": "style",
    "y": "popover_toggle",
    "g": "css_filters_css_filter"
   },
   {
    "i": "css_filters_hover_blur",
    "t": "style",
    "y": "slider",
    "s": 1,
    "g": "css_filters_css_filter"
   },
   {
    "i": "css_filters_hover_brightness",
    "t": "style",
    "y": "slider",
    "g": "css_filters_css_filter"
   },
   {
    "i": "css_filters_hover_contrast",
    "t": "style",
    "y": "slider",
    "g": "css_filters_css_filter"
   },
   {
    "i": "css_filters_hover_saturate",
    "t": "style",
    "y": "slider",
    "g": "css_filters_css_filter"
   },
   {
    "i": "css_filters_hover_hue",
    "t": "style",
    "y": "slider",
    "g": "css_filters_css_filter"
   },
   {
    "i": "section_border",
    "t": "style",
    "y": "section"
   },
   {
    "i": "tabs_border",
    "t": "style",
    "y": "tabs"
   },
   {
    "i": "tab_border",
    "t": "style",
    "y": "tab"
   },
   {
    "i": "border_border",
    "t": "style",
    "y": "select",
    "s": 1
   },
   {
    "i": "border_width",
    "t": "style",
    "y": "dimensions",
    "s": 1
   },
   {
    "i": "border_color",
    "t": "style",
    "y": "color",
    "s": 1
   },
   {
    "i": "border_radius",
    "t": "style",
    "y": "dimensions",
    "s": 1
   },
   {
    "i": "box_shadow_box_shadow_type",
    "t": "style",
    "y": "popover_toggle"
   },
   {
    "i": "box_shadow_box_shadow",
    "t": "style",
    "y": "box_shadow",
    "s": 1
   },
   {
    "i": "box_shadow_box_shadow_position",
    "t": "style",
    "y": "select"
   },
   {
    "i": "tab_border_hover",
    "t": "style",
    "y": "tab"
   },
   {
    "i": "border_hover_border",
    "t": "style",
    "y": "select",
    "s": 1
   },
   {
    "i": "border_hover_width",
    "t": "style",
    "y": "dimensions",
    "s": 1
   },
   {
    "i": "border_hover_color",
    "t": "style",
    "y": "color",
    "s": 1
   },
   {
    "i": "border_radius_hover",
    "t": "style",
    "y": "dimensions",
    "s": 1
   },
   {
    "i": "box_shadow_hover_box_shadow_type",
    "t": "style",
    "y": "popover_toggle"
   },
   {
    "i": "box_shadow_hover_box_shadow",
    "t": "style",
    "y": "box_shadow",
    "s": 1
   },
   {
    "i": "box_shadow_hover_box_shadow_position",
    "t": "style",
    "y": "select"
   },
   {
    "i": "border_hover_transition",
    "t": "style",
    "y": "slider",
    "s": 1
   },
   {
    "i": "section_shape_divider",
    "t": "style",
    "y": "section"
   },
   {
    "i": "tabs_shape_dividers",
    "t": "style",
    "y": "tabs"
   },
   {
    "i": "tab_shape_divider_top",
    "t": "style",
    "y": "tab"
   },
   {
    "i": "shape_divider_top",
    "t": "style",
    "y": "visual_choice"
   },
   {
    "i": "shape_divider_top_color",
    "t": "style",
    "y": "color",
    "s": 1
   },
   {
    "i": "shape_divider_top_width",
    "t": "style",
    "y": "slider",
    "s": 1
   },
   {
    "i": "shape_divider_top_height",
    "t": "style",
    "y": "slider",
    "s": 1
   },
   {
    "i": "shape_divider_top_flip",
    "t": "style",
    "y": "switcher",
    "s": 1
   },
   {
    "i": "shape_divider_top_negative",
    "t": "style",
    "y": "switcher"
   },
   {
    "i": "shape_divider_top_above_content",
    "t": "style",
    "y": "switcher",
    "s": 1
   },
   {
    "i": "tab_shape_divider_bottom",
    "t": "style",
    "y": "tab"
   },
   {
    "i": "shape_divider_bottom",
    "t": "style",
    "y": "visual_choice"
   },
   {
    "i": "shape_divider_bottom_color",
    "t": "style",
    "y": "color",
    "s": 1
   },
   {
    "i": "shape_divider_bottom_width",
    "t": "style",
    "y": "slider",
    "s": 1
   },
   {
    "i": "shape_divider_bottom_height",
    "t": "style",
    "y": "slider",
    "s": 1
   },
   {
    "i": "shape_divider_bottom_flip",
    "t": "style",
    "y": "switcher",
    "s": 1
   },
   {
    "i": "shape_divider_bottom_negative",
    "t": "style",
    "y": "switcher"
   },
   {
    "i": "shape_divider_bottom_above_content",
    "t": "style",
    "y": "switcher",
    "s": 1
   },
   {
    "i": "section_layout",
    "t": "advanced",
    "y": "section"
   },
   {
    "i": "margin",
    "t": "advanced",
    "y": "dimensions",
    "s": 1
   },
   {
    "i": "padding",
    "t": "advanced",
    "y": "dimensions",
    "s": 1
   },
   {
    "i": "heading_grid_item",
    "t": "advanced",
    "y": "heading"
   },
   {
    "i": "grid_column",
    "t": "advanced",
    "y": "select",
    "s": 1
   },
   {
    "i": "grid_column_custom",
    "t": "advanced",
    "y": "text",
    "s": 1
   },
   {
    "i": "grid_row",
    "t": "advanced",
    "y": "select",
    "s": 1
   },
   {
    "i": "grid_row_custom",
    "t": "advanced",
    "y": "text",
    "s": 1
   },
   {
    "i": "_flex_align_self",
    "t": "advanced",
    "y": "choose",
    "s": 1
   },
   {
    "i": "_flex_order",
    "t": "advanced",
    "y": "choose",
    "s": 1
   },
   {
    "i": "_flex_order_custom",
    "t": "advanced",
    "y": "number",
    "s": 1
   },
   {
    "i": "_flex_size",
    "t": "advanced",
    "y": "choose",
    "s": 1
   },
   {
    "i": "_flex_grow",
    "t": "advanced",
    "y": "number",
    "s": 1
   },
   {
    "i": "_flex_shrink",
    "t": "advanced",
    "y": "number",
    "s": 1
   },
   {
    "i": "position_description",
    "t": "advanced",
    "y": "alert"
   },
   {
    "i": "position",
    "t": "advanced",
    "y": "select",
    "s": 1
   },
   {
    "i": "_offset_orientation_h",
    "t": "advanced",
    "y": "choose"
   },
   {
    "i": "_offset_x",
    "t": "advanced",
    "y": "slider",
    "s": 1
   },
   {
    "i": "_offset_x_end",
    "t": "advanced",
    "y": "slider",
    "s": 1
   },
   {
    "i": "_offset_orientation_v",
    "t": "advanced",
    "y": "choose"
   },
   {
    "i": "_offset_y",
    "t": "advanced",
    "y": "slider",
    "s": 1
   },
   {
    "i": "_offset_y_end",
    "t": "advanced",
    "y": "slider",
    "s": 1
   },
   {
    "i": "z_index",
    "t": "advanced",
    "y": "number",
    "s": 1
   },
   {
    "i": "_element_id",
    "t": "advanced",
    "y": "text"
   },
   {
    "i": "css_classes",
    "t": "advanced",
    "y": "text"
   },
   {
    "i": "e_display_conditions_trigger",
    "t": "advanced",
    "y": "raw_html"
   },
   {
    "i": "e_display_conditions",
    "t": "advanced",
    "y": "hidden"
   },
   {
    "i": "section_effects",
    "t": "advanced",
    "y": "section"
   },
   {
    "i": "ai_animation",
    "t": "advanced",
    "y": "raw_html"
   },
   {
    "i": "motion_fx_motion_fx_scrolling",
    "t": "advanced",
    "y": "switcher"
   },
   {
    "i": "motion_fx_translateY_effect",
    "t": "advanced",
    "y": "popover_toggle"
   },
   {
    "i": "motion_fx_translateY_direction",
    "t": "advanced",
    "y": "select"
   },
   {
    "i": "motion_fx_translateY_speed",
    "t": "advanced",
    "y": "slider"
   },
   {
    "i": "motion_fx_translateY_affectedRange",
    "t": "advanced",
    "y": "slider"
   },
   {
    "i": "motion_fx_translateX_effect",
    "t": "advanced",
    "y": "popover_toggle"
   },
   {
    "i": "motion_fx_translateX_direction",
    "t": "advanced",
    "y": "select"
   },
   {
    "i": "motion_fx_translateX_speed",
    "t": "advanced",
    "y": "slider"
   },
   {
    "i": "motion_fx_translateX_affectedRange",
    "t": "advanced",
    "y": "slider"
   },
   {
    "i": "motion_fx_opacity_effect",
    "t": "advanced",
    "y": "popover_toggle"
   },
   {
    "i": "motion_fx_opacity_direction",
    "t": "advanced",
    "y": "select"
   },
   {
    "i": "motion_fx_opacity_level",
    "t": "advanced",
    "y": "slider"
   },
   {
    "i": "motion_fx_opacity_range",
    "t": "advanced",
    "y": "slider"
   },
   {
    "i": "motion_fx_blur_effect",
    "t": "advanced",
    "y": "popover_toggle"
   },
   {
    "i": "motion_fx_blur_direction",
    "t": "advanced",
    "y": "select"
   },
   {
    "i": "motion_fx_blur_level",
    "t": "advanced",
    "y": "slider"
   },
   {
    "i": "motion_fx_blur_range",
    "t": "advanced",
    "y": "slider"
   },
   {
    "i": "motion_fx_rotateZ_effect",
    "t": "advanced",
    "y": "popover_toggle"
   },
   {
    "i": "motion_fx_rotateZ_direction",
    "t": "advanced",
    "y": "select"
   },
   {
    "i": "motion_fx_rotateZ_speed",
    "t": "advanced",
    "y": "slider"
   },
   {
    "i": "motion_fx_rotateZ_affectedRange",
    "t": "advanced",
    "y": "slider"
   },
   {
    "i": "motion_fx_scale_effect",
    "t": "advanced",
    "y": "popover_toggle"
   },
   {
    "i": "motion_fx_scale_direction",
    "t": "advanced",
    "y": "select"
   },
   {
    "i": "motion_fx_scale_speed",
    "t": "advanced",
    "y": "slider"
   },
   {
    "i": "motion_fx_scale_range",
    "t": "advanced",
    "y": "slider"
   },
   {
    "i": "motion_fx_transform_origin_x",
    "t": "advanced",
    "y": "choose",
    "s": 1
   },
   {
    "i": "motion_fx_transform_origin_y",
    "t": "advanced",
    "y": "choose",
    "s": 1
   },
   {
    "i": "motion_fx_devices",
    "t": "advanced",
    "y": "select2"
   },
   {
    "i": "motion_fx_range",
    "t": "advanced",
    "y": "select"
   },
   {
    "i": "motion_fx_motion_fx_mouse",
    "t": "advanced",
    "y": "switcher"
   },
   {
    "i": "motion_fx_mouseTrack_effect",
    "t": "advanced",
    "y": "popover_toggle"
   },
   {
    "i": "motion_fx_mouseTrack_direction",
    "t": "advanced",
    "y": "select"
   },
   {
    "i": "motion_fx_mouseTrack_speed",
    "t": "advanced",
    "y": "slider"
   },
   {
    "i": "motion_fx_tilt_effect",
    "t": "advanced",
    "y": "popover_toggle"
   },
   {
    "i": "motion_fx_tilt_direction",
    "t": "advanced",
    "y": "select"
   },
   {
    "i": "motion_fx_tilt_speed",
    "t": "advanced",
    "y": "slider"
   },
   {
    "i": "handle_motion_fx_asset_loading",
    "t": "advanced",
    "y": "hidden"
   },
   {
    "i": "sticky",
    "t": "advanced",
    "y": "select"
   },
   {
    "i": "sticky_on",
    "t": "advanced",
    "y": "select2"
   },
   {
    "i": "sticky_offset",
    "t": "advanced",
    "y": "number",
    "r": 1
   },
   {
    "i": "sticky_offset_tablet",
    "t": "advanced",
    "y": "number",
    "r": 1
   },
   {
    "i": "sticky_offset_mobile",
    "t": "advanced",
    "y": "number",
    "r": 1
   },
   {
    "i": "sticky_effects_offset",
    "t": "advanced",
    "y": "number",
    "r": 1
   },
   {
    "i": "sticky_effects_offset_tablet",
    "t": "advanced",
    "y": "number",
    "r": 1
   },
   {
    "i": "sticky_effects_offset_mobile",
    "t": "advanced",
    "y": "number",
    "r": 1
   },
   {
    "i": "sticky_anchor_link_offset",
    "t": "advanced",
    "y": "number",
    "r": 1
   },
   {
    "i": "sticky_anchor_link_offset_tablet",
    "t": "advanced",
    "y": "number",
    "r": 1
   },
   {
    "i": "sticky_anchor_link_offset_mobile",
    "t": "advanced",
    "y": "number",
    "r": 1
   },
   {
    "i": "anchor_offset_description",
    "t": "advanced",
    "y": "raw_html"
   },
   {
    "i": "sticky_parent",
    "t": "advanced",
    "y": "switcher"
   },
   {
    "i": "sticky_divider",
    "t": "advanced",
    "y": "divider"
   },
   {
    "i": "animation",
    "t": "advanced",
    "y": "animation",
    "r": 1
   },
   {
    "i": "animation_tablet",
    "t": "advanced",
    "y": "animation",
    "r": 1
   },
   {
    "i": "animation_mobile",
    "t": "advanced",
    "y": "animation",
    "r": 1
   },
   {
    "i": "animation_duration",
    "t": "advanced",
    "y": "select"
   },
   {
    "i": "animation_delay",
    "t": "advanced",
    "y": "number"
   },
   {
    "i": "_section_transform",
    "t": "advanced",
    "y": "section"
   },
   {
    "i": "transform_sticky_notice",
    "t": "advanced",
    "y": "alert"
   },
   {
    "i": "_tabs_positioning",
    "t": "advanced",
    "y": "tabs"
   },
   {
    "i": "_tab_positioning",
    "t": "advanced",
    "y": "tab"
   },
   {
    "i": "_transform_rotate_popover",
    "t": "advanced",
    "y": "popover_toggle"
   },
   {
    "i": "_transform_rotateZ_effect",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_rotateZ_effect_tablet",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_rotateZ_effect_mobile",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_rotate_3d",
    "t": "advanced",
    "y": "switcher",
    "s": 1
   },
   {
    "i": "_transform_rotateX_effect",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_rotateX_effect_tablet",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_rotateX_effect_mobile",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_rotateY_effect",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_rotateY_effect_tablet",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_rotateY_effect_mobile",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_perspective_effect",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_perspective_effect_tablet",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_perspective_effect_mobile",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_translate_popover",
    "t": "advanced",
    "y": "popover_toggle"
   },
   {
    "i": "_transform_translateX_effect",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_translateX_effect_tablet",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_translateX_effect_mobile",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_translateY_effect",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_translateY_effect_tablet",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_translateY_effect_mobile",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_scale_popover",
    "t": "advanced",
    "y": "popover_toggle"
   },
   {
    "i": "_transform_keep_proportions",
    "t": "advanced",
    "y": "switcher"
   },
   {
    "i": "_transform_scale_effect",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_scale_effect_tablet",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_scale_effect_mobile",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_scaleX_effect",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_scaleX_effect_tablet",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_scaleX_effect_mobile",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_scaleY_effect",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_scaleY_effect_tablet",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_scaleY_effect_mobile",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_skew_popover",
    "t": "advanced",
    "y": "popover_toggle"
   },
   {
    "i": "_transform_skewX_effect",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_skewX_effect_tablet",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_skewX_effect_mobile",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_skewY_effect",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_skewY_effect_tablet",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_skewY_effect_mobile",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_flipX_effect",
    "t": "advanced",
    "y": "choose",
    "s": 1
   },
   {
    "i": "_transform_flipY_effect",
    "t": "advanced",
    "y": "choose",
    "s": 1
   },
   {
    "i": "_tab_positioning_hover",
    "t": "advanced",
    "y": "tab"
   },
   {
    "i": "ai_hover_animation",
    "t": "advanced",
    "y": "raw_html"
   },
   {
    "i": "_transform_rotate_popover_hover",
    "t": "advanced",
    "y": "popover_toggle"
   },
   {
    "i": "_transform_rotateZ_effect_hover",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_rotateZ_effect_hover_tablet",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_rotateZ_effect_hover_mobile",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_rotate_3d_hover",
    "t": "advanced",
    "y": "switcher",
    "s": 1
   },
   {
    "i": "_transform_rotateX_effect_hover",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_rotateX_effect_hover_tablet",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_rotateX_effect_hover_mobile",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_rotateY_effect_hover",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_rotateY_effect_hover_tablet",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_rotateY_effect_hover_mobile",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_perspective_effect_hover",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_perspective_effect_hover_tablet",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_perspective_effect_hover_mobile",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_translate_popover_hover",
    "t": "advanced",
    "y": "popover_toggle"
   },
   {
    "i": "_transform_translateX_effect_hover",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_translateX_effect_hover_tablet",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_translateX_effect_hover_mobile",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_translateY_effect_hover",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_translateY_effect_hover_tablet",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_translateY_effect_hover_mobile",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_scale_popover_hover",
    "t": "advanced",
    "y": "popover_toggle"
   },
   {
    "i": "_transform_keep_proportions_hover",
    "t": "advanced",
    "y": "switcher"
   },
   {
    "i": "_transform_scale_effect_hover",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_scale_effect_hover_tablet",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_scale_effect_hover_mobile",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_scaleX_effect_hover",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_scaleX_effect_hover_tablet",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_scaleX_effect_hover_mobile",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_scaleY_effect_hover",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_scaleY_effect_hover_tablet",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_scaleY_effect_hover_mobile",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_skew_popover_hover",
    "t": "advanced",
    "y": "popover_toggle"
   },
   {
    "i": "_transform_skewX_effect_hover",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_skewX_effect_hover_tablet",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_skewX_effect_hover_mobile",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_skewY_effect_hover",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_skewY_effect_hover_tablet",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_skewY_effect_hover_mobile",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_flipX_effect_hover",
    "t": "advanced",
    "y": "choose",
    "s": 1
   },
   {
    "i": "_transform_flipY_effect_hover",
    "t": "advanced",
    "y": "choose",
    "s": 1
   },
   {
    "i": "_transform_transition_hover",
    "t": "advanced",
    "y": "slider",
    "s": 1
   },
   {
    "i": "motion_fx_transform_x_anchor_point",
    "t": "advanced",
    "y": "choose",
    "s": 1
   },
   {
    "i": "motion_fx_transform_y_anchor_point",
    "t": "advanced",
    "y": "choose",
    "s": 1
   },
   {
    "i": "_section_responsive",
    "t": "advanced",
    "y": "section"
   },
   {
    "i": "heading_visibility",
    "t": "advanced",
    "y": "heading"
   },
   {
    "i": "responsive_description",
    "t": "advanced",
    "y": "raw_html"
   },
   {
    "i": "hide_desktop",
    "t": "advanced",
    "y": "switcher"
   },
   {
    "i": "hide_tablet",
    "t": "advanced",
    "y": "switcher"
   },
   {
    "i": "hide_mobile",
    "t": "advanced",
    "y": "switcher"
   },
   {
    "i": "_section_attributes",
    "t": "advanced",
    "y": "section"
   },
   {
    "i": "_attributes",
    "t": "advanced",
    "y": "textarea"
   },
   {
    "i": "section_custom_css",
    "t": "advanced",
    "y": "section"
   },
   {
    "i": "custom_css",
    "t": "advanced",
    "y": "code"
   }
  ]
 },
 "advanced_shared": {
  "note": "The classic Advanced tab stack (295 controls) is registered once by Elementor core + Pro and shared by every classic widget. It is stored once here instead of inside all 130 classic widget files. Findings from a deep comparison of all stacks: 175 controls are byte-identical on every classic widget. The other 120 (margin/padding, transform, background, border, box-shadow and mask groups) are identical except their selectors: they target {{WRAPPER}} directly on most widgets, or {{WRAPPER}} > .elementor-widget-container on widgets that render a widget-container wrapper. Each widget file records which flavour it uses in advanced_selector_target. Control order can also differ between widget families. Exceptions: common-base carries a 239-control subset; atomic (v4) widgets have no classic Advanced tab at all.",
  "control_count": 295,
  "identical_on_all_classic_widgets": 175,
  "selector_variable_controls": 120,
  "controls": [
   {
    "i": "_section_style",
    "t": "advanced",
    "y": "section"
   },
   {
    "i": "_title",
    "t": "advanced",
    "y": "hidden"
   },
   {
    "i": "_margin",
    "t": "advanced",
    "y": "dimensions",
    "s": 1
   },
   {
    "i": "_padding",
    "t": "advanced",
    "y": "dimensions",
    "s": 1
   },
   {
    "i": "_element_width",
    "t": "advanced",
    "y": "select",
    "s": 1,
    "r": 1
   },
   {
    "i": "_element_width_tablet",
    "t": "advanced",
    "y": "select",
    "s": 1,
    "r": 1
   },
   {
    "i": "_element_width_mobile",
    "t": "advanced",
    "y": "select",
    "s": 1,
    "r": 1
   },
   {
    "i": "_element_custom_width",
    "t": "advanced",
    "y": "slider",
    "s": 1
   },
   {
    "i": "_heading_grid_item",
    "t": "advanced",
    "y": "heading"
   },
   {
    "i": "_grid_column",
    "t": "advanced",
    "y": "select",
    "s": 1
   },
   {
    "i": "_grid_column_custom",
    "t": "advanced",
    "y": "text",
    "s": 1
   },
   {
    "i": "_grid_row",
    "t": "advanced",
    "y": "select",
    "s": 1
   },
   {
    "i": "_grid_row_custom",
    "t": "advanced",
    "y": "text",
    "s": 1
   },
   {
    "i": "_flex_align_self",
    "t": "advanced",
    "y": "choose",
    "s": 1
   },
   {
    "i": "_flex_order",
    "t": "advanced",
    "y": "choose",
    "s": 1
   },
   {
    "i": "_flex_order_custom",
    "t": "advanced",
    "y": "number",
    "s": 1
   },
   {
    "i": "_flex_size",
    "t": "advanced",
    "y": "choose",
    "s": 1
   },
   {
    "i": "_flex_grow",
    "t": "advanced",
    "y": "number",
    "s": 1
   },
   {
    "i": "_flex_shrink",
    "t": "advanced",
    "y": "number",
    "s": 1
   },
   {
    "i": "_element_vertical_align",
    "t": "advanced",
    "y": "choose",
    "s": 1
   },
   {
    "i": "_position_description",
    "t": "advanced",
    "y": "alert"
   },
   {
    "i": "_position",
    "t": "advanced",
    "y": "select"
   },
   {
    "i": "_offset_orientation_h",
    "t": "advanced",
    "y": "choose"
   },
   {
    "i": "_offset_x",
    "t": "advanced",
    "y": "slider",
    "s": 1
   },
   {
    "i": "_offset_x_end",
    "t": "advanced",
    "y": "slider",
    "s": 1
   },
   {
    "i": "_offset_orientation_v",
    "t": "advanced",
    "y": "choose"
   },
   {
    "i": "_offset_y",
    "t": "advanced",
    "y": "slider",
    "s": 1
   },
   {
    "i": "_offset_y_end",
    "t": "advanced",
    "y": "slider",
    "s": 1
   },
   {
    "i": "_z_index",
    "t": "advanced",
    "y": "number",
    "s": 1
   },
   {
    "i": "_element_id",
    "t": "advanced",
    "y": "text"
   },
   {
    "i": "_css_classes",
    "t": "advanced",
    "y": "text"
   },
   {
    "i": "e_display_conditions_trigger",
    "t": "advanced",
    "y": "raw_html"
   },
   {
    "i": "e_display_conditions",
    "t": "advanced",
    "y": "hidden"
   },
   {
    "i": "_element_cache",
    "t": "advanced",
    "y": "select"
   },
   {
    "i": "section_effects",
    "t": "advanced",
    "y": "section"
   },
   {
    "i": "ai_animation",
    "t": "advanced",
    "y": "raw_html"
   },
   {
    "i": "motion_fx_motion_fx_scrolling",
    "t": "advanced",
    "y": "switcher"
   },
   {
    "i": "motion_fx_translateY_effect",
    "t": "advanced",
    "y": "popover_toggle"
   },
   {
    "i": "motion_fx_translateY_direction",
    "t": "advanced",
    "y": "select"
   },
   {
    "i": "motion_fx_translateY_speed",
    "t": "advanced",
    "y": "slider"
   },
   {
    "i": "motion_fx_translateY_affectedRange",
    "t": "advanced",
    "y": "slider"
   },
   {
    "i": "motion_fx_translateX_effect",
    "t": "advanced",
    "y": "popover_toggle"
   },
   {
    "i": "motion_fx_translateX_direction",
    "t": "advanced",
    "y": "select"
   },
   {
    "i": "motion_fx_translateX_speed",
    "t": "advanced",
    "y": "slider"
   },
   {
    "i": "motion_fx_translateX_affectedRange",
    "t": "advanced",
    "y": "slider"
   },
   {
    "i": "motion_fx_opacity_effect",
    "t": "advanced",
    "y": "popover_toggle"
   },
   {
    "i": "motion_fx_opacity_direction",
    "t": "advanced",
    "y": "select"
   },
   {
    "i": "motion_fx_opacity_level",
    "t": "advanced",
    "y": "slider"
   },
   {
    "i": "motion_fx_opacity_range",
    "t": "advanced",
    "y": "slider"
   },
   {
    "i": "motion_fx_blur_effect",
    "t": "advanced",
    "y": "popover_toggle"
   },
   {
    "i": "motion_fx_blur_direction",
    "t": "advanced",
    "y": "select"
   },
   {
    "i": "motion_fx_blur_level",
    "t": "advanced",
    "y": "slider"
   },
   {
    "i": "motion_fx_blur_range",
    "t": "advanced",
    "y": "slider"
   },
   {
    "i": "motion_fx_rotateZ_effect",
    "t": "advanced",
    "y": "popover_toggle"
   },
   {
    "i": "motion_fx_rotateZ_direction",
    "t": "advanced",
    "y": "select"
   },
   {
    "i": "motion_fx_rotateZ_speed",
    "t": "advanced",
    "y": "slider"
   },
   {
    "i": "motion_fx_rotateZ_affectedRange",
    "t": "advanced",
    "y": "slider"
   },
   {
    "i": "motion_fx_scale_effect",
    "t": "advanced",
    "y": "popover_toggle"
   },
   {
    "i": "motion_fx_scale_direction",
    "t": "advanced",
    "y": "select"
   },
   {
    "i": "motion_fx_scale_speed",
    "t": "advanced",
    "y": "slider"
   },
   {
    "i": "motion_fx_scale_range",
    "t": "advanced",
    "y": "slider"
   },
   {
    "i": "motion_fx_transform_origin_x",
    "t": "advanced",
    "y": "choose",
    "s": 1
   },
   {
    "i": "motion_fx_transform_origin_y",
    "t": "advanced",
    "y": "choose",
    "s": 1
   },
   {
    "i": "motion_fx_devices",
    "t": "advanced",
    "y": "select2"
   },
   {
    "i": "motion_fx_range",
    "t": "advanced",
    "y": "select"
   },
   {
    "i": "motion_fx_motion_fx_mouse",
    "t": "advanced",
    "y": "switcher"
   },
   {
    "i": "motion_fx_mouseTrack_effect",
    "t": "advanced",
    "y": "popover_toggle"
   },
   {
    "i": "motion_fx_mouseTrack_direction",
    "t": "advanced",
    "y": "select"
   },
   {
    "i": "motion_fx_mouseTrack_speed",
    "t": "advanced",
    "y": "slider"
   },
   {
    "i": "motion_fx_tilt_effect",
    "t": "advanced",
    "y": "popover_toggle"
   },
   {
    "i": "motion_fx_tilt_direction",
    "t": "advanced",
    "y": "select"
   },
   {
    "i": "motion_fx_tilt_speed",
    "t": "advanced",
    "y": "slider"
   },
   {
    "i": "handle_motion_fx_asset_loading",
    "t": "advanced",
    "y": "hidden"
   },
   {
    "i": "sticky",
    "t": "advanced",
    "y": "select"
   },
   {
    "i": "sticky_on",
    "t": "advanced",
    "y": "select2"
   },
   {
    "i": "sticky_offset",
    "t": "advanced",
    "y": "number",
    "r": 1
   },
   {
    "i": "sticky_offset_tablet",
    "t": "advanced",
    "y": "number",
    "r": 1
   },
   {
    "i": "sticky_offset_mobile",
    "t": "advanced",
    "y": "number",
    "r": 1
   },
   {
    "i": "sticky_effects_offset",
    "t": "advanced",
    "y": "number",
    "r": 1
   },
   {
    "i": "sticky_effects_offset_tablet",
    "t": "advanced",
    "y": "number",
    "r": 1
   },
   {
    "i": "sticky_effects_offset_mobile",
    "t": "advanced",
    "y": "number",
    "r": 1
   },
   {
    "i": "sticky_anchor_link_offset",
    "t": "advanced",
    "y": "number",
    "r": 1
   },
   {
    "i": "sticky_anchor_link_offset_tablet",
    "t": "advanced",
    "y": "number",
    "r": 1
   },
   {
    "i": "sticky_anchor_link_offset_mobile",
    "t": "advanced",
    "y": "number",
    "r": 1
   },
   {
    "i": "anchor_offset_description",
    "t": "advanced",
    "y": "raw_html"
   },
   {
    "i": "sticky_parent",
    "t": "advanced",
    "y": "switcher"
   },
   {
    "i": "sticky_divider",
    "t": "advanced",
    "y": "divider"
   },
   {
    "i": "_animation",
    "t": "advanced",
    "y": "animation",
    "r": 1
   },
   {
    "i": "_animation_tablet",
    "t": "advanced",
    "y": "animation",
    "r": 1
   },
   {
    "i": "_animation_mobile",
    "t": "advanced",
    "y": "animation",
    "r": 1
   },
   {
    "i": "animation_duration",
    "t": "advanced",
    "y": "select"
   },
   {
    "i": "_animation_delay",
    "t": "advanced",
    "y": "number"
   },
   {
    "i": "_section_transform",
    "t": "advanced",
    "y": "section"
   },
   {
    "i": "_tabs_positioning",
    "t": "advanced",
    "y": "tabs"
   },
   {
    "i": "_tab_positioning",
    "t": "advanced",
    "y": "tab"
   },
   {
    "i": "_transform_rotate_popover",
    "t": "advanced",
    "y": "popover_toggle"
   },
   {
    "i": "_transform_rotateZ_effect",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_rotateZ_effect_tablet",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_rotateZ_effect_mobile",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_rotate_3d",
    "t": "advanced",
    "y": "switcher",
    "s": 1
   },
   {
    "i": "_transform_rotateX_effect",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_rotateX_effect_tablet",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_rotateX_effect_mobile",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_rotateY_effect",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_rotateY_effect_tablet",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_rotateY_effect_mobile",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_perspective_effect",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_perspective_effect_tablet",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_perspective_effect_mobile",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_translate_popover",
    "t": "advanced",
    "y": "popover_toggle"
   },
   {
    "i": "_transform_translateX_effect",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_translateX_effect_tablet",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_translateX_effect_mobile",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_translateY_effect",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_translateY_effect_tablet",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_translateY_effect_mobile",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_scale_popover",
    "t": "advanced",
    "y": "popover_toggle"
   },
   {
    "i": "_transform_keep_proportions",
    "t": "advanced",
    "y": "switcher"
   },
   {
    "i": "_transform_scale_effect",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_scale_effect_tablet",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_scale_effect_mobile",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_scaleX_effect",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_scaleX_effect_tablet",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_scaleX_effect_mobile",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_scaleY_effect",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_scaleY_effect_tablet",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_scaleY_effect_mobile",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_skew_popover",
    "t": "advanced",
    "y": "popover_toggle"
   },
   {
    "i": "_transform_skewX_effect",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_skewX_effect_tablet",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_skewX_effect_mobile",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_skewY_effect",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_skewY_effect_tablet",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_skewY_effect_mobile",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_flipX_effect",
    "t": "advanced",
    "y": "choose",
    "s": 1
   },
   {
    "i": "_transform_flipY_effect",
    "t": "advanced",
    "y": "choose",
    "s": 1
   },
   {
    "i": "_tab_positioning_hover",
    "t": "advanced",
    "y": "tab"
   },
   {
    "i": "ai_hover_animation",
    "t": "advanced",
    "y": "raw_html"
   },
   {
    "i": "_transform_rotate_popover_hover",
    "t": "advanced",
    "y": "popover_toggle"
   },
   {
    "i": "_transform_rotateZ_effect_hover",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_rotateZ_effect_hover_tablet",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_rotateZ_effect_hover_mobile",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_rotate_3d_hover",
    "t": "advanced",
    "y": "switcher",
    "s": 1
   },
   {
    "i": "_transform_rotateX_effect_hover",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_rotateX_effect_hover_tablet",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_rotateX_effect_hover_mobile",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_rotateY_effect_hover",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_rotateY_effect_hover_tablet",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_rotateY_effect_hover_mobile",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_perspective_effect_hover",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_perspective_effect_hover_tablet",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_perspective_effect_hover_mobile",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_translate_popover_hover",
    "t": "advanced",
    "y": "popover_toggle"
   },
   {
    "i": "_transform_translateX_effect_hover",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_translateX_effect_hover_tablet",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_translateX_effect_hover_mobile",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_translateY_effect_hover",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_translateY_effect_hover_tablet",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_translateY_effect_hover_mobile",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_scale_popover_hover",
    "t": "advanced",
    "y": "popover_toggle"
   },
   {
    "i": "_transform_keep_proportions_hover",
    "t": "advanced",
    "y": "switcher"
   },
   {
    "i": "_transform_scale_effect_hover",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_scale_effect_hover_tablet",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_scale_effect_hover_mobile",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_scaleX_effect_hover",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_scaleX_effect_hover_tablet",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_scaleX_effect_hover_mobile",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_scaleY_effect_hover",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_scaleY_effect_hover_tablet",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_scaleY_effect_hover_mobile",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_skew_popover_hover",
    "t": "advanced",
    "y": "popover_toggle"
   },
   {
    "i": "_transform_skewX_effect_hover",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_skewX_effect_hover_tablet",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_skewX_effect_hover_mobile",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_skewY_effect_hover",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_skewY_effect_hover_tablet",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_skewY_effect_hover_mobile",
    "t": "advanced",
    "y": "slider",
    "s": 1,
    "r": 1
   },
   {
    "i": "_transform_flipX_effect_hover",
    "t": "advanced",
    "y": "choose",
    "s": 1
   },
   {
    "i": "_transform_flipY_effect_hover",
    "t": "advanced",
    "y": "choose",
    "s": 1
   },
   {
    "i": "_transform_transition_hover",
    "t": "advanced",
    "y": "slider",
    "s": 1
   },
   {
    "i": "motion_fx_transform_x_anchor_point",
    "t": "advanced",
    "y": "choose",
    "s": 1
   },
   {
    "i": "motion_fx_transform_y_anchor_point",
    "t": "advanced",
    "y": "choose",
    "s": 1
   },
   {
    "i": "_section_background",
    "t": "advanced",
    "y": "section"
   },
   {
    "i": "_tabs_background",
    "t": "advanced",
    "y": "tabs"
   },
   {
    "i": "_tab_background_normal",
    "t": "advanced",
    "y": "tab"
   },
   {
    "i": "_background_background",
    "t": "advanced",
    "y": "choose"
   },
   {
    "i": "_background_gradient_notice",
    "t": "advanced",
    "y": "alert"
   },
   {
    "i": "_background_color",
    "t": "advanced",
    "y": "color",
    "s": 1
   },
   {
    "i": "_background_color_stop",
    "t": "advanced",
    "y": "slider"
   },
   {
    "i": "_background_color_b",
    "t": "advanced",
    "y": "color"
   },
   {
    "i": "_background_color_b_stop",
    "t": "advanced",
    "y": "slider"
   },
   {
    "i": "_background_gradient_type",
    "t": "advanced",
    "y": "select"
   },
   {
    "i": "_background_gradient_angle",
    "t": "advanced",
    "y": "slider",
    "s": 1
   },
   {
    "i": "_background_gradient_position",
    "t": "advanced",
    "y": "select",
    "s": 1
   },
   {
    "i": "_background_image",
    "t": "advanced",
    "y": "media",
    "s": 1
   },
   {
    "i": "_background_position",
    "t": "advanced",
    "y": "select",
    "s": 1
   },
   {
    "i": "_background_xpos",
    "t": "advanced",
    "y": "slider",
    "s": 1
   },
   {
    "i": "_background_ypos",
    "t": "advanced",
    "y": "slider",
    "s": 1
   },
   {
    "i": "_background_attachment",
    "t": "advanced",
    "y": "select",
    "s": 1
   },
   {
    "i": "_background_attachment_alert",
    "t": "advanced",
    "y": "raw_html"
   },
   {
    "i": "_background_repeat",
    "t": "advanced",
    "y": "select",
    "s": 1
   },
   {
    "i": "_background_size",
    "t": "advanced",
    "y": "select",
    "s": 1
   },
   {
    "i": "_background_bg_width",
    "t": "advanced",
    "y": "slider",
    "s": 1
   },
   {
    "i": "_background_video_link",
    "t": "advanced",
    "y": "text"
   },
   {
    "i": "_background_video_start",
    "t": "advanced",
    "y": "number"
   },
   {
    "i": "_background_video_end",
    "t": "advanced",
    "y": "number"
   },
   {
    "i": "_background_play_once",
    "t": "advanced",
    "y": "switcher"
   },
   {
    "i": "_background_play_on_mobile",
    "t": "advanced",
    "y": "switcher"
   },
   {
    "i": "_background_privacy_mode",
    "t": "advanced",
    "y": "switcher"
   },
   {
    "i": "_background_video_fallback",
    "t": "advanced",
    "y": "media",
    "s": 1
   },
   {
    "i": "_background_slideshow_gallery",
    "t": "advanced",
    "y": "gallery"
   },
   {
    "i": "_background_slideshow_loop",
    "t": "advanced",
    "y": "switcher"
   },
   {
    "i": "_background_slideshow_slide_duration",
    "t": "advanced",
    "y": "number"
   },
   {
    "i": "_background_slideshow_slide_transition",
    "t": "advanced",
    "y": "select"
   },
   {
    "i": "_background_slideshow_transition_duration",
    "t": "advanced",
    "y": "number"
   },
   {
    "i": "_background_slideshow_background_size",
    "t": "advanced",
    "y": "select",
    "s": 1
   },
   {
    "i": "_background_slideshow_background_position",
    "t": "advanced",
    "y": "select",
    "s": 1
   },
   {
    "i": "_background_slideshow_lazyload",
    "t": "advanced",
    "y": "switcher"
   },
   {
    "i": "_background_slideshow_ken_burns",
    "t": "advanced",
    "y": "switcher"
   },
   {
    "i": "_background_slideshow_ken_burns_zoom_direction",
    "t": "advanced",
    "y": "select"
   },
   {
    "i": "_tab_background_hover",
    "t": "advanced",
    "y": "tab"
   },
   {
    "i": "_background_hover_background",
    "t": "advanced",
    "y": "choose"
   },
   {
    "i": "_background_hover_gradient_notice",
    "t": "advanced",
    "y": "alert"
   },
   {
    "i": "_background_hover_color",
    "t": "advanced",
    "y": "color",
    "s": 1
   },
   {
    "i": "_background_hover_color_stop",
    "t": "advanced",
    "y": "slider"
   },
   {
    "i": "_background_hover_color_b",
    "t": "advanced",
    "y": "color"
   },
   {
    "i": "_background_hover_color_b_stop",
    "t": "advanced",
    "y": "slider"
   },
   {
    "i": "_background_hover_gradient_type",
    "t": "advanced",
    "y": "select"
   },
   {
    "i": "_background_hover_gradient_angle",
    "t": "advanced",
    "y": "slider",
    "s": 1
   },
   {
    "i": "_background_hover_gradient_position",
    "t": "advanced",
    "y": "select",
    "s": 1
   },
   {
    "i": "_background_hover_image",
    "t": "advanced",
    "y": "media",
    "s": 1
   },
   {
    "i": "_background_hover_position",
    "t": "advanced",
    "y": "select",
    "s": 1
   },
   {
    "i": "_background_hover_xpos",
    "t": "advanced",
    "y": "slider",
    "s": 1
   },
   {
    "i": "_background_hover_ypos",
    "t": "advanced",
    "y": "slider",
    "s": 1
   },
   {
    "i": "_background_hover_attachment",
    "t": "advanced",
    "y": "select",
    "s": 1
   },
   {
    "i": "_background_hover_attachment_alert",
    "t": "advanced",
    "y": "raw_html"
   },
   {
    "i": "_background_hover_repeat",
    "t": "advanced",
    "y": "select",
    "s": 1
   },
   {
    "i": "_background_hover_size",
    "t": "advanced",
    "y": "select",
    "s": 1
   },
   {
    "i": "_background_hover_bg_width",
    "t": "advanced",
    "y": "slider",
    "s": 1
   },
   {
    "i": "_background_hover_video_link",
    "t": "advanced",
    "y": "text"
   },
   {
    "i": "_background_hover_video_start",
    "t": "advanced",
    "y": "number"
   },
   {
    "i": "_background_hover_video_end",
    "t": "advanced",
    "y": "number"
   },
   {
    "i": "_background_hover_play_once",
    "t": "advanced",
    "y": "switcher"
   },
   {
    "i": "_background_hover_play_on_mobile",
    "t": "advanced",
    "y": "switcher"
   },
   {
    "i": "_background_hover_privacy_mode",
    "t": "advanced",
    "y": "switcher"
   },
   {
    "i": "_background_hover_video_fallback",
    "t": "advanced",
    "y": "media",
    "s": 1
   },
   {
    "i": "_background_hover_slideshow_gallery",
    "t": "advanced",
    "y": "gallery"
   },
   {
    "i": "_background_hover_slideshow_loop",
    "t": "advanced",
    "y": "switcher"
   },
   {
    "i": "_background_hover_slideshow_slide_duration",
    "t": "advanced",
    "y": "number"
   },
   {
    "i": "_background_hover_slideshow_slide_transition",
    "t": "advanced",
    "y": "select"
   },
   {
    "i": "_background_hover_slideshow_transition_duration",
    "t": "advanced",
    "y": "number"
   },
   {
    "i": "_background_hover_slideshow_background_size",
    "t": "advanced",
    "y": "select",
    "s": 1
   },
   {
    "i": "_background_hover_slideshow_background_position",
    "t": "advanced",
    "y": "select",
    "s": 1
   },
   {
    "i": "_background_hover_slideshow_lazyload",
    "t": "advanced",
    "y": "switcher"
   },
   {
    "i": "_background_hover_slideshow_ken_burns",
    "t": "advanced",
    "y": "switcher"
   },
   {
    "i": "_background_hover_slideshow_ken_burns_zoom_direction",
    "t": "advanced",
    "y": "select"
   },
   {
    "i": "_background_hover_transition",
    "t": "advanced",
    "y": "slider",
    "s": 1
   },
   {
    "i": "_section_border",
    "t": "advanced",
    "y": "section"
   },
   {
    "i": "_tabs_border",
    "t": "advanced",
    "y": "tabs"
   },
   {
    "i": "_tab_border_normal",
    "t": "advanced",
    "y": "tab"
   },
   {
    "i": "_border_border",
    "t": "advanced",
    "y": "select",
    "s": 1
   },
   {
    "i": "_border_width",
    "t": "advanced",
    "y": "dimensions",
    "s": 1
   },
   {
    "i": "_border_color",
    "t": "advanced",
    "y": "color",
    "s": 1
   },
   {
    "i": "_border_radius",
    "t": "advanced",
    "y": "dimensions",
    "s": 1
   },
   {
    "i": "_box_shadow_box_shadow_type",
    "t": "advanced",
    "y": "popover_toggle"
   },
   {
    "i": "_box_shadow_box_shadow",
    "t": "advanced",
    "y": "box_shadow",
    "s": 1
   },
   {
    "i": "_box_shadow_box_shadow_position",
    "t": "advanced",
    "y": "select"
   },
   {
    "i": "_tab_border_hover",
    "t": "advanced",
    "y": "tab"
   },
   {
    "i": "_border_hover_border",
    "t": "advanced",
    "y": "select",
    "s": 1
   },
   {
    "i": "_border_hover_width",
    "t": "advanced",
    "y": "dimensions",
    "s": 1
   },
   {
    "i": "_border_hover_color",
    "t": "advanced",
    "y": "color",
    "s": 1
   },
   {
    "i": "_border_radius_hover",
    "t": "advanced",
    "y": "dimensions",
    "s": 1
   },
   {
    "i": "_box_shadow_hover_box_shadow_type",
    "t": "advanced",
    "y": "popover_toggle"
   },
   {
    "i": "_box_shadow_hover_box_shadow",
    "t": "advanced",
    "y": "box_shadow",
    "s": 1
   },
   {
    "i": "_box_shadow_hover_box_shadow_position",
    "t": "advanced",
    "y": "select"
   },
   {
    "i": "_border_hover_transition",
    "t": "advanced",
    "y": "slider",
    "s": 1
   },
   {
    "i": "_section_masking",
    "t": "advanced",
    "y": "section"
   },
   {
    "i": "_mask_switch",
    "t": "advanced",
    "y": "switcher"
   },
   {
    "i": "_mask_shape",
    "t": "advanced",
    "y": "visual_choice",
    "s": 1
   },
   {
    "i": "_mask_image",
    "t": "advanced",
    "y": "media",
    "s": 1
   },
   {
    "i": "_mask_size",
    "t": "advanced",
    "y": "select",
    "s": 1
   },
   {
    "i": "_mask_size_scale",
    "t": "advanced",
    "y": "slider",
    "s": 1
   },
   {
    "i": "_mask_position",
    "t": "advanced",
    "y": "select",
    "s": 1
   },
   {
    "i": "_mask_position_x",
    "t": "advanced",
    "y": "slider",
    "s": 1
   },
   {
    "i": "_mask_position_y",
    "t": "advanced",
    "y": "slider",
    "s": 1
   },
   {
    "i": "_mask_repeat",
    "t": "advanced",
    "y": "select",
    "s": 1
   },
   {
    "i": "_section_responsive",
    "t": "advanced",
    "y": "section"
   },
   {
    "i": "responsive_description",
    "t": "advanced",
    "y": "raw_html"
   },
   {
    "i": "hide_desktop",
    "t": "advanced",
    "y": "switcher"
   },
   {
    "i": "hide_tablet",
    "t": "advanced",
    "y": "switcher"
   },
   {
    "i": "hide_mobile",
    "t": "advanced",
    "y": "switcher"
   },
   {
    "i": "_section_attributes",
    "t": "advanced",
    "y": "section"
   },
   {
    "i": "_attributes",
    "t": "advanced",
    "y": "textarea"
   },
   {
    "i": "section_custom_css",
    "t": "advanced",
    "y": "section"
   },
   {
    "i": "custom_css",
    "t": "advanced",
    "y": "code"
   }
  ]
 },
 "breakpoints": {
  "feature_name": "Additional Custom Breakpoints",
  "order_wide_to_narrow": [
   "widescreen",
   "desktop",
   "laptop",
   "tablet_extra",
   "tablet",
   "mobile_extra",
   "mobile"
  ],
  "modes": {
   "mobile": {
    "label": "Mobile Portrait",
    "value": 767,
    "direction": "max",
    "is_enabled": true,
    "suffix": "_mobile"
   },
   "mobile_extra": {
    "label": "Mobile Landscape",
    "value": 880,
    "direction": "max",
    "is_enabled": false,
    "suffix": "_mobile_extra"
   },
   "tablet": {
    "label": "Tablet Portrait",
    "value": 1024,
    "direction": "max",
    "is_enabled": true,
    "suffix": "_tablet"
   },
   "tablet_extra": {
    "label": "Tablet Landscape",
    "value": 1200,
    "direction": "max",
    "is_enabled": false,
    "suffix": "_tablet_extra"
   },
   "laptop": {
    "label": "Laptop",
    "value": 1366,
    "direction": "max",
    "is_enabled": false,
    "suffix": "_laptop"
   },
   "widescreen": {
    "label": "Widescreen",
    "value": 2400,
    "direction": "min",
    "is_enabled": false,
    "suffix": "_widescreen"
   },
   "desktop": {
    "label": "Desktop",
    "value": null,
    "direction": "base",
    "is_enabled": true,
    "suffix": ""
   }
  },
  "kit_viewport": {
   "active_breakpoints": [
    "viewport_mobile",
    "viewport_tablet"
   ],
   "viewport_mobile": "",
   "viewport_mobile_extra": "",
   "viewport_tablet": "",
   "viewport_tablet_extra": "",
   "viewport_laptop": "",
   "viewport_widescreen": "",
   "viewport_md": 768,
   "viewport_lg": 1025
  }
 },
 "style_system": {
  "selector_rule": "In Elementor Custom CSS (a Pro control in the Advanced tab), the word selector stands for the element own outermost wrapper. The replacement is a plain word substitution, so every rule starts with the selector keyword. Reaching an inner part means appending that widget real output classes, for example selector .elementor-heading-title. For widgets whose Advanced stack flavour is widget-container, the shared Advanced controls (margin, padding, background, border, shadow, transform) land on selector > .elementor-widget-container instead; each widget entry records its flavour in advanced_selector_target.",
  "custom_css_control": "Pro adds a 'custom_css' code control to the Advanced tab of elements (and a document-level Custom CSS in page/site settings).",
  "responsive_suffixes": {
   "desktop": "",
   "laptop": "_laptop",
   "tablet_extra": "_tablet_extra",
   "tablet": "_tablet",
   "mobile_extra": "_mobile_extra",
   "mobile": "_mobile",
   "widescreen": "_widescreen"
  },
  "responsive_rule": "A responsive setting stores its desktop value under the plain control key and each device value under the key plus the device suffix (for example font_size, font_size_tablet, font_size_mobile). Values inherit downward: a device with no stored value uses the next wider device value. Widescreen is a min-width layer on top of desktop. Non-desktop rules are emitted inside media queries built from the active breakpoint values.",
  "where_css_lands": "Generated rules are written to the per-post CSS file (uploads/elementor/css/post-<post_id>.css) by the Post CSS class and regenerated when the document changes. Pages using dynamic values also get a dynamic-CSS variant.",
  "overview": "Widget styles come from three layers that combine on the frontend: (1) selector-driven rules generated per element from its control stack into the page's post CSS file, (2) static stylesheet handles a widget declares (get_style_depends), loaded only when the widget is used, and (3) Pro additions..."
 }
};
  root.PF_PACK = PF_PACK;
  if (typeof module !== 'undefined' && module.exports) { module.exports = PF_PACK; }
})(typeof window !== 'undefined' ? window : globalThis);

'use strict';
/*
 * Phase 5 Group A1: fabricated asset harness.
 *
 * One fabricated Blueprint carrying every asset shape Phase 5 must
 * normalize: header/footer/section reuse, image srcset and picture
 * variants, video plus poster, inline SVG (recorded and withheld),
 * background and pseudo backgrounds, sprite/mask/border/list/cursor
 * references, image input, embed/object/iframe, favicon and social
 * metadata, preload, declared font files (self-hosted, Google-hosted,
 * icon-font and embedded data), cross-origin and data-URI assets, a
 * CSS gradient, tracking and hidden cases, a token-bearing URL whose
 * token parameter was already stripped by capture (names only, the
 * value never appears here), and Phase 4 CSS translation url_labels
 * waiting for Group G.
 *
 * Fabricated data only: every host is example.invalid or a reserved
 * documentation host, nothing is fetched, and no client content is
 * used. The flat `assets` list mirrors what capture.js records after
 * Group C discovery (type/url/context/usage/evidence plus measured
 * dimensions and visibility where capture knows them); component
 * `media` records mirror comp.media. Group D normalization must
 * merge the two views into one record per deduplicated asset.
 */

var SOURCE_URL = 'https://example.invalid/shop/landing';

function comp(id, overrides) {
  var base = {
    id: id,
    type: 'text',
    tag: 'div',
    text: '',
    alt: '',
    src: '',
    href: '',
    bbox: { x: 0, y: 0, width: 200, height: 40 },
    styles: { 'font-family': 'Fixture Sans, sans-serif' },
    children: [],
    evidence: { tag: 'Source', bbox: 'Measured' },
    confidence_level: 'Medium'
  };
  Object.keys(overrides || {}).forEach(function (k) {
    base[k] = overrides[k];
  });
  return base;
}

function section(id, type, name, root) {
  return {
    id: id,
    type: type,
    suggested_name: name,
    name_basis: { kind: 'fabricated' },
    confidence: 0.9,
    confidence_level: 'Medium',
    root: root
  };
}

/* The flat discovery list, in capture order, with the asset-N ids
 * resolveAssetRefs stamps. Reused URLs appear once here even when
 * several components reference them. */
function flatAssets() {
  return [
    { id: 'asset-1', type: 'image', kind: 'image',
      url: '/assets/logo.svg', alt: 'Fixture Co logo',
      alt_present: true, usage: 'image source', evidence: 'Measured',
      intrinsic: { width: 480, height: 120 },
      rendered: { width: 160, height: 40 }, visibility: 'visible' },
    { id: 'asset-2', type: 'image', kind: 'image',
      url: 'https://example.invalid/assets/hero-1200.jpg',
      alt: 'Hero product photo', alt_present: true,
      usage: 'image source', evidence: 'Measured',
      intrinsic: { width: 1200, height: 800 },
      rendered: { width: 900, height: 600 }, visibility: 'visible' },
    { id: 'asset-3', type: 'image', kind: 'image',
      url: 'https://example.invalid/assets/hero-600.jpg',
      alt: 'Hero product photo', alt_present: true,
      context: 'srcset', usage: 'srcset candidate',
      descriptor: '600w', sizes: '(max-width: 700px) 100vw, 900px',
      evidence: 'Source', visibility: 'visible' },
    { id: 'asset-4', type: 'image', kind: 'image',
      url: 'https://example.invalid/assets/hero-1200.jpg',
      alt: 'Hero product photo', alt_present: true,
      context: 'srcset', usage: 'srcset candidate',
      descriptor: '1200w', sizes: '(max-width: 700px) 100vw, 900px',
      evidence: 'Source', visibility: 'visible' },
    { id: 'asset-5', type: 'image', kind: 'image',
      url: 'https://example.invalid/assets/hero-mobile.webp',
      alt: 'Hero product photo', alt_present: true,
      context: 'picture-source', usage: 'picture source candidate',
      descriptor: '700w', sizes: '100vw',
      declared_type: 'image/webp', media: '(max-width: 700px)',
      evidence: 'Source', visibility: 'visible' },
    { id: 'asset-6', type: 'video', kind: 'video',
      url: 'https://example.invalid/assets/demo.mp4',
      usage: 'video source', evidence: 'Measured',
      declared_type: 'video/mp4',
      intrinsic: { width: 1280, height: 720 },
      rendered: { width: 640, height: 360 }, visibility: 'visible' },
    { id: 'asset-7', type: 'image', kind: 'poster',
      url: 'https://example.invalid/assets/demo-poster.jpg',
      context: 'video-poster', usage: 'video poster',
      evidence: 'Source', visibility: 'visible' },
    { id: 'asset-8', type: 'image', kind: 'background',
      url: 'https://example.invalid/assets/texture.png',
      context: 'background', usage: 'background image',
      evidence: 'Measured', visibility: 'visible' },
    { id: 'asset-9', type: 'image', kind: 'background',
      url: 'https://example.invalid/assets/sparkle.png',
      context: 'pseudo-before-background',
      usage: '::before background of cmp-hero-root',
      component_id: 'cmp-hero-root', pseudo: 'before',
      evidence: 'Measured', visibility: 'visible' },
    { id: 'asset-10', type: 'svg-inline', kind: 'svg', url: '',
      context: 'inline-svg',
      usage: 'inline SVG markup withheld (over 2000 chars); ' +
        'referenced as an asset for Phase 5',
      component_id: 'cmp-diagram', evidence: 'Source',
      intrinsic: { width: 800, height: 400 },
      rendered: { width: 400, height: 200 }, visibility: 'visible' },
    { id: 'asset-11', type: 'font', family: 'Fixture Sans',
      evidence: 'Measured' },
    { id: 'asset-12', type: 'font-file', kind: 'font',
      url: 'https://example.invalid/fonts/fixture-sans.woff2',
      context: 'font-face', usage: '@font-face source for Fixture Sans',
      font_family: 'Fixture Sans', font_weight: '400',
      font_style: 'normal', host_class: 'self-hosted',
      evidence: 'Source' },
    { id: 'asset-13', type: 'font-file', kind: 'font',
      url: 'https://fonts.gstatic.com/s/fixturesans/v1/fixture.woff2',
      context: 'font-face', usage: '@font-face source for Hosted Sans',
      font_family: 'Hosted Sans', font_weight: '700',
      font_style: 'normal', host_class: 'google-fonts',
      evidence: 'Source' },
    { id: 'asset-14', type: 'font-file', kind: 'font',
      url: 'data:font/woff2', context: 'font-face-embedded',
      usage: 'embedded @font-face source for Embedded Sans',
      font_family: 'Embedded Sans', font_weight: '400',
      font_style: 'italic', embedded: true,
      host_class: 'embedded-data', evidence: 'Source' },
    { id: 'asset-15', type: 'font-file', kind: 'font',
      url: 'https://example.invalid/fonts/fixture-icons.woff',
      context: 'font-face', usage: '@font-face source for Fixture Icons',
      font_family: 'Fixture Icons', font_weight: '400',
      font_style: 'normal', host_class: 'icon-font',
      evidence: 'Source' },
    { id: 'asset-16', type: 'icon', kind: 'icon',
      url: '/favicon-32.png', context: 'favicon',
      usage: 'favicon (link rel=icon)', sizes: '32x32',
      declared_type: 'image/png', evidence: 'Source' },
    { id: 'asset-17', type: 'icon', kind: 'icon',
      url: '/apple-touch-icon.png', context: 'apple-touch-icon',
      usage: 'touch icon (link rel=apple-touch-icon)',
      sizes: '180x180', declared_type: 'image/png',
      evidence: 'Source' },
    { id: 'asset-18', type: 'image', kind: 'image',
      url: 'https://example.invalid/assets/og-share.jpg',
      context: 'og-image', usage: 'Open Graph image (og:image)',
      stripped_parameters: ['token'], evidence: 'Source' },
    { id: 'asset-19', type: 'image', kind: 'image',
      url: 'https://example.invalid/assets/twitter-share.jpg',
      context: 'twitter-image',
      usage: 'Twitter card image (twitter:image)',
      evidence: 'Source' },
    { id: 'asset-20', type: 'image', kind: 'image',
      url: 'https://example.invalid/assets/hero-1200.jpg',
      context: 'preload-image',
      usage: 'preloaded image (link rel=preload as=image)',
      evidence: 'Source' },
    { id: 'asset-21', type: 'svg-sprite', kind: 'svg',
      url: '/assets/sprite.svg#check', context: 'svg-use',
      usage: 'external SVG sprite reference (<use>)',
      component_id: 'cmp-check-icon', evidence: 'Source',
      rendered: { width: 24, height: 24 }, visibility: 'visible' },
    { id: 'asset-22', type: 'image', kind: 'icon',
      url: 'https://example.invalid/assets/mask-shape.png',
      context: 'mask-image', usage: 'mask image',
      component_id: 'cmp-masked', evidence: 'Measured',
      visibility: 'visible' },
    { id: 'asset-23', type: 'image', kind: 'background',
      url: 'https://example.invalid/assets/border-frame.png',
      context: 'border-image', usage: 'border image',
      component_id: 'cmp-framed', evidence: 'Measured',
      visibility: 'visible' },
    { id: 'asset-24', type: 'image', kind: 'icon',
      url: 'https://example.invalid/assets/bullet.png',
      context: 'list-style-image', usage: 'list marker image',
      component_id: 'cmp-list', evidence: 'Measured',
      visibility: 'visible' },
    { id: 'asset-25', type: 'image', kind: 'icon',
      url: 'https://example.invalid/assets/cursor.cur',
      context: 'cursor', usage: 'custom cursor image',
      component_id: 'cmp-cursor-zone', evidence: 'Measured',
      visibility: 'visible' },
    { id: 'asset-26', type: 'image', kind: 'image',
      url: 'https://example.invalid/assets/go-button.png',
      alt: 'Go', alt_present: true, context: 'image-input',
      usage: 'image input source', component_id: 'cmp-go',
      evidence: 'Source',
      rendered: { width: 80, height: 32 }, visibility: 'visible' },
    { id: 'asset-27', type: 'embed', kind: 'embed',
      url: 'https://example.invalid/assets/brochure.pdf',
      context: 'object', usage: 'object media source',
      component_id: 'cmp-brochure', declared_type: 'application/pdf',
      evidence: 'Source', visibility: 'visible' },
    { id: 'asset-28', type: 'embed', kind: 'embed',
      url: 'https://player.example.invalid/embed/42',
      context: 'iframe', usage: 'iframe embed source (record-only)',
      component_id: 'cmp-player', evidence: 'Source',
      rendered: { width: 560, height: 315 }, visibility: 'visible' },
    { id: 'asset-29', type: 'image', kind: 'image',
      url: 'https://cdn.example.invalid/photos/team.jpg',
      alt: 'Team photo', alt_present: true, usage: 'image source',
      evidence: 'Measured',
      intrinsic: { width: 1600, height: 900 },
      rendered: { width: 800, height: 450 }, visibility: 'visible' },
    { id: 'asset-30', type: 'image', kind: 'image',
      url: 'data:image/png', alt: 'Inline badge', alt_present: true,
      usage: 'image source', evidence: 'Measured',
      intrinsic: { width: 64, height: 64 },
      rendered: { width: 32, height: 32 }, visibility: 'visible' },
    { id: 'asset-31', type: 'image', kind: 'background', url: '',
      context: 'background-gradient',
      usage: 'CSS gradient background (generated, no file)',
      css_value: 'linear-gradient(90deg, rgb(37, 99, 235), ' +
        'rgb(16, 185, 129))',
      component_id: 'cmp-hero-root', evidence: 'Measured',
      visibility: 'visible' },
    { id: 'asset-32', type: 'image', kind: 'image',
      url: 'https://tracker.example.invalid/pixel.gif',
      alt: '', alt_present: true, usage: 'image source',
      evidence: 'Measured',
      intrinsic: { width: 1, height: 1 },
      rendered: { width: 1, height: 1 }, visibility: 'visible' },
    { id: 'asset-33', type: 'image', kind: 'image',
      url: 'https://example.invalid/assets/zero-spacer.gif',
      alt: '', alt_present: true, context: 'hidden-image',
      component_id: 'cmp-hero-root',
      usage: 'hidden image source', evidence: 'Source',
      intrinsic: { width: 1, height: 1 },
      rendered: { width: 0, height: 0 }, visibility: 'zero-size' },
    { id: 'asset-34', type: 'image', kind: 'image',
      url: 'https://example.invalid/assets/menu-promo.jpg',
      alt: 'Menu promotion', alt_present: true,
      context: 'hidden-image', usage: 'hidden image source',
      component_id: 'cmp-header-root',
      evidence: 'Source',
      intrinsic: { width: 600, height: 400 },
      rendered: { width: 0, height: 0 },
      visibility: 'display-none' },
    { id: 'asset-35', type: 'image', kind: 'image',
      url: 'https://example.invalid/assets/query-variant.jpg?w=800',
      alt: 'Query variant', alt_present: true,
      usage: 'image source', evidence: 'Measured',
      intrinsic: { width: 800, height: 500 },
      rendered: { width: 400, height: 250 }, visibility: 'visible' },
    { id: 'asset-36', type: 'image', kind: 'image',
      url: 'https://example.invalid/assets/query-variant.jpg?w=1600',
      alt: 'Query variant', alt_present: true,
      usage: 'image source', evidence: 'Measured',
      intrinsic: { width: 1600, height: 1000 },
      rendered: { width: 400, height: 250 }, visibility: 'visible' },
    { id: 'asset-37', type: 'image', kind: 'image',
      url: 'https://example.invalid/assets/extensionless',
      alt: 'Extensionless image', alt_present: true,
      usage: 'image source', evidence: 'Measured',
      intrinsic: { width: 300, height: 200 },
      rendered: { width: 300, height: 200 }, visibility: 'visible' },
    { id: 'asset-38', type: 'image', kind: 'image',
      url: 'https://example.invalid/assets/misleading.jpg',
      alt: 'Declared webp, jpg extension', alt_present: true,
      context: 'picture-source', usage: 'picture source candidate',
      descriptor: '900w', declared_type: 'image/webp',
      evidence: 'Source', visibility: 'visible' }
  ];
}

function fabricatedAssetBlueprint() {
  var headerRoot = comp('cmp-header-root', {
    type: 'header', tag: 'header',
    bbox: { x: 0, y: 0, width: 1280, height: 72 },
    children: [
      comp('cmp-logo', {
        type: 'image', tag: 'img', alt: 'Fixture Co logo',
        src: '/assets/logo.svg',
        bbox: { x: 24, y: 16, width: 160, height: 40 },
        asset_refs: ['asset-1'],
        media: {
          kind: 'image', src: '/assets/logo.svg',
          current_src: 'https://example.invalid/assets/logo.svg',
          srcset_candidates: [], sizes: '', picture_sources: [],
          loading: '', intrinsic: { width: 480, height: 120 },
          rendered: { width: 160, height: 40 }
        }
      })
    ]
  });

  var heroRoot = comp('cmp-hero-root', {
    type: 'hero', tag: 'section', text: '',
    bbox: { x: 0, y: 72, width: 1280, height: 700 },
    asset_refs: ['asset-8', 'asset-9', 'asset-31'],
    pseudo: {
      before: {
        classification: 'decorative-layer',
        asset_refs: ['asset-9']
      }
    },
    children: [
      comp('cmp-hero-img', {
        type: 'image', tag: 'img', alt: 'Hero product photo',
        src: 'https://example.invalid/assets/hero-1200.jpg',
        bbox: { x: 24, y: 120, width: 900, height: 600 },
        asset_refs: ['asset-2', 'asset-3', 'asset-4', 'asset-5'],
        media: {
          kind: 'image',
          src: 'https://example.invalid/assets/hero-1200.jpg',
          current_src: 'https://example.invalid/assets/hero-1200.jpg',
          srcset_candidates: [
            { url: 'https://example.invalid/assets/hero-600.jpg',
              descriptor: '600w' },
            { url: 'https://example.invalid/assets/hero-1200.jpg',
              descriptor: '1200w' }
          ],
          sizes: '(max-width: 700px) 100vw, 900px',
          picture_sources: [{
            srcset: 'https://example.invalid/assets/hero-mobile.webp 700w',
            candidates: [{
              url: 'https://example.invalid/assets/hero-mobile.webp',
              descriptor: '700w'
            }],
            sizes: '100vw', type: 'image/webp',
            media: '(max-width: 700px)'
          }],
          loading: 'eager',
          intrinsic: { width: 1200, height: 800 },
          rendered: { width: 900, height: 600 }
        }
      }),
      comp('cmp-video', {
        type: 'video', tag: 'video',
        src: 'https://example.invalid/assets/demo.mp4',
        poster: 'https://example.invalid/assets/demo-poster.jpg',
        bbox: { x: 24, y: 740, width: 640, height: 360 },
        asset_refs: ['asset-6', 'asset-7'],
        media: {
          kind: 'video',
          src: 'https://example.invalid/assets/demo.mp4',
          current_src: 'https://example.invalid/assets/demo.mp4',
          sources: [{
            src: 'https://example.invalid/assets/demo.mp4',
            type: 'video/mp4'
          }],
          poster: 'https://example.invalid/assets/demo-poster.jpg',
          preload: 'metadata', controls: true, autoplay: false,
          loop: false, muted: false, plays_inline: true,
          intrinsic: { width: 1280, height: 720 },
          rendered: { width: 640, height: 360 }
        }
      }),
      comp('cmp-check-icon', {
        type: 'icon', tag: 'svg',
        bbox: { x: 24, y: 1120, width: 24, height: 24 },
        asset_refs: ['asset-21'],
        media: {
          kind: 'svg', view_box: '0 0 24 24',
          intrinsic: { width: 24, height: 24 },
          rendered: { width: 24, height: 24 },
          svg_role: 'icon', svg_role_basis: 'icon-size rendered box',
          markup_status: 'recorded', markup_bytes: 120,
          markup: '<svg viewBox="0 0 24 24">' +
            '<use href="/assets/sprite.svg#check"/></svg>'
        }
      }),
      comp('cmp-diagram', {
        type: 'image', tag: 'svg',
        bbox: { x: 24, y: 1160, width: 400, height: 200 },
        asset_refs: ['asset-10'],
        media: {
          kind: 'svg', view_box: '0 0 800 400',
          intrinsic: { width: 800, height: 400 },
          rendered: { width: 400, height: 200 },
          svg_role: 'image',
          svg_role_basis: 'inline svg with no icon/logo signal',
          markup_status: 'asset-reference', markup_bytes: 4200
        }
      }),
      comp('cmp-masked', { asset_refs: ['asset-22'] }),
      comp('cmp-framed', { asset_refs: ['asset-23'] }),
      comp('cmp-list', { type: 'list', tag: 'ul',
        asset_refs: ['asset-24'] }),
      comp('cmp-cursor-zone', { asset_refs: ['asset-25'] }),
      comp('cmp-go', {
        type: 'button', tag: 'input', alt: 'Go',
        bbox: { x: 24, y: 1400, width: 80, height: 32 },
        asset_refs: ['asset-26']
      }),
      comp('cmp-brochure', {
        type: 'embed', tag: 'object',
        bbox: { x: 24, y: 1460, width: 400, height: 300 },
        asset_refs: ['asset-27']
      }),
      comp('cmp-player', {
        type: 'embed', tag: 'iframe',
        bbox: { x: 24, y: 1800, width: 560, height: 315 },
        asset_refs: ['asset-28'],
        media: {
          kind: 'iframe',
          src: 'https://player.example.invalid/embed/42',
          title: 'Fabricated player', loading: 'lazy',
          rendered: { width: 560, height: 315 },
          same_origin: false, origin_class: 'cross-origin',
          interior: 'Not Detected', traversal: 'record-only',
          srcdoc_present: false
        }
      }),
      comp('cmp-team', {
        type: 'image', tag: 'img', alt: 'Team photo',
        src: 'https://cdn.example.invalid/photos/team.jpg',
        bbox: { x: 24, y: 2140, width: 800, height: 450 },
        asset_refs: ['asset-29'],
        media: {
          kind: 'image',
          src: 'https://cdn.example.invalid/photos/team.jpg',
          current_src: 'https://cdn.example.invalid/photos/team.jpg',
          srcset_candidates: [], sizes: '', picture_sources: [],
          loading: 'lazy', intrinsic: { width: 1600, height: 900 },
          rendered: { width: 800, height: 450 }
        }
      }),
      comp('cmp-badge', {
        type: 'image', tag: 'img', alt: 'Inline badge',
        src: 'data:image/png',
        bbox: { x: 24, y: 2620, width: 32, height: 32 },
        asset_refs: ['asset-30'],
        media: {
          kind: 'image', src: 'data:image/png',
          current_src: 'data:image/png', srcset_candidates: [],
          sizes: '', picture_sources: [], loading: '',
          intrinsic: { width: 64, height: 64 },
          rendered: { width: 32, height: 32 }
        }
      }),
      comp('cmp-tracker', {
        type: 'image', tag: 'img', alt: '',
        src: 'https://tracker.example.invalid/pixel.gif',
        bbox: { x: 0, y: 2660, width: 1, height: 1 },
        asset_refs: ['asset-32'],
        media: {
          kind: 'image',
          src: 'https://tracker.example.invalid/pixel.gif',
          current_src: 'https://tracker.example.invalid/pixel.gif',
          srcset_candidates: [], sizes: '', picture_sources: [],
          loading: '', intrinsic: { width: 1, height: 1 },
          rendered: { width: 1, height: 1 }
        }
      }),
      comp('cmp-query-a', {
        type: 'image', tag: 'img', alt: 'Query variant',
        src: 'https://example.invalid/assets/query-variant.jpg?w=800',
        asset_refs: ['asset-35']
      }),
      comp('cmp-query-b', {
        type: 'image', tag: 'img', alt: 'Query variant',
        src: 'https://example.invalid/assets/query-variant.jpg?w=1600',
        asset_refs: ['asset-36']
      }),
      comp('cmp-extensionless', {
        type: 'image', tag: 'img', alt: 'Extensionless image',
        src: 'https://example.invalid/assets/extensionless',
        asset_refs: ['asset-37']
      }),
      comp('cmp-misleading', {
        type: 'image', tag: 'img',
        alt: 'Declared webp, jpg extension',
        asset_refs: ['asset-38']
      })
    ]
  });

  var footerRoot = comp('cmp-footer-root', {
    type: 'footer', tag: 'footer',
    bbox: { x: 0, y: 3000, width: 1280, height: 200 },
    children: [
      comp('cmp-footer-logo', {
        type: 'image', tag: 'img', alt: 'Fixture Co logo',
        src: '/assets/logo.svg',
        bbox: { x: 24, y: 3030, width: 120, height: 30 },
        asset_refs: ['asset-1'],
        media: {
          kind: 'image', src: '/assets/logo.svg',
          current_src: 'https://example.invalid/assets/logo.svg',
          srcset_candidates: [], sizes: '', picture_sources: [],
          loading: '', intrinsic: { width: 480, height: 120 },
          rendered: { width: 120, height: 30 }
        }
      })
    ]
  });

  return {
    schema_version: '1.0',
    capture_id: 'pf-fabricated-asset-harness',
    capture_status: 'complete',
    source: { url: SOURCE_URL, title: 'Fabricated asset page' },
    viewports: [{ name: 'desktop', width: 1280, height: 800 }],
    design_tokens: { colors: [], typography: [], spacing: [] },
    assets: flatAssets(),
    header: section('sec-header', 'header', 'Header', headerRoot),
    footer: section('sec-footer', 'footer', 'Footer', footerRoot),
    pages: [{
      source_path: '/shop/landing',
      sections: [section('sec-hero', 'hero', 'Hero section', heroRoot)]
    }],
    fonts: {
      status: 'partial',
      evidence: 'Measured',
      families: [{
        family: 'Fixture Sans', weights: ['400'], styles: ['normal'],
        count: 12, occurrences: ['cmp-hero-root'],
        fallback_stacks: ['Fixture Sans, sans-serif'],
        source: { classification: 'self-hosted', evidence: 'Source',
          basis: '@font-face source is same-origin with the page' },
        evidence: 'Measured'
      }],
      declared: [
        { family: 'Fixture Sans', weight: '400', style: 'normal',
          src_urls: ['https://example.invalid/fonts/fixture-sans.woff2'],
          src_embedded: false, evidence: 'Source' },
        { family: 'Hosted Sans', weight: '700', style: 'normal',
          src_urls: [
            'https://fonts.gstatic.com/s/fixturesans/v1/fixture.woff2'],
          src_embedded: false, evidence: 'Source' },
        { family: 'Embedded Sans', weight: '400', style: 'italic',
          src_urls: [], src_embedded: true, evidence: 'Source' },
        { family: 'Fixture Icons', weight: '400', style: 'normal',
          src_urls: ['https://example.invalid/fonts/fixture-icons.woff'],
          src_embedded: false, evidence: 'Source' }
      ],
      stylesheet_links: [],
      document_fonts: { available: true, loaded: [] },
      inaccessible_stylesheets: 1,
      redacted_src_count: 0,
      note: 'Fabricated font inventory; no font file was fetched.'
    },
    /* Phase 4 handoff (Group G consumes these later; Batch 1 only
     * carries them so the harness shape is complete). */
    css_translations: {
      status: 'recorded', kind: 'derived', evidence: 'Inferred',
      confidence: 'Medium', reason: 'Fabricated translation record.',
      pack_version: null, translation_count: 1,
      summary: {},
      translations: [{
        id: 'css-tr-1', decision_ref: 'dec-1',
        component_ref: 'cmp-hero-root',
        gap_kind: 'background-pattern',
        limitation: 'Fabricated gap.',
        status: 'emitted', confidence: 'Medium',
        properties: ['background-image'],
        selector: { text: 'selector' },
        validation: { syntax: 'valid' },
        custom_css_gate: { state: 'available' },
        placement: { target_name: 'Hero section container',
          paste_location: 'container Advanced > Custom CSS',
          hierarchy_path: 'Hero section > container' },
        sanitization: {
          verdicts: [],
          url_labels: [
            { url: '/assets/texture.png',
              origin_class: 'relative',
              origin: null,
              label: 'relative asset reference',
              asset_reference: 'phase-5-asset-library',
              stripped_parameters: [] },
            { url: 'https://unknown.example.invalid/pattern.png',
              origin_class: 'unknown-origin', origin: null,
              label: 'unknown-origin asset reference',
              asset_reference: 'phase-5-asset-library',
              stripped_parameters: ['signature'] }
          ]
        },
        css: 'selector { background-image: ' +
          'url("/assets/texture.png"); }'
      }]
    },
    capture_record: {
      status: 'complete', partial: false, cancelled_phase: null,
      target: null, scroll: null,
      caps: {
        elements: { limit: 5000, hit: false, count: 0 },
        depth: { limit: 14, hit: false, count: 0 },
        text: { limit: 500, hit: false, count: 0 },
        class_names: { limit: 12, hit: false, count: 0 },
        assets: { limit: 500, hit: false, count: 0 }
      },
      hidden_elements: [],
      hidden_elements_total: 0,
      hidden_inventory_truncated: false,
      excluded_pixelforge_ui_count: 0,
      asset_discovery: {
        status: 'partial', evidence: 'Measured',
        total_discovered: 38, truncated_count: 0,
        cap: { limit: 500, hit: false },
        counts_by_kind: { image: 20, video: 1, poster: 1,
          background: 4, svg: 2, font: 4, icon: 5, embed: 2 },
        not_detected: [
          { kind: 'cross-origin-stylesheet-assets',
            evidence: 'Not Detected', count: 1,
            reason: 'One cross-origin stylesheet refused cssRules ' +
              'access; background and font assets declared only ' +
              'there could not be inspected and were not fetched.' },
          { kind: 'possible-closed-shadow-assets',
            evidence: 'Not Detected', count: 1,
            reason: 'A custom element may hold closed shadow ' +
              'content; assets inside it, if any, are unreadable ' +
              'from outside.' }
        ],
        note: 'Discovery reads attributes and computed styles only; ' +
          'no asset file was fetched.'
      },
      privacy: { form_values: 'never-read',
        url_params_stripped_count: 1,
        url_param_names_stripped: ['token'] }
    },
    limitations: []
  };
}

/* Small named cases for focused unit tests, each a fresh Blueprint
 * so a test can mutate it without leaking into the next. */
function assetCase(name) {
  var bp = fabricatedAssetBlueprint();
  if (name === 'empty') {
    bp.assets = [];
    bp.header = null;
    bp.footer = null;
    bp.pages = [{ source_path: '/', sections: [] }];
    bp.fonts.declared = [];
    delete bp.css_translations;
    delete bp.capture_record.asset_discovery;
    return bp;
  }
  if (name === 'dangling-ref') {
    bp.pages[0].sections[0].root.children[0].asset_refs =
      ['asset-999'];
    return bp;
  }
  if (name === 'cap') {
    bp.capture_record.asset_discovery.cap =
      { limit: 5, hit: true };
    bp.capture_record.asset_discovery.truncated_count = 33;
    bp.capture_record.asset_discovery.status = 'partial';
    return bp;
  }
  throw new Error('asset-harness: unknown case "' + name + '"');
}

module.exports = {
  SOURCE_URL: SOURCE_URL,
  flatAssets: flatAssets,
  fabricatedAssetBlueprint: fabricatedAssetBlueprint,
  assetCase: assetCase
};

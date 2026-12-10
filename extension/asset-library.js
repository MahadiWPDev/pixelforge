/*
 * PixelForge Asset Library core (Phase 5 Groups B-L, Batches 1-3).
 *
 * Pure module: normalization of captured asset discovery (the flat
 * `blueprint.assets` list from content/capture.js, component media
 * records, the declared @font-face inventory, and Phase 4 labelled
 * CSS `url()` references) into one record per deduplicated asset,
 * with variants, usage locations, dimension and format evidence,
 * tracking/hidden exclusion with reasons, a discovery cap with
 * recorded truncation, classification with a named basis,
 * provenance and licence honesty, the download status model and
 * its recorded transitions, Elementor destination instructions,
 * the JSON/CSV asset manifest, reference resolution checks, and
 * Blueprint asset validation for the store and service worker.
 *
 * Safety contract (Phase 5 hard rules): nothing here downloads,
 * fetches or inspects an asset file; there is no DOM, network or
 * storage access in this core. URLs arrive already cleaned by the
 * capture privacy policy (token-bearing parameters stripped); this
 * module re-checks them on validation and never reintroduces a
 * stripped parameter. File size stays null until a later
 * user-triggered download actually measures it. A licence is
 * never claimed: the licence note stays "unknown - confirm
 * authorization" unless the page itself declares licence text,
 * which is then recorded as Source evidence, not as a right.
 * Download outcomes are only recorded through
 * recordDownloadOutcome, which the Group I download
 * orchestration calls after an explicit user-triggered attempt
 * over injected request/save seams; discovery alone never
 * produces downloadable or downloaded, and this core itself
 * still requests nothing.
 *
 * Loaded after privacy.js and before mapper.js in popup.html, the
 * service-worker imports and the prompt-stack injection list. In
 * Node it is required directly, and mapper.js / capture-store.js
 * fall back to requiring it when the global is absent. Locally
 * verified only (LV); nothing here is Chrome-verified.
 */
(function (root) {
  'use strict';

  var privacy = null;
  if (root && root.PixelForgePrivacy) {
    privacy = root.PixelForgePrivacy;
  } else if (typeof require === 'function' &&
      typeof module !== 'undefined' && module && module.exports) {
    try { privacy = require('./privacy.js'); } catch (e) { privacy = null; }
  }

  var KINDS = ['image', 'video', 'svg', 'font', 'icon', 'background',
    'poster', 'embed'];
  var CLASSIFICATIONS = ['foreground', 'background', 'logo',
    'favicon', 'poster', 'icon', 'font', 'decoration',
    'unclassified'];
  var DOWNLOAD_STATUSES = ['downloadable', 'downloaded',
    'restricted', 'missing', 'generated_css', 'inline_vector',
    'external_embed', 'not_verified'];
  var EVIDENCE_LABELS = ['Source', 'Measured', 'Inferred',
    'Not Detected'];
  var CONFIDENCE_LEVELS = ['High', 'Medium', 'Low', 'Not Detected'];
  var MAX_ASSETS = 500;
  var LICENCE_NOTE = 'unknown - confirm authorization';
  var MANIFEST_VERSION = '1.0';
  /* Widget slugs this module may name as a rebuild destination
   * (Group F). Every slug is a classic whitelist widget; the HTML
   * widget is banned and never appears here. When the caller
   * supplies the pack whitelist (mapper does), each named widget
   * is validated against it on the record. */
  var DESTINATION_WIDGETS = ['image', 'video', 'icon', 'button',
    'theme-site-logo'];
  var DESTINATION_WIDGET_TITLES = {
    image: 'Image', video: 'Video', icon: 'Icon',
    button: 'Button', 'theme-site-logo': 'Site Logo'
  };
  /* Third-party host categories (Group E2). Matching is by host
   * suffix or first label only; it flags where a file is served
   * from, never who owns the rights to it. */
  var STOCK_HOST_SUFFIXES = ['unsplash.com', 'pexels.com',
    'pixabay.com', 'shutterstock.com', 'gettyimages.com',
    'istockphoto.com', 'adobestock.com', 'depositphotos.com',
    'dreamstime.com', '123rf.com', 'alamy.com'];
  var CDN_HOST_SUFFIXES = ['cloudfront.net', 'akamaihd.net',
    'akamaized.net', 'fastly.net', 'cloudinary.com', 'imgix.net',
    'imagekit.io', 'googleusercontent.com', 'gstatic.com',
    'wp.com', 'cdninstagram.com', 'fbcdn.net'];
  var EMBED_HOST_SUFFIXES = ['youtube.com', 'youtube-nocookie.com',
    'youtu.be', 'vimeo.com', 'player.vimeo.com'];
  var MANIFEST_CSV_COLUMNS = ['asset_id', 'kind',
    'classification', 'source_url', 'resolved_url', 'file_type',
    'mime_type', 'intrinsic_width', 'intrinsic_height',
    'rendered_width', 'rendered_height', 'file_size', 'alt',
    'used_in', 'download_status', 'origin_class', 'host',
    'hotlink_risk', 'licence_note', 'suggested_widget',
    'suggested_control', 'destination_instruction', 'variants',
    'stripped_parameters', 'possibly_expired',
    'translation_refs', 'evidence', 'confidence'];

  /* Extension to MIME, for format-from-extension inference only.
   * The basis is always named; a declared type (Source) wins over
   * the extension when they disagree. */
  var EXTENSION_MIME = {
    jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png',
    gif: 'image/gif', webp: 'image/webp', avif: 'image/avif',
    svg: 'image/svg+xml', ico: 'image/x-icon', bmp: 'image/bmp',
    tif: 'image/tiff', tiff: 'image/tiff', cur: 'image/x-icon',
    mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime',
    ogv: 'video/ogg', m4v: 'video/mp4',
    woff2: 'font/woff2', woff: 'font/woff', ttf: 'font/ttf',
    otf: 'font/otf', eot: 'application/vnd.ms-fontobject',
    pdf: 'application/pdf'
  };
  var MIME_FILE_TYPE = {
    'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif',
    'image/webp': 'webp', 'image/avif': 'avif',
    'image/svg+xml': 'svg', 'image/x-icon': 'ico',
    'image/vnd.microsoft.icon': 'ico', 'image/bmp': 'bmp',
    'image/tiff': 'tiff', 'video/mp4': 'mp4',
    'video/webm': 'webm', 'video/quicktime': 'mov',
    'video/ogg': 'ogv', 'font/woff2': 'woff2', 'font/woff': 'woff',
    'font/ttf': 'ttf', 'font/otf': 'otf',
    'application/vnd.ms-fontobject': 'eot',
    'application/pdf': 'pdf'
  };
  var ICON_FONT_FAMILIES = [
    'font awesome', 'fontawesome', 'material icons',
    'material symbols', 'glyphicons', 'ionicons', 'themify',
    'feather', 'remixicon', 'bootstrap-icons', 'dashicons',
    'eicons'
  ];
  /* When one URL is used in several kinds, the most specific kind
   * names the record; every usage keeps its own context, and the
   * other kinds are listed in details.also_kinds. */
  var KIND_PRECEDENCE = { font: 8, video: 7, embed: 6, icon: 5,
    poster: 4, svg: 3, background: 2, image: 1 };

  function str(v) { return v === undefined || v === null ? '' : String(v); }
  function trim(v) { return str(v).replace(/^\s+|\s+$/g, ''); }
  function isObj(v) {
    return !!v && typeof v === 'object' && !Array.isArray(v);
  }
  function arr(v) { return Array.isArray(v) ? v : []; }
  function numOrNull(v) {
    return typeof v === 'number' && isFinite(v) ? v : null;
  }
  function dimsOf(v) {
    if (!isObj(v)) return null;
    var w = numOrNull(v.width);
    var h = numOrNull(v.height);
    if (w === null && h === null) return null;
    return { width: w, height: h };
  }
  function uniquePush(list, value) {
    if (value && list.indexOf(value) === -1) list.push(value);
  }

  function parseUrl(url, base) {
    try {
      return new URL(url, base || 'http://pixelforge.invalid/');
    } catch (e) { return null; }
  }
  function extensionOf(url) {
    var clean = str(url).split(/[?#]/)[0];
    var match = clean.match(/\.([a-z0-9]{2,5})$/i);
    return match ? match[1].toLowerCase() : '';
  }
  function isDataUrl(url) { return /^data:/i.test(str(url)); }
  function dataMime(url) {
    var match = str(url).match(/^data:([^;,]+)/i);
    return match ? match[1].toLowerCase() : '';
  }

  function kindFor(entry) {
    var context = str(entry.context);
    if (entry.kind && KINDS.indexOf(entry.kind) !== -1 &&
        context !== 'srcset' && context !== 'picture-source') {
      return entry.kind;
    }
    if (/favicon|touch-icon|mask-icon|shortcut-icon/.test(context)) {
      return 'icon';
    }
    if (context === 'video-poster') return 'poster';
    if (context === 'background' || context === 'border-image' ||
        context === 'background-gradient' ||
        /^pseudo-(before|after)-background$/.test(context)) {
      return 'background';
    }
    if (context === 'mask-image' || context === 'list-style-image' ||
        context === 'cursor') {
      return 'icon';
    }
    if (context === 'svg-use' || context === 'inline-svg') return 'svg';
    if (context === 'font-face' || context === 'font-face-embedded') {
      return 'font';
    }
    if (context === 'object' || context === 'embed' ||
        context === 'iframe') {
      return 'embed';
    }
    var type = str(entry.type);
    if (type === 'video') return 'video';
    if (type === 'svg-inline' || type === 'svg-sprite') return 'svg';
    if (type === 'font-file' || type === 'font') return 'font';
    if (type === 'icon') return 'icon';
    if (type === 'embed') return 'embed';
    return 'image';
  }

  function hostClassForFont(url, family, embedded) {
    if (embedded || isDataUrl(url)) return 'embedded-data';
    var parsed = parseUrl(url);
    var host = parsed ? parsed.hostname.toLowerCase() : '';
    if (host === 'fonts.gstatic.com' ||
        host === 'fonts.googleapis.com') {
      return 'google-fonts';
    }
    var lower = str(family).toLowerCase();
    for (var i = 0; i < ICON_FONT_FAMILIES.length; i++) {
      if (lower.indexOf(ICON_FONT_FAMILIES[i]) !== -1) {
        return 'icon-font';
      }
    }
    if (/\bicons?\b/.test(lower)) return 'icon-font';
    return null; /* origin class decides self-hosted/external later */
  }

  /* ---------------------------------------------------------------- */
  /* Component index: location and section for every component id.     */
  /* ---------------------------------------------------------------- */
  function indexComponents(blueprint) {
    var byId = {};
    var sections = [];
    function addSection(section, location) {
      if (!isObj(section) || !isObj(section.root)) return;
      var name = section.suggested_name ||
        (location === 'header' ? 'Header'
          : location === 'footer' ? 'Footer' : null);
      sections.push({ section: section, location: location,
        name: name });
      (function walk(comp) {
        if (!isObj(comp)) return;
        if (comp.id && !byId[comp.id]) {
          byId[comp.id] = {
            comp: comp,
            location: location,
            section_id: section.id || null,
            section_name: name
          };
        }
        arr(comp.children).forEach(walk);
      })(section.root);
    }
    addSection(blueprint.header, 'header');
    arr(blueprint.pages).forEach(function (page) {
      arr(page && page.sections).forEach(function (section) {
        addSection(section, 'section');
      });
    });
    addSection(blueprint.footer, 'footer');
    return { byId: byId, sections: sections };
  }

  function usageFor(obs, index) {
    var located = obs.component_id ? index.byId[obs.component_id]
      : null;
    var usage = {
      location: located ? located.location
        : (obs.location_hint || 'unknown'),
      section_id: located ? located.section_id : null,
      section_name: located ? located.section_name
        : (obs.location_hint === 'page' ? 'Page (head/metadata)'
          : null),
      component_id: obs.component_id || null,
      usage: obs.usage || obs.context || obs.kind || 'asset',
      context: obs.context || '',
      pseudo: obs.pseudo || null,
      visibility: obs.visibility || null,
      translation_id: obs.css_translation
        ? obs.css_translation.translation_id : null,
      decision_ref: obs.css_translation
        ? obs.css_translation.decision_ref : null,
      hierarchy_path: obs.css_translation
        ? obs.css_translation.hierarchy_path : null
    };
    if (obs.rendered) {
      usage.rendered = { width: obs.rendered.width,
        height: obs.rendered.height };
    }
    if (!located && usage.location === 'unknown') {
      usage.basis = 'no component or section linkage was recorded ' +
        'at capture; location is honestly unknown';
    }
    return usage;
  }

  function usageKey(u) {
    /* Usage text is not part of identity: the flat list and the
     * component media record describe the same sighting in
     * different words and must merge into one usage. */
    return [u.location, u.section_id || '', u.component_id || '',
      u.context, u.pseudo || '', u.translation_id || ''].join('|');
  }

  /* ---------------------------------------------------------------- */
  /* Observation collection. An observation is one sighting of an     */
  /* asset (flat entry, component media, declared font). Variants     */
  /* (srcset/picture candidates) are observations flagged variant_of  */
  /* a component; they attach to that component primary record.       */
  /* ---------------------------------------------------------------- */
  function collectObservations(blueprint, index) {
    var observations = [];
    var fontFamiliesWithoutFile = [];
    var flatById = {};
    var refComponents = {}; /* flat id -> [component ids] */
    Object.keys(index.byId).forEach(function (id) {
      var comp = index.byId[id].comp;
      arr(comp.asset_refs).forEach(function (ref) {
        if (typeof ref !== 'string') return;
        refComponents[ref] = refComponents[ref] || [];
        uniquePush(refComponents[ref], id);
      });
      if (isObj(comp.pseudo)) {
        ['before', 'after'].forEach(function (which) {
          var pseudo = comp.pseudo[which];
          arr(pseudo && pseudo.asset_refs).forEach(function (ref) {
            if (typeof ref !== 'string') return;
            refComponents[ref] = refComponents[ref] || [];
            uniquePush(refComponents[ref], id);
          });
        });
      }
    });

    function push(obs) {
      obs.kind = obs.kind || kindFor(obs);
      observations.push(obs);
      return obs;
    }

    /* 1. Flat discovery list (or library records on a re-map).
     * Excluded records from a previous apply are carried too, so
     * re-mapping never resurrects or loses them. */
    var priorExcluded = blueprint.asset_library &&
        Array.isArray(blueprint.asset_library.excluded)
      ? blueprint.asset_library.excluded : [];
    arr(blueprint.assets).concat(priorExcluded)
      .forEach(function (entry) {
      if (!isObj(entry)) return;
      if (entry.asset_id && entry.kind &&
          'source_url' in entry) {
        /* Already a library record: carry its identity and any
         * recorded download/classification/destination so a re-map
         * never loses a user-triggered download outcome. */
        var details = isObj(entry.details) ? entry.details : {};
        var firstUsage = arr(entry.used_in)[0] || {};
        var carried = {
          flat_id: entry.asset_id,
          type: entry.kind,
          kind: entry.kind,
          url: entry.source_url || '',
          alt: entry.alt,
          alt_present: entry.alt !== null &&
            entry.alt !== undefined,
          context: arr(details.contexts)[0] || '',
          usage: 'asset library record (re-mapped)',
          component_id: firstUsage.component_id || null,
          evidence: entry.evidence && entry.evidence.label
            ? entry.evidence.label : 'Inferred',
          intrinsic: dimsOf(entry.intrinsic),
          rendered: dimsOf(entry.rendered),
          visibility: arr(details.visibility)[0] || null,
          declared_type: entry.mime_type &&
            entry.mime_type.evidence === 'Source'
            ? entry.mime_type.value : '',
          sizes: arr(details.sizes)[0] || '',
          css_value: details.css_value || '',
          font: arr(details.font_faces)[0] ? {
            family: details.font_faces[0].family,
            weight: details.font_faces[0].weight,
            style: details.font_faces[0].style,
            host_class: details.font_faces[0].host_class,
            embedded: details.font_faces[0].embedded === true
          } : null,
          embedded: arr(details.font_faces).some(function (f) {
            return f.embedded === true;
          }),
          svg_role: details.svg_role || null,
          markup_status: details.markup_status || null,
          markup_bytes: details.markup_bytes,
          stripped_parameters: arr(entry.stripped_parameters),
          all_contexts: arr(details.contexts),
          declared_licence: details.declared_licence ||
            (entry.provenance && entry.provenance.licence &&
              entry.provenance.licence.declared_text) || null,
          css_origin_class: details.css_origin_class || null,
          carried_record: entry,
          carried_usages: arr(entry.used_in),
          carried_variants: arr(entry.variants)
        };
        push(carried);
        flatById[entry.asset_id] = carried;
        return;
      }
      if (entry.type === 'font' && entry.family && !entry.url) {
        uniquePush(fontFamiliesWithoutFile, entry.family);
        return;
      }
      var componentIds = [];
      if (entry.component_id) componentIds.push(entry.component_id);
      arr(refComponents[entry.id]).forEach(function (id) {
        uniquePush(componentIds, id);
      });
      var isVariant = entry.context === 'srcset' ||
        entry.context === 'picture-source' ||
        entry.context === 'video-source';
      var obs = {
        flat_id: entry.id || null,
        type: entry.type || '',
        kind: kindFor(entry),
        url: entry.url || '',
        alt: entry.alt,
        alt_present: entry.alt_present === true ||
          (entry.alt_present === undefined &&
            entry.alt !== undefined),
        context: entry.context || '',
        usage: entry.usage || entry.context || entry.type || 'asset',
        component_id: componentIds[0] || null,
        component_ids: componentIds,
        pseudo: entry.pseudo || null,
        evidence: entry.evidence &&
            EVIDENCE_LABELS.indexOf(
              typeof entry.evidence === 'string'
                ? entry.evidence : entry.evidence.label) !== -1
          ? (typeof entry.evidence === 'string'
            ? entry.evidence : entry.evidence.label)
          : 'Source',
        intrinsic: dimsOf(entry.intrinsic),
        rendered: dimsOf(entry.rendered),
        visibility: entry.visibility || null,
        declared_type: entry.declared_type || '',
        sizes: entry.sizes || '',
        descriptor: entry.descriptor || '',
        media: entry.media || '',
        stripped_parameters: arr(entry.stripped_parameters),
        declared_licence: entry.licence_declared ||
          entry.declared_licence || null,
        css_value: entry.css_value || '',
        embedded: entry.embedded === true,
        font: entry.font_family ? {
          family: entry.font_family,
          weight: entry.font_weight || null,
          style: entry.font_style || null,
          host_class: entry.host_class || null,
          embedded: entry.embedded === true
        } : null,
        location_hint: /favicon|touch-icon|mask-icon|shortcut-icon|og-image|twitter-image|preload-image|font-face/
          .test(entry.context || '') ? 'page' : null,
        variant: isVariant,
        variant_kind: entry.context === 'video-source'
          ? 'video' : null,
        variant_component_id: isVariant
          ? (componentIds[0] || null) : null
      };
      push(obs);
      if (entry.id) flatById[entry.id] = obs;
    });

    /* 2. Component media records: dimensions, variants, poster,
     * inline SVG and embed sightings the flat list may lack (old
     * Blueprints) or enrich (current ones). */
    Object.keys(index.byId).forEach(function (id) {
      var comp = index.byId[id].comp;
      var media = isObj(comp.media) ? comp.media : null;
      if (media && media.kind === 'image') {
        var primaryUrl = media.current_src || media.src ||
          comp.src || '';
        if (primaryUrl) {
          push({
            type: 'image', kind: 'image', url: primaryUrl,
            alt: comp.alt, alt_present: comp.alt !== undefined,
            context: '', usage: 'image source',
            component_id: id, evidence: media.current_src
              ? 'Measured' : 'Source',
            intrinsic: dimsOf(media.intrinsic),
            rendered: dimsOf(media.rendered),
            visibility: 'visible', primary_for: id
          });
        }
        arr(media.srcset_candidates).forEach(function (cand) {
          if (!cand || !cand.url) return;
          push({
            type: 'image', kind: 'image', url: cand.url,
            alt: comp.alt, alt_present: comp.alt !== undefined,
            context: 'srcset', usage: 'srcset candidate',
            component_id: id, evidence: 'Source',
            descriptor: cand.descriptor || '',
            sizes: media.sizes || '', visibility: 'visible',
            variant: true, variant_component_id: id,
            current: cand.url === primaryUrl
          });
        });
        arr(media.picture_sources).forEach(function (source) {
          arr(source && source.candidates).forEach(function (cand) {
            if (!cand || !cand.url) return;
            push({
              type: 'image', kind: 'image', url: cand.url,
              alt: comp.alt, alt_present: comp.alt !== undefined,
              context: 'picture-source',
              usage: 'picture source candidate',
              component_id: id, evidence: 'Source',
              descriptor: cand.descriptor || '',
              sizes: source.sizes || '',
              declared_type: source.type || '',
              media: source.media || '', visibility: 'visible',
              variant: true, variant_component_id: id,
              current: cand.url === primaryUrl
            });
          });
        });
      }
      if (media && media.kind === 'video') {
        var videoUrl = media.current_src || media.src ||
          comp.src || '';
        var declared = '';
        arr(media.sources).forEach(function (source) {
          if (source && source.src === videoUrl && source.type) {
            declared = source.type;
          }
        });
        if (videoUrl) {
          push({
            type: 'video', kind: 'video', url: videoUrl,
            context: '', usage: 'video source', component_id: id,
            evidence: media.current_src ? 'Measured' : 'Source',
            declared_type: declared,
            intrinsic: dimsOf(media.intrinsic),
            rendered: dimsOf(media.rendered), visibility: 'visible'
          });
        }
        arr(media.sources).forEach(function (source) {
          if (!source || !source.src || source.src === videoUrl) {
            return;
          }
          push({
            type: 'video', kind: 'video', url: source.src,
            context: 'video-source',
            usage: 'alternate video source', component_id: id,
            evidence: 'Source', declared_type: source.type || '',
            rendered: dimsOf(media.rendered), visibility: 'visible',
            variant: true, variant_component_id: id,
            variant_kind: 'video'
          });
        });
        var poster = media.poster || comp.poster || '';
        if (poster) {
          push({
            type: 'image', kind: 'poster', url: poster,
            context: 'video-poster', usage: 'video poster',
            component_id: id, evidence: 'Source',
            rendered: dimsOf(media.rendered), visibility: 'visible'
          });
        }
      }
      if (media && media.kind === 'svg' &&
          media.markup_status !== 'recorded') {
        push({
          type: 'svg-inline', kind: 'svg', url: '',
          context: 'inline-svg',
          usage: 'inline SVG markup withheld; referenced as an asset',
          component_id: id, evidence: 'Source',
          intrinsic: dimsOf(media.intrinsic),
          rendered: dimsOf(media.rendered), visibility: 'visible',
          svg_role: media.svg_role || null,
          markup_status: media.markup_status || null,
          markup_bytes: numOrNull(media.markup_bytes)
        });
      } else if (media && media.kind === 'svg' &&
          !/<use[^>]+(?:href|xlink:href)=["'][^#"']/.test(
            media.markup || '')) {
        /* A recorded inline SVG that only references an external
         * sprite is covered by the sprite record (Group C2); a
         * self-contained inline SVG is its own inline_vector
         * record. */
        push({
          type: 'svg-inline', kind: 'svg', url: '',
          context: 'inline-svg',
          usage: 'inline SVG recorded on the component',
          component_id: id, evidence: 'Source',
          intrinsic: dimsOf(media.intrinsic),
          rendered: dimsOf(media.rendered), visibility: 'visible',
          svg_role: media.svg_role || null,
          markup_status: 'recorded',
          markup_bytes: numOrNull(media.markup_bytes)
        });
      }
      if (media && media.kind === 'iframe' && media.src) {
        push({
          type: 'embed', kind: 'embed', url: media.src,
          context: 'iframe',
          usage: 'iframe embed source (record-only)',
          component_id: id, evidence: 'Source',
          rendered: dimsOf(media.rendered), visibility: 'visible'
        });
      }
      /* Background layers recorded on the component. */
      var layers = comp.background && arr(comp.background.layers);
      (layers || []).forEach(function (layer) {
        if (!layer || !layer.url) return;
        push({
          type: 'image', kind: 'background', url: layer.url,
          context: 'background', usage: 'background image',
          component_id: id, evidence: 'Measured',
          rendered: dimsOf(comp.bbox), visibility: 'visible'
        });
      });
      if (isObj(comp.pseudo)) {
        ['before', 'after'].forEach(function (which) {
          var pseudo = comp.pseudo[which];
          var value = pseudo && pseudo.background_image;
          if (!value) return;
          var match = str(value).match(
            /url\(\s*["']?([^"')]+)["']?\s*\)/i);
          if (!match) return;
          push({
            type: 'image', kind: 'background', url: match[1],
            context: 'pseudo-' + which + '-background',
            usage: '::' + which + ' background of ' + id,
            component_id: id, pseudo: which,
            evidence: 'Measured', visibility: 'visible'
          });
        });
      }
    });

    /* 3. Declared @font-face inventory: file URLs become font
     * observations linked to family/weight/style; embedded data
     * fonts are recorded with no download offer (decision D7).
     * Nothing is fetched. */
    var fonts = isObj(blueprint.fonts) ? blueprint.fonts : {};
    arr(fonts.declared).forEach(function (declared) {
      if (!isObj(declared) || !declared.family) return;
      var urls = arr(declared.src_urls).filter(Boolean);
      if (!urls.length && declared.src_embedded) {
        push({
          type: 'font-file', kind: 'font', url: 'data:font/woff2',
          context: 'font-face-embedded',
          usage: 'embedded @font-face source for ' + declared.family,
          evidence: 'Source', embedded: true, location_hint: 'page',
          font: {
            family: declared.family,
            weight: declared.weight || null,
            style: declared.style || null,
            host_class: 'embedded-data', embedded: true
          }
        });
        return;
      }
      urls.forEach(function (url) {
        push({
          type: 'font-file', kind: 'font', url: url,
          context: 'font-face',
          usage: '@font-face source for ' + declared.family,
          evidence: 'Source', location_hint: 'page',
          font: {
            family: declared.family,
            weight: declared.weight || null,
            style: declared.style || null,
            host_class: hostClassForFont(url, declared.family,
              false),
            embedded: false
          }
        });
      });
    });

    /* 4. Phase 4 labelled CSS url() references (Group G1): every
     * sanitization.url_labels entry becomes an observation so it
     * merges into, or becomes, a library record with usage from
     * the translation record id, decision reference and hierarchy
     * path. Stripped parameters stay stripped; a data-image label
     * keeps only its media type, never the payload. Nothing is
     * fetched and no URL is rewritten. */
    var translations = blueprint.css_translations &&
        arr(blueprint.css_translations.translations);
    (translations || []).forEach(function (record) {
      if (!isObj(record)) return;
      var labels = arr(record.sanitization &&
        record.sanitization.url_labels);
      labels.forEach(function (label) {
        if (!isObj(label) || !label.url) return;
        var properties = arr(record.properties).join(' ');
        var kind = /mask/.test(properties) ? 'icon'
          : /cursor/.test(properties) ? 'icon'
          : /list-style/.test(properties) ? 'icon'
          : /font|src/.test(properties) &&
              record.gap_kind === 'font-face' ? 'font'
          : 'background';
        var url = label.url;
        if (isDataUrl(url)) {
          /* Payload never enters the library (privacy policy). */
          url = 'data:' + (dataMime(url) || 'image/png');
        }
        push({
          type: 'image', kind: kind, url: url,
          context: 'css-url',
          usage: 'CSS url() reference in translation ' +
            (record.id || 'unknown') + ' (' +
            (record.gap_kind || 'gap') + ')',
          component_id: record.component_ref || null,
          evidence: 'Source',
          stripped_parameters: arr(label.stripped_parameters),
          css_origin_class: label.origin_class || null,
          css_translation: {
            translation_id: record.id || null,
            decision_ref: record.decision_ref || null,
            hierarchy_path: record.placement &&
                record.placement.hierarchy_path
              ? record.placement.hierarchy_path
              : record.placement &&
                  record.placement.target_name
                ? record.placement.target_name : null,
            origin_class: label.origin_class || null,
            label: label.label || ''
          }
        });
      });
    });

    return {
      observations: observations,
      flatById: flatById,
      refComponents: refComponents,
      fontFamiliesWithoutFile: fontFamiliesWithoutFile
    };
  }

  function observationKey(obs, sourceUrl) {
    var url = str(obs.url);
    if (obs.css_value) {
      return 'css|' + obs.css_value + '|' +
        (obs.component_id || '');
    }
    if (!url) {
      return 'inline|' + obs.kind + '|' +
        (obs.component_id || obs.flat_id || 'unknown');
    }
    if (isDataUrl(url) || /^blob:/i.test(url)) {
      /* Payload was stripped by the privacy policy, so distinct
       * inline assets share a scheme-only URL; distinguish them by
       * sighting context instead of collapsing them into one. */
      var dims = obs.intrinsic
        ? obs.intrinsic.width + 'x' + obs.intrinsic.height : '';
      return 'inline-data|' + url + '|' + obs.kind + '|' +
        (obs.component_id || '') + '|' + dims + '|' +
        str(obs.alt) + '|' +
        (obs.font ? obs.font.family + '|' + obs.font.weight : '');
    }
    /* Relative and absolute spellings of one file merge: the key
     * is the URL resolved against the page, while source_url
     * keeps the first recorded spelling and resolved_url carries
     * the absolute form. Query-string variants stay distinct
     * because the resolved URL keeps its query. */
    var resolved = parseUrl(url, sourceUrl || undefined);
    if (resolved && resolved.hostname &&
        resolved.hostname !== 'pixelforge.invalid') {
      return 'url|' + resolved.href;
    }
    return 'url|' + url;
  }

  /* ---------------------------------------------------------------- */
  /* Record construction from merged observations.                    */
  /* ---------------------------------------------------------------- */
  function formatFor(url, declaredType, kind) {
    var declared = trim(declaredType).toLowerCase()
      .split(';')[0].trim();
    var ext = extensionOf(url);
    if (isDataUrl(url)) {
      var mime = dataMime(url);
      return {
        file_type: { value: MIME_FILE_TYPE[mime] || null,
          evidence: mime ? 'Source' : 'Not Detected',
          basis: mime
            ? 'media type recorded on the data URI (payload ' +
              'stripped by the privacy policy)'
            : 'data URI carried no media type' },
        mime_type: { value: mime || null,
          evidence: mime ? 'Source' : 'Not Detected',
          basis: mime
            ? 'media type recorded on the data URI'
            : 'data URI carried no media type' }
      };
    }
    if (declared && MIME_FILE_TYPE[declared] !== undefined ||
        declared && declared.indexOf('/') !== -1) {
      var disagree = ext && EXTENSION_MIME[ext] &&
        EXTENSION_MIME[ext] !== declared;
      return {
        file_type: { value: MIME_FILE_TYPE[declared] || null,
          evidence: 'Source',
          basis: 'declared type ' + declared + ' recorded at ' +
            'capture' + (disagree
              ? '; the .' + ext + ' extension disagrees and the ' +
                'declared type wins'
              : '') },
        mime_type: { value: declared, evidence: 'Source',
          basis: 'declared type recorded at capture' +
            (disagree
              ? '; extension .' + ext + ' would imply ' +
                EXTENSION_MIME[ext]
              : '') }
      };
    }
    if (ext && EXTENSION_MIME[ext]) {
      return {
        file_type: { value: ext === 'jpeg' ? 'jpg' : ext,
          evidence: 'Inferred',
          basis: 'inferred from the .' + ext + ' file extension; ' +
            'no declared type was recorded and no file was fetched ' +
            'to verify it' },
        mime_type: { value: EXTENSION_MIME[ext],
          evidence: 'Inferred',
          basis: 'inferred from the .' + ext + ' file extension' }
      };
    }
    if (kind === 'svg' && !url) {
      return {
        file_type: { value: 'svg', evidence: 'Source',
          basis: 'inline SVG element recorded in the DOM' },
        mime_type: { value: 'image/svg+xml', evidence: 'Inferred',
          basis: 'inline SVG element; no file exists to type' }
      };
    }
    return {
      file_type: { value: null, evidence: 'Not Detected',
        basis: url
          ? 'URL has no recognized file extension and no declared ' +
            'type was recorded; format is not guessed'
          : 'no file URL was recorded for this asset' },
      mime_type: { value: null, evidence: 'Not Detected',
        basis: 'no declared type and no recognized extension' }
    };
  }

  /* Group E2: host category flags where a file is served from.
   * It never says who owns the rights; the licence note stays
   * unknown regardless of category. */
  function hostCategoryFor(host) {
    if (!host) return null;
    var lower = str(host).toLowerCase();
    function suffixMatch(list) {
      return list.some(function (suffix) {
        return lower === suffix ||
          lower.slice(-(suffix.length + 1)) === '.' + suffix;
      });
    }
    if (lower === 'fonts.gstatic.com' ||
        lower === 'fonts.googleapis.com') return 'hosted-font';
    if (suffixMatch(STOCK_HOST_SUFFIXES)) return 'stock';
    if (suffixMatch(EMBED_HOST_SUFFIXES)) return 'embed-host';
    if (suffixMatch(CDN_HOST_SUFFIXES)) return 'cdn';
    var firstLabel = lower.split('.')[0];
    if (['cdn', 'images', 'image', 'static', 'media', 'assets',
        'files', 'uploads'].indexOf(firstLabel) !== -1) {
      return 'cdn';
    }
    return 'cross-origin-host';
  }

  function licenceInfo(declaredLicence) {
    var declared = trim(declaredLicence);
    if (declared) {
      return {
        status: 'declared-by-page',
        declared_text: declared.slice(0, 300),
        evidence: 'Source',
        basis: 'the page itself declares this licence text; it ' +
          'is recorded as Source evidence only and does not by ' +
          'itself grant reuse rights - confirm it covers the ' +
          'planned reuse before uploading'
      };
    }
    return {
      status: 'unknown',
      declared_text: null,
      evidence: 'Not Detected',
      basis: 'no licence declaration was recorded on the page; ' +
        'rights are never claimed from discovery alone'
    };
  }

  function provenanceFor(url, sourceUrl, opts) {
    opts = opts || {};
    var licence = licenceInfo(opts.declared_licence);
    if (!url) {
      return { origin_class: 'inline', host: null,
        hotlink_risk: false, licence_note: LICENCE_NOTE,
        licence: licence, third_party_host: false,
        host_category: null, warnings: [],
        evidence: 'Source',
        basis: 'inline content recorded in the DOM; there is no ' +
          'file URL to hotlink' };
    }
    if (isDataUrl(url) || /^blob:/i.test(url)) {
      return { origin_class: 'data', host: null,
        hotlink_risk: false, licence_note: LICENCE_NOTE,
        licence: licence, third_party_host: false,
        host_category: null, warnings: [],
        evidence: 'Source',
        basis: 'embedded data recorded at capture (payload ' +
          'stripped); no remote file exists' };
    }
    var resolved = parseUrl(url, sourceUrl || undefined);
    var source = sourceUrl ? parseUrl(sourceUrl) : null;
    if (!resolved || !resolved.hostname ||
        resolved.hostname === 'pixelforge.invalid') {
      return { origin_class: 'unknown', host: null,
        hotlink_risk: null, licence_note: LICENCE_NOTE,
        licence: licence, third_party_host: null,
        host_category: null,
        warnings: ['origin could not be determined; treat the ' +
          'file as third-party until proven otherwise'],
        evidence: 'Not Detected',
        basis: 'URL could not be resolved against the page URL; ' +
          'origin is honestly unknown' };
    }
    var same = !!(source && resolved.origin === source.origin);
    /* Phase 4 unknown-origin CSS labels stay explicit (Group G):
     * the sanitizer could not prove the origin, so the record
     * keeps origin unknown with hotlink risk flagged, even when
     * the host happens to parse. */
    var cssUnknown = opts.css_origin_class === 'unknown-origin';
    var originClass = cssUnknown ? 'unknown'
      : same ? 'same-origin' : 'cross-origin';
    var thirdParty = cssUnknown ? true : !same;
    var category = thirdParty
      ? hostCategoryFor(resolved.hostname) : null;
    var warnings = [];
    if (cssUnknown) {
      warnings.push('unknown-origin CSS url() reference: it is ' +
        'not a verified target asset; confirm the file and ' +
        'your authorization before reuse');
    }
    if (thirdParty) {
      warnings.push('cross-origin file on ' + resolved.hostname +
        ': hotlink risk - upload your own authorized copy to ' +
        'the target Media Library instead of hotlinking');
    }
    if (category === 'stock') {
      warnings.push('served from a stock-media host (' +
        resolved.hostname + '); a stock licence is normally ' +
        'required and none is claimed here');
    } else if (category === 'cdn') {
      warnings.push('served from a CDN-style host (' +
        resolved.hostname + '); the CDN is not the rights ' +
        'holder and no licence is claimed here');
    } else if (category === 'hosted-font') {
      warnings.push('hosted font service (' +
        resolved.hostname + '); enqueue the hosted font on the ' +
        'target instead of downloading and rehosting the file');
    }
    return {
      origin_class: originClass,
      host: resolved.hostname,
      hotlink_risk: thirdParty,
      licence_note: LICENCE_NOTE,
      licence: licence,
      third_party_host: thirdParty,
      host_category: category,
      warnings: warnings,
      evidence: cssUnknown ? 'Not Detected' : 'Inferred',
      basis: cssUnknown
        ? 'Phase 4 CSS sanitizer labelled this url() ' +
          'unknown-origin; that label is preserved rather than ' +
          'upgraded from the parsed host'
        : same
          ? 'resolved URL origin matches the captured page origin'
          : 'resolved URL origin differs from the captured page ' +
            'origin; reuse must upload an authorized copy ' +
            'instead of hotlinking'
    };
  }

  /* ---------------------------------------------------------------- */
  /* Group E1: classification with basis. Every classification is    */
  /* Inferred with the signals named; ambiguous cases stay           */
  /* unclassified (Not Detected) rather than guessed.                */
  /* ---------------------------------------------------------------- */
  function classifyAsset(info) {
    info = info || {};
    var contexts = arr(info.contexts);
    var usages = arr(info.used_in);
    var locations = usages.map(function (u) { return u.location; });
    var url = str(info.source_url);
    var filename = url.split(/[?#]/)[0].split('/').pop() || '';
    var alt = trim(info.alt);
    var rendered = info.rendered || {};
    var intrinsic = info.intrinsic || {};
    function result(value, basis, confidence) {
      return { value: value,
        evidence: value === 'unclassified'
          ? 'Not Detected' : 'Inferred',
        basis: basis, confidence: confidence || 'Medium' };
    }
    function hasContext(pattern) {
      return contexts.some(function (c) { return pattern.test(c); });
    }
    if (info.kind === 'font' || hasContext(/^font-face/)) {
      return result('font', 'declared @font-face file linked to ' +
        'family ' + (arr(info.font_faces)[0]
          ? arr(info.font_faces)[0].family : 'recorded at capture'),
        'High');
    }
    if (hasContext(/favicon|touch-icon|mask-icon|shortcut-icon/)) {
      return result('favicon', 'head link rel icon context (' +
        contexts.join(', ') + ') recorded at capture', 'High');
    }
    if (info.kind === 'poster' || hasContext(/^video-poster$/)) {
      return result('poster', 'video poster context recorded on ' +
        'the video component', 'High');
    }
    var logoSignal = /\blogo\b/i.test(alt) ||
      /(^|[-_/])logo([-_.]|$)/i.test(filename) ||
      arr(info.svg_roles).indexOf('logo') !== -1;
    if (logoSignal && (info.kind === 'image' ||
        info.kind === 'svg' || info.kind === 'icon')) {
      var inHeaderFooter = locations.indexOf('header') !== -1 ||
        locations.indexOf('footer') !== -1;
      return result('logo',
        (/\blogo\b/i.test(alt)
          ? 'alt text "' + alt + '" names it a logo'
          : 'file name "' + filename + '" names it a logo') +
        (inHeaderFooter
          ? ' and it is used in the ' +
            (locations.indexOf('header') !== -1
              ? 'header' : 'footer')
          : '; no header/footer usage was recorded, so the ' +
            'logo call rests on the naming signal alone'),
        inHeaderFooter ? 'High' : 'Medium');
    }
    if (hasContext(/^pseudo-(before|after)-background$/) ||
        info.css_value_kind === 'gradient' ||
        hasContext(/^background-gradient$/) ||
        hasContext(/^border-image$/) ||
        hasContext(/^cursor$/)) {
      return result('decoration',
        'decorative CSS context (' + contexts.join(', ') +
        ') with no content role recorded', 'Medium');
    }
    if (info.kind === 'background' ||
        hasContext(/^background$/) || hasContext(/^css-url$/)) {
      return result('background',
        'background-image usage context (' +
        (contexts.join(', ') || 'component background layer') +
        ') recorded at capture', 'High');
    }
    var smallBox = rendered.width && rendered.height &&
      rendered.width <= 64 && rendered.height <= 64;
    if (info.kind === 'icon' ||
        arr(info.svg_roles).indexOf('icon') !== -1 ||
        hasContext(/^svg-use$/) || hasContext(/^mask-image$/) ||
        hasContext(/^list-style-image$/) ||
        (info.kind === 'svg' && smallBox)) {
      return result('icon',
        arr(info.svg_roles).indexOf('icon') !== -1
          ? 'inline SVG role recorded as icon at capture'
          : smallBox && info.kind === 'svg'
            ? 'icon-size rendered box (' + rendered.width + 'x' +
              rendered.height + ') for an SVG asset'
            : 'icon usage context (' + contexts.join(', ') +
              ') recorded at capture',
        'High');
    }
    if (hasContext(/og-image|twitter-image/)) {
      return result('foreground', 'social share image metadata ' +
        'context (' + contexts.join(', ') + '); it is page ' +
        'content, not decoration', 'Medium');
    }
    if (info.kind === 'video' || info.kind === 'embed') {
      return result('foreground', info.kind +
        ' content recorded in the page body', 'High');
    }
    if (info.kind === 'image' || info.kind === 'svg') {
      var located = locations.some(function (l) {
        return l === 'header' || l === 'footer' ||
          l === 'section';
      });
      var material = (intrinsic.width || 0) >= 100 ||
        (intrinsic.height || 0) >= 100 ||
        (rendered.width || 0) >= 100 ||
        (rendered.height || 0) >= 100;
      if (alt && (located || material)) {
        return result('foreground', 'content image with alt ' +
          'text "' + alt + '"' +
          (located ? ' used in the page structure' : '') +
          (material ? ' at material size' : ''), 'High');
      }
      if (located && material) {
        return result('foreground', 'material-size image used ' +
          'in the page structure; empty or missing alt does ' +
          'not make it decoration', 'Medium');
      }
      if (hasContext(/^image-input$/)) {
        return result('foreground', 'image input control ' +
          'source; it is the visible submit control', 'Medium');
      }
      if (arr(info.svg_roles).indexOf('image') !== -1 &&
          material) {
        return result('foreground', 'inline SVG role recorded ' +
          'as image at material size', 'Medium');
      }
      return result('unclassified',
        'ambiguous: no logo, icon, background or content signal ' +
        'strong enough to classify (contexts: ' +
        (contexts.join(', ') || 'none') + ', alt: ' +
        (alt ? '"' + alt + '"' : 'none recorded') +
        ', locations: ' + (locations.join(', ') || 'unknown') +
        '); classification is not guessed', 'Low');
    }
    return result('unclassified', 'no classification rule ' +
      'matched kind ' + info.kind + '; not guessed', 'Low');
  }

  /* ---------------------------------------------------------------- */
  /* Group E3/E4: download status model. Discovery alone yields     */
  /* not_verified / generated_css / inline_vector / external_embed. */
  /* downloadable and downloaded exist only through a recorded     */
  /* user-triggered outcome (Group I calls recordDownloadOutcome   */
  /* after an explicit click; nothing here fetches).               */
  /* ---------------------------------------------------------------- */
  function initialDownloadStatus(info) {
    info = info || {};
    if (info.css_value || isDataUrl(info.source_url) ||
        /^blob:/i.test(str(info.source_url))) {
      return 'generated_css';
    }
    if (info.kind === 'svg' && !info.source_url) {
      return 'inline_vector';
    }
    if (info.kind === 'embed') return 'external_embed';
    return 'not_verified';
  }

  function downloadWarnings(record) {
    var warnings = [];
    if (!isObj(record)) return warnings;
    if (record.possibly_expired) {
      warnings.push('possibly expired or restricted: token/' +
        'signature parameter(s) ' +
        arr(record.stripped_parameters).join(', ') +
        ' were stripped from this URL by the privacy rules, so ' +
        'the cleaned URL may no longer work; the stripped ' +
        'values are never restored');
    }
    var provenance = isObj(record.provenance)
      ? record.provenance : {};
    arr(provenance.warnings).forEach(function (w) {
      warnings.push(w);
    });
    warnings.push('licence ' + LICENCE_NOTE +
      ': confirm you are authorized to reuse this file before ' +
      'downloading or uploading it');
    if (record.download_status === 'generated_css' ||
        record.download_status === 'inline_vector' ||
        record.download_status === 'external_embed') {
      warnings.push('status ' + record.download_status +
        ': there is no downloadable file for this asset');
    }
    return warnings;
  }

  function cloneRecord(record) {
    return JSON.parse(JSON.stringify(record));
  }

  /* Record the real outcome of a user-triggered download or
   * availability check. Returns { ok, record, errors, warnings };
   * on refusal the record is returned unchanged. */
  function recordDownloadOutcome(record, outcome) {
    var errors = [];
    outcome = isObj(outcome) ? outcome : {};
    if (!isObj(record) || !record.asset_id) {
      return { ok: false, record: record,
        errors: ['not an asset library record'], warnings: [] };
    }
    var result = str(outcome.result);
    var known = ['downloaded', 'downloadable', 'restricted',
      'missing'];
    if (known.indexOf(result) === -1) {
      errors.push('outcome result "' + result + '" is not a ' +
        'recordable download outcome');
    }
    if (outcome.user_triggered !== true) {
      errors.push('download outcomes are recorded only for an ' +
        'explicit user-triggered attempt (decision D1)');
    }
    var noFile = ['generated_css', 'inline_vector',
      'external_embed'].indexOf(record.download_status) !== -1 ||
      !record.source_url || isDataUrl(record.source_url);
    if (noFile && (result === 'downloaded' ||
        result === 'downloadable')) {
      errors.push('asset ' + record.asset_id + ' has status ' +
        record.download_status + ' and no downloadable file; ' +
        'it cannot become ' + result);
    }
    if (result === 'downloaded' &&
        !(typeof outcome.bytes === 'number' &&
          isFinite(outcome.bytes) && outcome.bytes >= 0)) {
      errors.push('a downloaded outcome must carry the measured ' +
        'byte count; file size is never estimated');
    }
    if ((result === 'restricted' || result === 'missing') &&
        !trim(outcome.error)) {
      errors.push('a ' + result + ' outcome must record the ' +
        'real error detail');
    }
    if (record.possibly_expired &&
        (result === 'downloaded' || result === 'downloadable') &&
        outcome.possibly_expired_acknowledged !== true) {
      errors.push('asset ' + record.asset_id + ' is labelled ' +
        'possibly expired (stripped parameter(s) ' +
        arr(record.stripped_parameters).join(', ') +
        '); the warning must be shown and acknowledged before ' +
        'the attempt is recorded');
    }
    if (errors.length) {
      return { ok: false, record: record, errors: errors,
        warnings: downloadWarnings(record) };
    }
    var next = cloneRecord(record);
    next.download_status = result;
    next.download = {
      outcome: result,
      user_triggered: true,
      attempted_at: outcome.attempted_at || null,
      bytes: result === 'downloaded' ? outcome.bytes : null,
      filename: outcome.filename || null,
      content_type: outcome.content_type || null,
      error: trim(outcome.error) || null,
      possibly_expired_acknowledged:
        outcome.possibly_expired_acknowledged === true,
      sanitized: outcome.sanitized === true,
      validation: trim(outcome.validation_note) || null,
      evidence: 'Measured',
      basis: 'recorded outcome of an explicit user-triggered ' +
        (result === 'downloadable'
          ? 'availability check; no file was saved'
          : 'download attempt')
    };
    next.file_size = result === 'downloaded'
      ? outcome.bytes : null;
    if (next.evidence && next.evidence.fields) {
      next.evidence.fields.file_size = result === 'downloaded'
        ? 'Measured' : 'Not Detected';
    }
    return { ok: true, record: next, errors: [],
      warnings: downloadWarnings(next) };
  }

  /* ---------------------------------------------------------------- */
  /* Group F: Elementor destination instructions. Native widget or  */
  /* WordPress location first, content in native fields, Custom    */
  /* CSS only for genuine gaps (mask/list/cursor replacement),     */
  /* HTML widget never suggested. Every instruction carries the    */
  /* F2 completeness elements: upload own copy, never hotlink,     */
  /* alt text, variant choice by rendered size, responsive         */
  /* variant guidance, licence confirmation step.                  */
  /* ---------------------------------------------------------------- */
  function destinationFor(info, opts) {
    info = info || {};
    opts = opts || {};
    var kind = info.kind;
    var classification = info.classification &&
      info.classification.value;
    var contexts = arr(info.contexts);
    var provenance = isObj(info.provenance) ? info.provenance : {};
    var rendered = info.rendered || {};
    var variants = arr(info.variants);
    var fontFace = arr(info.font_faces)[0] || {};
    var widget = null;
    var alsoWidgets = [];
    var control = null;
    var location = null;
    var lead = '';
    var basis = '';

    function hasContext(pattern) {
      return contexts.some(function (c) { return pattern.test(c); });
    }
    if (classification === 'favicon' ||
        hasContext(/favicon|touch-icon|mask-icon/)) {
      location = 'WordPress Customizer > Site Identity > ' +
        'Site Icon';
      control = 'site_icon';
      lead = 'Set it as the Site Icon in ' + location +
        ' (WordPress uses it as the favicon and touch icon; ' +
        'upload a square copy of at least 512x512 where the ' +
        'original allows). It is not placed with a widget.';
      basis = 'favicon classification from the head icon context';
    } else if (kind === 'font') {
      var family = fontFace.family || 'the recorded family';
      if (fontFace.host_class === 'google-fonts' ||
          provenance.host_category === 'hosted-font') {
        location = 'Elementor Site Settings typography / ' +
          'hosted font enqueue';
        lead = 'Do not download and rehost this hosted font ' +
          'file. Select ' + family + ' in Elementor typography ' +
          'settings (or enqueue the hosted font on the target) ' +
          'so the target loads it from the font service.';
        basis = 'hosted-font provenance for family ' + family +
          ' (decision D6: enqueue note, not a download)';
      } else if (fontFace.host_class === 'icon-font') {
        location = 'Elementor > Custom Icons';
        lead = 'Install ' + family + ' as a custom icon font ' +
          'under ' + location + ' from your own authorized ' +
          'copy of the font files, then pick its glyphs in the ' +
          'Icon widget selected_icon control.';
        widget = 'icon';
        control = 'selected_icon';
        basis = 'icon-font family ' + family +
          ' declared at capture';
      } else if (fontFace.embedded ||
          provenance.origin_class === 'data') {
        location = 'Elementor > Custom Fonts';
        lead = 'This font was embedded as data in the source ' +
          'CSS, so there is no file to download. Obtain the ' +
          'original ' + family + ' font files from the site ' +
          'owner and install them under ' + location +
          ' (Elementor Pro Custom Fonts), then select the ' +
          'family in typography controls.';
        basis = 'embedded data font for family ' + family +
          ' (decision D7: no download offered)';
      } else {
        location = 'Elementor > Custom Fonts';
        lead = 'Install ' + family + ' under ' + location +
          ' (Elementor Pro Custom Fonts) from your own ' +
          'authorized copy of the font file, then select the ' +
          'family in typography controls.';
        basis = 'self-hosted or external @font-face file for ' +
          'family ' + family;
      }
    } else if (classification === 'logo') {
      widget = 'theme-site-logo';
      alsoWidgets = ['image'];
      control = 'image';
      location = 'Theme Builder header/footer template';
      lead = 'Place it with the Site Logo widget (theme-site-' +
        'logo, Elementor Pro) in the Theme Builder header or ' +
        'footer template, choosing the uploaded copy in its ' +
        'image control; where Theme Builder is unavailable, ' +
        'use the Image widget image control in the header ' +
        'container instead. Set the Site Logo in WordPress ' +
        'Customizer > Site Identity as well so WordPress ' +
        'knows the site logo.';
      basis = 'logo classification with header/footer usage';
    } else if (kind === 'poster' || classification === 'poster') {
      widget = 'video';
      control = 'poster';
      location = 'Video widget > Image Overlay';
      lead = 'Set it as the poster in the Video widget ' +
        'Image Overlay poster control (show_image_overlay on), ' +
        'choosing the uploaded copy; the poster stays editable ' +
        'in the widget, never in CSS.';
      basis = 'video poster context on the video component';
    } else if (kind === 'video') {
      widget = 'video';
      control = 'hosted_url';
      location = 'Video widget > Content';
      lead = 'Use the Video widget with Source set to ' +
        'Self Hosted and choose the uploaded copy in the ' +
        'hosted_url control, with the poster control set from ' +
        'the poster asset where one is recorded.';
      basis = 'self-hosted video source recorded at capture';
    } else if (kind === 'embed') {
      if (provenance.host_category === 'embed-host') {
        widget = 'video';
        control = /vimeo/.test(str(provenance.host))
          ? 'vimeo_url' : 'youtube_url';
        location = 'Video widget > Content';
        lead = 'Recreate the embed with the Video widget ' +
          control + ' control pointing at the provider video; ' +
          'do not paste embed markup and never use the HTML ' +
          'widget.';
        basis = 'embed host ' + provenance.host +
          ' matches a native Video widget source';
      } else if (info.file_type && info.file_type.value === 'pdf') {
        widget = 'button';
        control = 'link';
        location = 'Button widget > Content';
        lead = 'Upload your own copy of the document and link ' +
          'to the Media Library copy from a Button widget link ' +
          'control (or a Text Editor link); do not embed the ' +
          'source document and never use the HTML widget.';
        basis = 'object/embed document with no native embed ' +
          'widget in the whitelist';
      } else {
        location = 'native widget matching the provider';
        lead = 'Recreate this embed with the native widget ' +
          'matching its provider where one exists in the ' +
          'whitelist, otherwise link to it from a Button or ' +
          'Text Editor link. Never paste embed markup and ' +
          'never use the HTML widget; the embed interior was ' +
          'record-only at capture.';
        basis = 'external embed with no proven native widget ' +
          'match; no widget is guessed';
      }
    } else if (info.css_value_kind === 'gradient') {
      control = 'background_background';
      location = 'container Style > Background';
      lead = 'Recreate the gradient with the container ' +
        'background gradient controls (background_background, ' +
        'background_color, background_color_b and the stop/' +
        'angle controls) using the recorded CSS gradient ' +
        'value as the reference; there is no file to upload.';
      basis = 'CSS gradient recorded from computed style; ' +
        'generated by CSS';
    } else if (hasContext(/^mask-image$/) ||
        hasContext(/^list-style-image$/) ||
        hasContext(/^border-image$/) ||
        hasContext(/^pseudo-(before|after)-background$/) ||
        hasContext(/^cursor$/)) {
      control = 'custom_css_url_replacement';
      location = 'owning widget/container Advanced > Custom CSS';
      lead = 'This is a genuine native-control gap: keep the ' +
        'translated Custom CSS rule on the owning element ' +
        '(Advanced > Custom CSS) and replace its url() with ' +
        'the target Media Library URL of your uploaded copy. ' +
        'The CSS carries appearance only; no content moves ' +
        'into CSS.';
      basis = contexts.join(', ') +
        ' has no native Elementor control in the whitelist';
    } else if (kind === 'background' ||
        classification === 'background' ||
        classification === 'decoration' &&
          hasContext(/^css-url$|^background$/)) {
      control = 'background_image';
      location = 'container Style > Background';
      lead = 'Set it as the container background in Style > ' +
        'Background (background_background: classic, ' +
        'background_image choosing the uploaded copy), and ' +
        'match background_position, background_repeat and ' +
        'background_size to the recorded design. Use widget ' +
        'Custom CSS only if a background layer effect has no ' +
        'native control.';
      basis = 'background usage context recorded at capture';
    } else if (kind === 'svg' && classification === 'foreground') {
      widget = 'image';
      control = 'image';
      location = 'Image widget > Content';
      lead = 'Save the recorded inline SVG markup as a ' +
        'standalone SVG file, sanitize it (no script, event ' +
        'handlers or foreignObject), upload your own copy, and ' +
        'place it with the Image widget image control so it ' +
        'stays editable; if SVG upload is disabled on the ' +
        'target, enable it in Elementor settings or upload a ' +
        'raster copy at the rendered size instead.';
      basis = 'material-size inline SVG classified foreground, ' +
        'not an icon';
    } else if (kind === 'icon' || kind === 'svg' ||
        classification === 'icon') {
      widget = 'icon';
      control = 'selected_icon';
      location = 'Icon widget > Content';
      lead = hasContext(/^svg-use$/)
        ? 'Upload your own copy of the SVG (extract the ' +
          'referenced symbol into a standalone SVG file first ' +
          'if the sprite holds several icons) and choose it in ' +
          'the Icon widget selected_icon control.'
        : 'Upload your own copy of the SVG/icon file and ' +
          'choose it in the Icon widget selected_icon control; ' +
          'for a recorded inline SVG, save the markup as an ' +
          'SVG file, sanitize it, upload that copy, and select ' +
          'it the same way.';
      basis = 'icon-size or icon-context asset recorded at ' +
        'capture';
    } else if (kind === 'image') {
      widget = 'image';
      control = 'image';
      location = 'Image widget > Content';
      lead = provenance.origin_class === 'data'
        ? 'This image was embedded as data in the source and ' +
          'its payload was stripped by the privacy rules, so ' +
          'there is no file to download from this record. ' +
          'Obtain the original image file from the site owner, ' +
          'upload your own copy, and place it with the Image ' +
          'widget image control.'
        : 'Place it with the Image widget, choosing the ' +
          'uploaded copy in its image control so the source, ' +
          'alt text and link stay editable in the Content tab.';
      basis = 'foreground or unclassified image content; the ' +
        'Image widget is the native editable home either way';
    } else {
      location = 'Media Library, then the native widget for ' +
        'its role';
      lead = 'Upload your own copy to the Media Library and ' +
        'place it with the native widget matching its role ' +
        'once classified; no widget is guessed for an ' +
        'unclassified asset and the HTML widget is never used.';
      basis = 'no destination rule matched kind ' + kind;
    }

    var renderedText = rendered.width && rendered.height
      ? rendered.width + 'x' + rendered.height
      : 'the recorded rendered size';
    var variantText = variants.length
      ? 'Choose the variant closest to the rendered size (' +
        renderedText + ') as the primary upload, upload the ' +
        'other recorded variants (' + variants.map(function (v) {
          return v.descriptor || v.url;
        }).join(', ') + ') as responsive alternatives, and ' +
        'let WordPress/Elementor responsive image sizes serve ' +
        'the right file per breakpoint instead of forcing one ' +
        'oversized original everywhere.'
      : 'No responsive variants were recorded; choose the ' +
        'original sized for the rendered size (' + renderedText +
        ') and let WordPress generate responsive sizes from ' +
        'the uploaded copy.';
    var altText = info.alt !== null && info.alt !== undefined
      ? 'Set the alt text on the uploaded copy to "' + info.alt +
        '" (empty alt only where the image is purely ' +
        'decorative).'
      : 'Set meaningful alt text on the uploaded copy in the ' +
        'Media Library (no alt was recorded at capture; leave ' +
        'it empty only where the image is purely decorative).';
    var instruction = lead +
      ' Upload your own copy to the target Media Library and ' +
      'reference that copy; never hotlink the source file. ' +
      altText + ' ' + variantText +
      ' Licence confirmation step: licence is ' + LICENCE_NOTE +
      ', so confirm you are authorized to reuse this file ' +
      'before uploading it.';
    if (info.possibly_expired) {
      instruction += ' This URL is labelled possibly expired ' +
        'or restricted because parameter(s) ' +
        arr(info.stripped_parameters).join(', ') +
        ' were stripped; obtain a fresh authorized copy from ' +
        'the owner instead of relying on the cleaned URL.';
    }
    if (provenance.hotlink_risk) {
      instruction += ' Hotlink risk: this file is served from ' +
        (provenance.host || 'an unknown origin') +
        ', so hotlinking it would also break if that host ' +
        'blocks or removes it.';
    }

    var whitelist = arr(opts.widget_whitelist);
    var named = (widget ? [widget] : []).concat(alsoWidgets);
    var validation;
    if (!named.length) {
      validation = { status: 'no-widget',
        basis: 'destination is a WordPress/Elementor location ' +
          'or a Custom CSS url() replacement, not a widget' };
    } else if (!whitelist.length) {
      validation = { status: 'not-validated-no-pack',
        basis: 'no pack whitelist was supplied to this build; ' +
          'named widget(s) ' + named.join(', ') +
          ' are classic whitelist slugs from the destination ' +
          'table and are validated when the mapper supplies ' +
          'the pack' };
    } else {
      var missing = named.filter(function (slug) {
        return whitelist.indexOf(slug) === -1;
      });
      validation = missing.length
        ? { status: 'missing-from-pack',
            basis: 'widget slug(s) ' + missing.join(', ') +
              ' are not in the supplied pack whitelist; do not ' +
              'use them on that target' }
        : { status: 'validated-against-pack',
            basis: 'widget slug(s) ' + named.join(', ') +
              ' exist in the supplied pack whitelist' +
              (opts.pack_version
                ? ' (' + opts.pack_version + ')' : '') };
    }
    return {
      instruction: instruction,
      widget: widget,
      widget_title: widget
        ? DESTINATION_WIDGET_TITLES[widget] || null : null,
      also_widgets: alsoWidgets,
      control: control,
      location: location,
      evidence: 'Inferred',
      basis: basis,
      widget_validation: validation
    };
  }

  function exclusionFor(group) {
    /* Group C4 / decision D5: tracking and hidden-decorative
     * assets leave the library proper but are recorded with a
     * reason and count, never silently dropped. A material hidden
     * asset (menu imagery) stays, with visibility noted. */
    var intrinsic = group.intrinsic;
    var rendered = group.rendered;
    var tinyIntrinsic = intrinsic &&
      (intrinsic.width === null || intrinsic.width <= 1) &&
      (intrinsic.height === null || intrinsic.height <= 1) &&
      (intrinsic.width !== null || intrinsic.height !== null);
    var tinyRendered = rendered &&
      (rendered.width === null || rendered.width <= 1) &&
      (rendered.height === null || rendered.height <= 1);
    var allHidden = group.visibilities.length > 0 &&
      group.visibilities.every(function (v) {
        return v && v !== 'visible';
      });
    var material = (intrinsic &&
        ((intrinsic.width || 0) >= 100 ||
         (intrinsic.height || 0) >= 100)) ||
      (group.alt && trim(group.alt) && intrinsic &&
        !tinyIntrinsic);
    if (material) return null;
    if (tinyIntrinsic && (tinyRendered || allHidden) &&
        !trim(group.alt)) {
      return {
        reason: allHidden ? 'hidden-decorative' : 'tracking-pixel',
        basis: 'intrinsic size ' +
          (intrinsic.width === null ? '?' : intrinsic.width) + 'x' +
          (intrinsic.height === null ? '?' : intrinsic.height) +
          ' with ' + (allHidden
            ? 'hidden visibility (' +
              group.visibilities.join(', ') + ')'
            : 'a rendered size of at most 1x1') +
          ' and no alt text; classified ' +
          (allHidden ? 'hidden decorative' : 'tracking') +
          ' and excluded from the library proper (decision D5)',
        evidence: 'Inferred'
      };
    }
    if (allHidden && !intrinsic && !trim(group.alt) &&
        group.kind === 'image') {
      return {
        reason: 'hidden-decorative',
        basis: 'hidden at capture (' +
          group.visibilities.join(', ') +
          ') with no measured intrinsic size and no alt text; ' +
          'no material signal was recorded, so it is excluded ' +
          'as hidden decorative rather than guessed material ' +
          '(decision D5)',
        evidence: 'Inferred'
      };
    }
    return null;
  }

  function buildAssetLibrary(blueprint, opts) {
    opts = opts || {};
    blueprint = isObj(blueprint) ? blueprint : {};
    var cap = typeof opts.max_assets === 'number' &&
        opts.max_assets > 0
      ? Math.floor(opts.max_assets) : MAX_ASSETS;
    var sourceUrl = blueprint.source && blueprint.source.url
      ? blueprint.source.url : '';
    var index = indexComponents(blueprint);
    var collected = collectObservations(blueprint, index);
    var limitations = [];

    /* Merge non-variant observations by cleaned URL (query-string
     * variants stay distinct unless identical after cleaning). */
    var groups = [];
    var byKey = {};
    var variantObservations = [];
    collected.observations.forEach(function (obs) {
      if (obs.variant && obs.variant_component_id) {
        variantObservations.push(obs);
        return;
      }
      var key = observationKey(obs, sourceUrl);
      var group = byKey[key];
      if (!group) {
        group = {
          key: key, observations: [], kinds: [], usages: [],
          usageKeys: {}, variants: [], variantKeys: {},
          flat_ids: [], contexts: [], visibilities: [],
          stripped_parameters: [], font_faces: [],
          declared_types: [], sizes: [],
          intrinsic: null, rendered: null, alt: null,
          alt_present: false, carried_record: null,
          carried_variants: [], css_references: [],
          css_origin_classes: [], declared_licence: null,
          svg_roles: []
        };
        byKey[key] = group;
        groups.push(group);
      }
      group.observations.push(obs);
      uniquePush(group.kinds, obs.kind);
      if (obs.flat_id) uniquePush(group.flat_ids, obs.flat_id);
      if (obs.context) uniquePush(group.contexts, obs.context);
      arr(obs.all_contexts).forEach(function (context) {
        uniquePush(group.contexts, context);
      });
      if (obs.css_translation) {
        var cssKey = [obs.css_translation.translation_id,
          obs.url, obs.css_translation.origin_class].join('|');
        if (!group.css_references.some(function (ref) {
          return ref._key === cssKey;
        })) {
          group.css_references.push(Object.assign(
            { _key: cssKey }, obs.css_translation));
        }
      }
      if (obs.css_origin_class) {
        uniquePush(group.css_origin_classes, obs.css_origin_class);
      }
      if (obs.declared_licence && !group.declared_licence) {
        group.declared_licence = obs.declared_licence;
      }
      if (obs.svg_role) uniquePush(group.svg_roles, obs.svg_role);
      if (obs.visibility) {
        uniquePush(group.visibilities, obs.visibility);
      }
      arr(obs.stripped_parameters).forEach(function (name) {
        uniquePush(group.stripped_parameters, name);
      });
      if (obs.declared_type) {
        uniquePush(group.declared_types, obs.declared_type);
      }
      if (obs.sizes) uniquePush(group.sizes, obs.sizes);
      if (obs.font) {
        var fontKey = [obs.font.family, obs.font.weight,
          obs.font.style].join('|');
        if (!group.font_faces.some(function (f) {
          return [f.family, f.weight, f.style].join('|') === fontKey;
        })) {
          group.font_faces.push(obs.font);
        }
      }
      if (obs.carried_record) {
        group.carried_record = obs.carried_record;
        group.carried_variants = obs.carried_variants || [];
        arr(obs.carried_usages).forEach(function (usage) {
          var k = usageKey(usage);
          if (!group.usageKeys[k]) {
            group.usageKeys[k] = true;
            group.usages.push(usage);
          }
        });
      }
      if (obs.alt_present && obs.alt !== undefined &&
          obs.alt !== null) {
        group.alt_present = true;
        if (group.alt === null || (!trim(group.alt) &&
            trim(obs.alt))) {
          group.alt = obs.alt;
        }
      }
      if (obs.intrinsic &&
          (obs.intrinsic.width || obs.intrinsic.height)) {
        if (!group.intrinsic) group.intrinsic = obs.intrinsic;
      }
      if (obs.rendered &&
          (obs.rendered.width || obs.rendered.height)) {
        var area = (obs.rendered.width || 0) *
          (obs.rendered.height || 0);
        var currentArea = group.rendered
          ? (group.rendered.width || 0) *
            (group.rendered.height || 0) : -1;
        if (area > currentArea) group.rendered = obs.rendered;
      }
      /* Usages: one per component sighting. A flat entry sighted
       * through several component references lists every location. */
      if (obs.carried_record && obs.carried_usages &&
          obs.carried_usages.length) {
        /* Carried usages already name every location; adding the
         * re-map sighting would duplicate them. */
        return;
      }
      var componentIds = obs.component_ids &&
          obs.component_ids.length
        ? obs.component_ids
        : (obs.component_id ? [obs.component_id] : [null]);
      componentIds.forEach(function (componentId) {
        var sighting = Object.assign({}, obs,
          { component_id: componentId });
        var usage = usageFor(sighting, index);
        var k = usageKey(usage);
        if (!group.usageKeys[k]) {
          group.usageKeys[k] = true;
          group.usages.push(usage);
        }
      });
    });

    /* Attach variants to the primary record of their component.
     * The primary is the non-variant image/video group sighted on
     * that component; an orphan variant becomes its own record
     * rather than being dropped. */
    function primaryGroupFor(componentId, variantKind) {
      var candidates = groups.filter(function (group) {
        return group.observations.some(function (obs) {
          return obs.component_id === componentId &&
            (variantKind === 'video'
              ? obs.kind === 'video'
              : obs.kind === 'image' || obs.kind === 'poster');
        });
      });
      return candidates[0] || null;
    }
    variantObservations.forEach(function (obs) {
      var primary = primaryGroupFor(obs.variant_component_id,
        obs.variant_kind);
      if (!primary) {
        /* Orphan: promote to a primary observation group. */
        var key = observationKey(obs, sourceUrl);
        if (!byKey[key]) {
          var group = {
            key: key, observations: [obs], kinds: [obs.kind],
            usages: [usageFor(obs, index)], usageKeys: {},
            variants: [], variantKeys: {},
            flat_ids: obs.flat_id ? [obs.flat_id] : [],
            contexts: obs.context ? [obs.context] : [],
            visibilities: obs.visibility ? [obs.visibility] : [],
            stripped_parameters: arr(obs.stripped_parameters),
            font_faces: [], declared_types:
              obs.declared_type ? [obs.declared_type] : [],
            sizes: obs.sizes ? [obs.sizes] : [],
            intrinsic: obs.intrinsic || null,
            rendered: obs.rendered || null,
            alt: obs.alt_present ? obs.alt : null,
            alt_present: !!obs.alt_present,
            carried_record: null, carried_variants: [],
            css_references: [], css_origin_classes: [],
            declared_licence: obs.declared_licence || null,
            svg_roles: obs.svg_role ? [obs.svg_role] : []
          };
          group.usageKeys[usageKey(group.usages[0])] = true;
          byKey[key] = group;
          groups.push(group);
        }
        return;
      }
      var variantKey = [obs.url, obs.descriptor || '',
        obs.context].join('|');
      if (primary.variantKeys[variantKey]) {
        var existing = primary.variants.filter(function (v) {
          return [v.url, v.descriptor || '', v.context]
            .join('|') === variantKey;
        })[0];
        if (existing && obs.flat_id) {
          uniquePush(existing.flat_ids, obs.flat_id);
        }
        if (existing && obs.current) existing.current = true;
        return;
      }
      primary.variantKeys[variantKey] = true;
      var resolved = obs.url && !isDataUrl(obs.url)
        ? parseUrl(obs.url, sourceUrl || undefined) : null;
      primary.variants.push({
        url: obs.url,
        resolved_url: resolved && resolved.href !== obs.url &&
            resolved.hostname !== 'pixelforge.invalid'
          ? resolved.href : null,
        descriptor: obs.descriptor || '',
        sizes: obs.sizes || '',
        media: obs.media || '',
        declared_type: obs.declared_type || null,
        context: obs.context || '',
        current: obs.current === true ||
          primary.observations.some(function (o) {
            return o.url === obs.url;
          }),
        stripped_parameters: arr(obs.stripped_parameters),
        possibly_expired: arr(obs.stripped_parameters).length > 0,
        evidence: 'Source',
        flat_ids: obs.flat_id ? [obs.flat_id] : []
      });
      if (obs.flat_id) uniquePush(primary.flat_ids, obs.flat_id);
      /* A variant declared type describes the variant file, never
       * the primary record format. */
    });

    /* Finalize groups into records, applying exclusion and cap. */
    var records = [];
    var excluded = [];
    var truncated = [];
    var referenceMap = {};
    var recordSeq = 0;
    var excludedSeq = 0;

    groups.forEach(function (group) {
      var first = group.observations[0];
      var url = first.url || '';
      var kind = group.kinds.slice().sort(function (a, b) {
        return (KIND_PRECEDENCE[b] || 0) -
          (KIND_PRECEDENCE[a] || 0);
      })[0] || 'image';
      /* Declared favicon sizes are Source dimensions when nothing
       * was measured. */
      var intrinsic = group.intrinsic;
      var intrinsicEvidence = intrinsic ? 'Measured' : 'Not Detected';
      var intrinsicBasis = intrinsic
        ? 'natural/video/viewBox size measured at capture'
        : 'no intrinsic size was measured at capture';
      if (!intrinsic && group.sizes.length) {
        var sizeMatch = group.sizes[0].match(/(\d+)x(\d+)/);
        if (sizeMatch) {
          intrinsic = { width: Number(sizeMatch[1]),
            height: Number(sizeMatch[2]) };
          intrinsicEvidence = 'Source';
          intrinsicBasis = 'declared sizes attribute "' +
            group.sizes[0] + '" recorded at capture';
        }
      }
      group.intrinsic = intrinsic;
      group.alt = group.alt_present ? (group.alt || '') : null;
      var exclusion = exclusionFor(group);
      var isTruncated =
        records.length + excluded.length >= cap;
      if (isTruncated) {
        truncated.push(group);
        group.flat_ids.forEach(function (flatId) {
          referenceMap[flatId] = { asset_id: null,
            excluded: false, truncated: true };
        });
        return;
      }
      var assetId = exclusion
        ? 'excluded-asset-' + (++excludedSeq)
        : 'asset-' + (++recordSeq);
      group.flat_ids.forEach(function (flatId) {
        referenceMap[flatId] = { asset_id: assetId,
          excluded: !!exclusion, truncated: false };
      });
      var resolved = url && !isDataUrl(url) &&
          !/^blob:/i.test(url)
        ? parseUrl(url, sourceUrl || undefined) : null;
      var resolvedUrl = resolved && resolved.href !== url &&
          resolved.hostname !== 'pixelforge.invalid'
        ? resolved.href : null;
      var format = first.css_value
        ? {
          file_type: { value: 'css-gradient',
            evidence: 'Measured',
            basis: 'CSS gradient recorded from computed style; ' +
              'generated by CSS, there is no file' },
          mime_type: { value: null, evidence: 'Not Detected',
            basis: 'generated CSS has no MIME type' }
        }
        : formatFor(url, group.declared_types[0], kind);
      var carried = group.carried_record;
      var download = carried && isObj(carried.download)
        ? carried.download : null;
      var status;
      if (carried && carried.download_status &&
          DOWNLOAD_STATUSES.indexOf(carried.download_status) !== -1) {
        status = carried.download_status;
        if ((status === 'downloaded' ||
            status === 'downloadable' ||
            status === 'restricted' || status === 'missing') &&
            !download) {
          limitations.push('Asset ' + assetId + ' claimed ' +
            status + ' without a download record; status was ' +
            'reset to the discovery status instead of repeating ' +
            'the claim.');
          status = initialDownloadStatus({
            kind: kind, source_url: url,
            css_value: first.css_value });
        }
      } else {
        status = initialDownloadStatus({
          kind: kind, source_url: url,
          css_value: first.css_value });
      }
      /* Provenance is recomputed every build so Group E2 fields
       * stay current on a re-map; a page-declared licence carried
       * from the previous record is preserved as Source text. An
       * unknown-origin CSS label downgrades origin only when the
       * CSS reference is the asset's only sighting. */
      var cssUnknownOnly =
        group.css_origin_classes.indexOf('unknown-origin') !== -1 &&
        group.observations.every(function (o) {
          return o.context === 'css-url' || !!o.carried_record;
        });
      var provenance = provenanceFor(url, sourceUrl, {
        declared_licence: group.declared_licence,
        css_origin_class: cssUnknownOnly ? 'unknown-origin' : null
      });
      var variants = group.variants.slice();
      group.carried_variants.forEach(function (variant) {
        if (!variants.some(function (v) {
          return v.url === variant.url &&
            (v.descriptor || '') === (variant.descriptor || '');
        })) {
          variants.push(variant);
        }
      });
      var evidenceLabel = first.css_value ? 'Measured'
        : url ? (group.observations.some(function (o) {
            return o.evidence === 'Measured';
          }) ? 'Measured' : 'Source')
        : 'Source';
      var fontFaces = group.font_faces.map(function (face) {
        return {
          family: face.family,
          weight: face.weight || null,
          style: face.style || null,
          host_class: face.host_class ||
            (provenance.origin_class === 'same-origin'
              ? 'self-hosted'
              : provenance.origin_class === 'cross-origin'
                ? 'external' : provenance.origin_class),
          embedded: face.embedded === true
        };
      });
      var classification = classifyAsset({
        kind: kind, contexts: group.contexts,
        used_in: group.usages, source_url: url, alt: group.alt,
        rendered: group.rendered, intrinsic: intrinsic,
        font_faces: fontFaces, svg_roles: group.svg_roles,
        css_value_kind: first.css_value ? 'gradient' : null
      });
      var destination = destinationFor({
        kind: kind, classification: classification,
        contexts: group.contexts, source_url: url,
        alt: group.alt, rendered: group.rendered,
        variants: variants, font_faces: fontFaces,
        provenance: provenance, file_type: format.file_type,
        css_value_kind: first.css_value ? 'gradient' : null,
        possibly_expired: group.stripped_parameters.length > 0,
        stripped_parameters: group.stripped_parameters
      }, opts);
      var translationRefs = [];
      group.css_references.forEach(function (ref) {
        if (ref.translation_id) {
          uniquePush(translationRefs, ref.translation_id);
        }
      });
      var confidence = !url && kind !== 'svg' && !first.css_value
        ? 'Low'
        : group.usages.some(function (u) {
            return u.location !== 'unknown';
          }) ? (intrinsic || kind === 'font' ? 'High' : 'Medium')
        : 'Low';
      var record = {
        asset_id: assetId,
        id: assetId,
        kind: kind,
        source_url: url,
        url: url,
        resolved_url: resolvedUrl,
        file_type: format.file_type,
        mime_type: format.mime_type,
        intrinsic: {
          width: intrinsic ? intrinsic.width : null,
          height: intrinsic ? intrinsic.height : null,
          evidence: intrinsicEvidence,
          basis: intrinsicBasis
        },
        rendered: {
          width: group.rendered ? group.rendered.width : null,
          height: group.rendered ? group.rendered.height : null,
          evidence: group.rendered ? 'Measured' : 'Not Detected',
          basis: group.rendered
            ? 'largest rendered bounding box measured at capture; ' +
              'per-usage rendered sizes are on used_in entries'
            : 'no rendered size was measured at capture'
        },
        file_size: download &&
            typeof download.bytes === 'number'
          ? download.bytes : null,
        alt: group.alt,
        used_in: group.usages,
        classification: classification,
        variants: variants,
        download_status: status,
        download: download,
        provenance: provenance,
        suggested_elementor_target: destination,
        translation_refs: translationRefs,
        url_warnings: [],
        stripped_parameters: group.stripped_parameters,
        possibly_expired: group.stripped_parameters.length > 0,
        details: {
          contexts: group.contexts,
          also_kinds: group.kinds.filter(function (k) {
            return k !== kind;
          }),
          visibility: group.visibilities,
          declared_types: group.declared_types,
          sizes: group.sizes,
          font_faces: fontFaces,
          css_references: group.css_references.map(function (ref) {
            return {
              translation_id: ref.translation_id,
              decision_ref: ref.decision_ref,
              hierarchy_path: ref.hierarchy_path,
              origin_class: ref.origin_class,
              label: ref.label
            };
          }),
          css_origin_class: cssUnknownOnly
            ? 'unknown-origin'
            : group.css_origin_classes[0] || null,
          declared_licence: group.declared_licence,
          svg_roles: group.svg_roles,
          css_value_kind: first.css_value ? 'gradient' : null,
          css_value: first.css_value || null,
          svg_role: first.svg_role || null,
          markup_status: first.markup_status || null,
          markup_bytes: first.markup_bytes !== undefined
            ? first.markup_bytes : null,
          flat_ids: group.flat_ids
        },
        evidence: {
          label: evidenceLabel,
          basis: 'discovery sightings merged by cleaned URL; ' +
            'attributes are Source, currentSrc and dimensions ' +
            'are Measured, format and provenance are labelled ' +
            'per field',
          fields: {
            source_url: url ? evidenceLabel : 'Not Detected',
            intrinsic: intrinsicEvidence,
            rendered: group.rendered ? 'Measured' : 'Not Detected',
            file_type: format.file_type.evidence,
            mime_type: format.mime_type.evidence,
            file_size: download ? 'Measured' : 'Not Detected',
            classification: classification.evidence,
            suggested_elementor_target: destination.evidence,
            provenance: provenance.evidence
          }
        },
        confidence: confidence
      };
      record.url_warnings = downloadWarnings(record);
      if (exclusion) {
        record.exclusion = exclusion;
        excluded.push(record);
      } else {
        records.push(record);
      }
      group.record = record;
    });

    /* Variant URLs that are also standalone records cross-reference
     * that record instead of duplicating it. */
    var recordByUrl = {};
    records.concat(excluded).forEach(function (record) {
      if (record.source_url) recordByUrl[record.source_url] = record;
    });
    records.forEach(function (record) {
      record.variants.forEach(function (variant) {
        var target = recordByUrl[variant.url];
        variant.asset_id = target && target !== record
          ? target.asset_id : null;
      });
    });

    /* Discovery honesty carried from capture (Group C5). */
    var discovery = blueprint.capture_record &&
        isObj(blueprint.capture_record.asset_discovery)
      ? blueprint.capture_record.asset_discovery : null;
    var notDetected = discovery ? arr(discovery.not_detected) : [];
    notDetected.forEach(function (entry) {
      if (entry && entry.reason) {
        limitations.push('Asset discovery Not Detected (' +
          (entry.kind || 'unknown') + '): ' + entry.reason);
      }
    });
    var captureTruncated = discovery &&
        typeof discovery.truncated_count === 'number'
      ? discovery.truncated_count : 0;
    var truncatedCount = truncated.length + captureTruncated;
    if (truncatedCount > 0) {
      limitations.push('Asset library cap reached: ' +
        truncatedCount + ' discovered asset(s) were truncated ' +
        'at the ' + cap + '-record cap and are not in the ' +
        'library; the truncation is recorded, not silent.');
    }
    var familiesWithFile = {};
    records.concat(excluded).forEach(function (record) {
      arr(record.details && record.details.font_faces)
        .forEach(function (face) {
          familiesWithFile[face.family] = true;
        });
    });
    var familiesWithoutFile =
      collected.fontFamiliesWithoutFile.filter(function (family) {
        return !familiesWithFile[family];
      });
    if (familiesWithoutFile.length) {
      limitations.push(familiesWithoutFile.length +
        ' font family name(s) were used with no declared ' +
        '@font-face file recorded (' +
        familiesWithoutFile.join(', ') +
        '); they stay in the fonts inventory and have no asset ' +
        'record because no file was discovered.');
    }
    /* Group G: labelled CSS url() references are merged above;
     * count them and flag the unknown-origin remainder honestly. */
    var cssLabels = 0;
    var cssUnknownOrigin = 0;
    var cssReferenceMap = {};
    groups.forEach(function (group) {
      group.css_references.forEach(function (ref) {
        cssLabels++;
        if (ref.origin_class === 'unknown-origin') {
          cssUnknownOrigin++;
        }
        cssReferenceMap[ref._key] = group.record
          ? { asset_id: group.record.asset_id,
              excluded: !!group.record.exclusion,
              truncated: false }
          : { asset_id: null, excluded: false, truncated: true };
      });
    });
    if (cssUnknownOrigin > 0) {
      limitations.push(cssUnknownOrigin + ' CSS url() asset(s) ' +
        'have unknown origin (Phase 4 label preserved); they ' +
        'are not verified target assets and carry hotlink and ' +
        'licence warnings on their records.');
    }
    var possiblyExpiredCount = records.filter(function (r) {
      return r.possibly_expired;
    }).length;
    if (possiblyExpiredCount > 0) {
      limitations.push(possiblyExpiredCount + ' asset URL(s) ' +
        'are labelled possibly expired or restricted because ' +
        'token/signature parameters were stripped; stripped ' +
        'values are never restored.');
    }
    if (excluded.length) {
      limitations.push(excluded.length + ' tracking/hidden ' +
        'asset(s) were excluded from the library proper and are ' +
        'recorded in the excluded list with reasons (decision D5).');
    }

    var countsByKind = {};
    var countsByStatus = {};
    var countsByClassification = {};
    var countsByLocation = {};
    var crossOrigin = 0;
    var unknownOrigin = 0;
    records.forEach(function (record) {
      countsByKind[record.kind] =
        (countsByKind[record.kind] || 0) + 1;
      countsByStatus[record.download_status] =
        (countsByStatus[record.download_status] || 0) + 1;
      var classValue = record.classification &&
        record.classification.value;
      if (classValue) {
        countsByClassification[classValue] =
          (countsByClassification[classValue] || 0) + 1;
      }
      if (record.provenance.origin_class === 'cross-origin') {
        crossOrigin++;
      }
      if (record.provenance.origin_class === 'unknown') {
        unknownOrigin++;
      }
      var seenLocations = {};
      record.used_in.forEach(function (usage) {
        var key = usage.location === 'section'
          ? 'section:' + (usage.section_name || usage.section_id ||
              'unnamed')
          : usage.location;
        if (!seenLocations[key]) {
          seenLocations[key] = true;
          countsByLocation[key] = (countsByLocation[key] || 0) + 1;
        }
      });
    });

    var groupsByLocation = { header: [], footer: [], page: [],
      unknown: [], sections: {} };
    records.forEach(function (record) {
      var seen = {};
      record.used_in.forEach(function (usage) {
        var bucket;
        if (usage.location === 'section') {
          var name = usage.section_name || usage.section_id ||
            'Unnamed section';
          groupsByLocation.sections[name] =
            groupsByLocation.sections[name] || [];
          bucket = groupsByLocation.sections[name];
        } else {
          bucket = groupsByLocation[usage.location] ||
            groupsByLocation.unknown;
        }
        var key = usage.location + '|' +
          (usage.section_name || '');
        if (!seen[key]) {
          seen[key] = true;
          bucket.push(record.asset_id);
        }
      });
    });

    var summary = {
      status: 'recorded',
      kind: 'derived',
      evidence: 'Inferred',
      confidence: notDetected.length || truncatedCount
        ? 'Low' : 'Medium',
      reason: 'Asset Library normalized from capture discovery ' +
        '(flat asset list, component media, declared @font-face ' +
        'inventory and labelled CSS url() references) by ' +
        'cleaned-URL deduplication, classified with a named ' +
        'basis, with provenance/licence honesty and Elementor ' +
        'destination instructions. No asset file was fetched ' +
        'or downloaded; statuses are not_verified or ' +
        'inline/generated/embed until a user-triggered ' +
        'download records a real outcome, and licence stays ' +
        LICENCE_NOTE + '.',
      total: records.length,
      excluded_count: excluded.length,
      counts_by_kind: countsByKind,
      counts_by_status: countsByStatus,
      counts_by_classification: countsByClassification,
      counts_by_location: countsByLocation,
      cross_origin_count: crossOrigin,
      unknown_origin_count: unknownOrigin,
      possibly_expired_count: possiblyExpiredCount,
      truncated_count: truncatedCount,
      cap: { limit: cap, hit: truncatedCount > 0 },
      font_families_without_file: familiesWithoutFile,
      css_url_labels_merged: cssLabels,
      css_url_labels_pending: 0,
      css_unknown_origin_count: cssUnknownOrigin,
      not_detected: notDetected,
      limitations: limitations
    };

    return {
      records: records,
      excluded: excluded,
      summary: summary,
      groups: groupsByLocation,
      limitations: limitations,
      reference_map: referenceMap,
      css_reference_map: cssReferenceMap
    };
  }

  /* Apply the library to a Blueprint (mapping time, Group B3):
   * blueprint.assets becomes the library records, the summary with
   * excluded list and grouping lands beside it as asset_library,
   * and component/pseudo asset_refs are remapped to library ids.
   * References to excluded assets move to asset_refs_excluded so
   * they are marked, not dangling (Group D4). */
  function applyAssetLibrary(blueprint, opts) {
    var library = buildAssetLibrary(blueprint, opts);
    if (!isObj(blueprint)) return library;
    blueprint.assets = library.records;
    blueprint.asset_library = Object.assign({}, library.summary, {
      excluded: library.excluded,
      groups: library.groups
    });
    /* Group G2: translation records name the asset id each
     * labelled url() resolved to; asset records name the
     * translation records back (translation_refs). Excluded and
     * truncated resolutions are stamped as such, never dangling. */
    var translations = blueprint.css_translations &&
        arr(blueprint.css_translations.translations);
    (translations || []).forEach(function (record) {
      if (!isObj(record)) return;
      var refs = [];
      arr(record.sanitization &&
        record.sanitization.url_labels).forEach(function (label) {
        if (!isObj(label) || !label.url) return;
        var url = isDataUrl(label.url)
          ? 'data:' + (dataMime(label.url) || 'image/png')
          : label.url;
        var key = [record.id || null, url,
          label.origin_class || null].join('|');
        var mapped = library.css_reference_map[key];
        if (mapped) {
          label.asset_id = mapped.asset_id;
          label.asset_status = mapped.truncated ? 'truncated'
            : mapped.excluded ? 'excluded' : 'in-library';
          if (mapped.asset_id) uniquePush(refs, mapped.asset_id);
        } else {
          label.asset_id = null;
          label.asset_status = 'unresolved';
        }
      });
      if (refs.length) record.asset_refs = refs;
    });
    var index = indexComponents(blueprint);
    Object.keys(index.byId).forEach(function (id) {
      var comp = index.byId[id].comp;
      function remap(refs) {
        var kept = [];
        var excludedRefs = [];
        var truncatedRefs = [];
        arr(refs).forEach(function (ref) {
          if (typeof ref !== 'string') return;
          var mapped = library.reference_map[ref];
          if (!mapped) {
            /* Already a library id, or an unknown reference kept
             * verbatim so validation can fail it by name. */
            if (kept.indexOf(ref) === -1) kept.push(ref);
            return;
          }
          if (mapped.truncated) {
            if (truncatedRefs.indexOf(ref) === -1) {
              truncatedRefs.push(ref);
            }
          } else if (mapped.excluded) {
            if (excludedRefs.indexOf(mapped.asset_id) === -1) {
              excludedRefs.push(mapped.asset_id);
            }
          } else if (kept.indexOf(mapped.asset_id) === -1) {
            kept.push(mapped.asset_id);
          }
        });
        return { kept: kept, excluded: excludedRefs,
          truncated: truncatedRefs };
      }
      if (Array.isArray(comp.asset_refs)) {
        var result = remap(comp.asset_refs);
        if (result.kept.length) comp.asset_refs = result.kept;
        else delete comp.asset_refs;
        if (result.excluded.length) {
          comp.asset_refs_excluded = result.excluded;
        }
        if (result.truncated.length) {
          comp.asset_refs_truncated = result.truncated;
        }
      }
      if (isObj(comp.pseudo)) {
        ['before', 'after'].forEach(function (which) {
          var pseudo = comp.pseudo[which];
          if (!pseudo || !Array.isArray(pseudo.asset_refs)) return;
          var pseudoResult = remap(pseudo.asset_refs);
          pseudo.asset_refs = pseudoResult.kept;
          if (pseudoResult.excluded.length) {
            pseudo.asset_refs_excluded = pseudoResult.excluded;
          }
          if (pseudoResult.truncated.length) {
            pseudo.asset_refs_truncated = pseudoResult.truncated;
          }
        });
      }
    });
    return library;
  }

  /* ---------------------------------------------------------------- */
  /* Group H: manifest export (JSON + CSV) and reference            */
  /* resolution. Pure: building a manifest never fetches, never     */
  /* mutates the Blueprint, and carries no timestamp so identical   */
  /* input produces identical output.                              */
  /* ---------------------------------------------------------------- */
  function sortedCounts(records, pick) {
    var counts = {};
    records.forEach(function (record) {
      var key = pick(record);
      if (key) counts[key] = (counts[key] || 0) + 1;
    });
    var sorted = {};
    Object.keys(counts).sort().forEach(function (key) {
      sorted[key] = counts[key];
    });
    return sorted;
  }

  function assetIdOrder(a, b) {
    function rank(record) {
      var match = str(record.asset_id)
        .match(/^(excluded-asset|asset)-(\d+)$/);
      if (!match) return [2, 0, str(record.asset_id)];
      return [match[1] === 'asset' ? 0 : 1,
        Number(match[2]), ''];
    }
    var ra = rank(a);
    var rb = rank(b);
    if (ra[0] !== rb[0]) return ra[0] - rb[0];
    if (ra[1] !== rb[1]) return ra[1] - rb[1];
    return ra[2] < rb[2] ? -1 : ra[2] > rb[2] ? 1 : 0;
  }

  function manifestEntry(record) {
    return {
      asset_id: record.asset_id,
      kind: record.kind,
      classification: record.classification || null,
      source_url: record.source_url,
      resolved_url: record.resolved_url || null,
      file_type: record.file_type || null,
      mime_type: record.mime_type || null,
      intrinsic: record.intrinsic || null,
      rendered: record.rendered || null,
      file_size: typeof record.file_size === 'number'
        ? record.file_size : null,
      alt: record.alt === undefined ? null : record.alt,
      used_in: arr(record.used_in),
      variants: arr(record.variants),
      download_status: record.download_status,
      download: record.download || null,
      provenance: record.provenance || null,
      licence_note: LICENCE_NOTE,
      suggested_elementor_target:
        record.suggested_elementor_target || null,
      stripped_parameters: arr(record.stripped_parameters),
      possibly_expired: record.possibly_expired === true,
      url_warnings: arr(record.url_warnings),
      translation_refs: arr(record.translation_refs),
      exclusion: record.exclusion || null,
      evidence: record.evidence || null,
      confidence: record.confidence || null
    };
  }

  function cleanExportUrl(url) {
    if (privacy && privacy.sanitizeRecordedUrl) {
      return privacy.sanitizeRecordedUrl(url);
    }
    return String(url).replace(
      /([?&#])(access[_-]?token|auth[_-]?token|token|secret|password|passwd|pwd|api[_-]?key|session[_-]?id|sid|signature|sig|jwt|csrf|nonce|otp)=[^&#]*/gi,
      '$1$2=<stripped>');
  }

  function buildManifest(blueprint, opts) {
    blueprint = isObj(blueprint) ? blueprint : {};
    var records;
    var excluded;
    var limitations;
    var derivedFrom;
    var libraryRecords = arr(blueprint.assets).filter(
      function (entry) {
        return isObj(entry) && entry.asset_id && entry.kind &&
          'source_url' in entry;
      });
    if (libraryRecords.length === arr(blueprint.assets).length &&
        isObj(blueprint.asset_library)) {
      records = libraryRecords;
      excluded = arr(blueprint.asset_library.excluded);
      limitations = arr(blueprint.asset_library.limitations);
      derivedFrom = 'asset library records already on the ' +
        'Blueprint (mapping applied them)';
    } else {
      var library = buildAssetLibrary(blueprint, opts);
      records = library.records;
      excluded = library.excluded;
      limitations = library.limitations;
      derivedFrom = 'asset library derived from capture ' +
        'discovery for this manifest; the Blueprint was not ' +
        'mutated and no asset file was fetched';
    }
    var assets = records.slice().sort(assetIdOrder)
      .map(manifestEntry);
    var excludedEntries = excluded.slice().sort(assetIdOrder)
      .map(manifestEntry);
    return {
      manifest_version: MANIFEST_VERSION,
      kind: 'pixelforge-asset-manifest',
      schema_version: blueprint.schema_version || null,
      capture_id: blueprint.capture_id || null,
      source: {
        /* Phase 6 privacy: token-bearing parameters never
         * reach an exported manifest. */
        url: blueprint.source && blueprint.source.url
          ? cleanExportUrl(blueprint.source.url) : null,
        title: blueprint.source && blueprint.source.title
          ? blueprint.source.title : null
      },
      generated_from: {
        evidence: 'Inferred',
        basis: derivedFrom,
        deterministic: true,
        note: 'No generation timestamp is recorded, so the ' +
          'same Blueprint always produces the same manifest. ' +
          'No asset file was fetched or downloaded to build it.'
      },
      licence_note: LICENCE_NOTE,
      hotlink_warning: 'Never hotlink source files on the ' +
        'target site. Upload your own authorized copy of each ' +
        'asset to the target Media Library; licence for every ' +
        'asset is ' + LICENCE_NOTE + '.',
      summary: {
        total: assets.length,
        excluded_count: excludedEntries.length,
        counts_by_kind: sortedCounts(assets, function (a) {
          return a.kind;
        }),
        counts_by_status: sortedCounts(assets, function (a) {
          return a.download_status;
        }),
        counts_by_classification: sortedCounts(assets,
          function (a) {
            return a.classification && a.classification.value;
          }),
        cross_origin_count: assets.filter(function (a) {
          return a.provenance &&
            a.provenance.origin_class === 'cross-origin';
        }).length,
        unknown_origin_count: assets.filter(function (a) {
          return a.provenance &&
            a.provenance.origin_class === 'unknown';
        }).length,
        possibly_expired_count: assets.filter(function (a) {
          return a.possibly_expired;
        }).length
      },
      assets: assets,
      excluded: excludedEntries,
      limitations: limitations.slice()
    };
  }

  function csvCell(value) {
    var text = value === null || value === undefined
      ? '' : String(value);
    if (/[",\r\n]/.test(text)) {
      return '"' + text.replace(/"/g, '""') + '"';
    }
    return text;
  }

  function manifestToCsv(manifest) {
    manifest = isObj(manifest) ? manifest : { assets: [] };
    var lines = [MANIFEST_CSV_COLUMNS.join(',')];
    arr(manifest.assets).forEach(function (asset) {
      var target = isObj(asset.suggested_elementor_target)
        ? asset.suggested_elementor_target : {};
      var provenance = isObj(asset.provenance)
        ? asset.provenance : {};
      var row = {
        asset_id: asset.asset_id,
        kind: asset.kind,
        classification: asset.classification &&
          asset.classification.value,
        source_url: asset.source_url,
        resolved_url: asset.resolved_url,
        file_type: asset.file_type && asset.file_type.value,
        mime_type: asset.mime_type && asset.mime_type.value,
        intrinsic_width: asset.intrinsic &&
          asset.intrinsic.width,
        intrinsic_height: asset.intrinsic &&
          asset.intrinsic.height,
        rendered_width: asset.rendered && asset.rendered.width,
        rendered_height: asset.rendered &&
          asset.rendered.height,
        file_size: asset.file_size,
        alt: asset.alt,
        used_in: arr(asset.used_in).map(function (usage) {
          return usage.location +
            (usage.section_name
              ? ' (' + usage.section_name + ')' : '') +
            ': ' + usage.usage +
            (usage.component_id
              ? ' [' + usage.component_id + ']' : '') +
            (usage.translation_id
              ? ' [translation ' + usage.translation_id + ']'
              : '');
        }).join('; '),
        download_status: asset.download_status,
        origin_class: provenance.origin_class,
        host: provenance.host,
        hotlink_risk: provenance.hotlink_risk === null ||
            provenance.hotlink_risk === undefined
          ? '' : String(provenance.hotlink_risk),
        licence_note: LICENCE_NOTE,
        suggested_widget: target.widget,
        suggested_control: target.control,
        destination_instruction: target.instruction,
        variants: arr(asset.variants).map(function (variant) {
          return variant.url +
            (variant.descriptor
              ? ' (' + variant.descriptor + ')' : '');
        }).join(' | '),
        stripped_parameters:
          arr(asset.stripped_parameters).join(' '),
        possibly_expired: String(asset.possibly_expired === true),
        translation_refs: arr(asset.translation_refs).join(' '),
        evidence: asset.evidence && asset.evidence.label,
        confidence: asset.confidence
      };
      lines.push(MANIFEST_CSV_COLUMNS.map(function (column) {
        return csvCell(row[column]);
      }).join(','));
    });
    return lines.join('\r\n') + '\r\n';
  }

  function buildManifestCsv(blueprint, opts) {
    return manifestToCsv(buildManifest(blueprint, opts));
  }

  /* Group H3: every asset reference in the Blueprint (component
   * and pseudo refs, variant cross-refs, translation label refs,
   * grouping ids) and, when supplied, in the prompt text must
   * resolve to exactly one manifest entry. Unresolved references
   * are named failures, never silent gaps. */
  function checkReferenceResolution(blueprint, opts) {
    opts = opts || {};
    blueprint = isObj(blueprint) ? blueprint : {};
    var manifest = isObj(opts.manifest)
      ? opts.manifest : buildManifest(blueprint, opts);
    var errors = [];
    var manifestIds = {};
    var excludedIds = {};
    arr(manifest.assets).forEach(function (asset) {
      if (manifestIds[asset.asset_id]) {
        errors.push('manifest lists asset ' + asset.asset_id +
          ' more than once');
      }
      manifestIds[asset.asset_id] = true;
    });
    arr(manifest.excluded).forEach(function (asset) {
      if (manifestIds[asset.asset_id] ||
          excludedIds[asset.asset_id]) {
        errors.push('manifest lists excluded asset ' +
          asset.asset_id + ' more than once');
      }
      excludedIds[asset.asset_id] = true;
    });
    var checked = { component_refs: 0, pseudo_refs: 0,
      variant_refs: 0, translation_refs: 0, group_refs: 0,
      prompt_refs: 0, manifest_assets: arr(manifest.assets).length,
      manifest_excluded: arr(manifest.excluded).length };
    var index = indexComponents(blueprint);
    Object.keys(index.byId).forEach(function (id) {
      var comp = index.byId[id].comp;
      arr(comp.asset_refs).forEach(function (ref) {
        checked.component_refs++;
        if (!manifestIds[ref]) {
          errors.push(id + ' asset_refs reference ' + ref +
            ' resolves to no manifest entry' +
            (excludedIds[ref]
              ? ' (it is an excluded asset and belongs in ' +
                'asset_refs_excluded)' : ''));
        }
      });
      arr(comp.asset_refs_excluded).forEach(function (ref) {
        checked.component_refs++;
        if (!excludedIds[ref]) {
          errors.push(id + ' asset_refs_excluded reference ' +
            ref + ' resolves to no excluded manifest entry');
        }
      });
      if (isObj(comp.pseudo)) {
        ['before', 'after'].forEach(function (which) {
          var pseudo = comp.pseudo[which];
          arr(pseudo && pseudo.asset_refs).forEach(
            function (ref) {
              checked.pseudo_refs++;
              if (!manifestIds[ref] && !excludedIds[ref]) {
                errors.push(id + ' pseudo ' + which +
                  ' asset_refs reference ' + ref +
                  ' resolves to no manifest entry');
              }
            });
        });
      }
    });
    arr(manifest.assets).concat(arr(manifest.excluded))
      .forEach(function (asset) {
        arr(asset.variants).forEach(function (variant) {
          if (!variant.asset_id) return;
          checked.variant_refs++;
          if (!manifestIds[variant.asset_id] &&
              !excludedIds[variant.asset_id]) {
            errors.push(asset.asset_id + ' variant reference ' +
              variant.asset_id +
              ' resolves to no manifest entry');
          }
        });
        arr(asset.translation_refs).forEach(function (ref) {
          checked.translation_refs++;
          var translations = blueprint.css_translations &&
              arr(blueprint.css_translations.translations);
          var known = (translations || []).some(
            function (record) { return record.id === ref; });
          if (!known) {
            errors.push(asset.asset_id +
              ' translation_refs reference ' + ref +
              ' resolves to no CSS translation record');
          }
        });
      });
    var translations = blueprint.css_translations &&
        arr(blueprint.css_translations.translations);
    (translations || []).forEach(function (record) {
      arr(record.sanitization &&
        record.sanitization.url_labels).forEach(function (label) {
        if (!label.asset_id) {
          if (label.asset_status === 'truncated') return;
          errors.push('translation ' + (record.id || '?') +
            ' url label ' + label.url +
            ' has no asset_id; it resolves to no manifest entry');
          return;
        }
        checked.translation_refs++;
        if (!manifestIds[label.asset_id] &&
            !excludedIds[label.asset_id]) {
          errors.push('translation ' + (record.id || '?') +
            ' url label reference ' + label.asset_id +
            ' resolves to no manifest entry');
        }
      });
    });
    var groups = blueprint.asset_library &&
      blueprint.asset_library.groups;
    if (isObj(groups)) {
      var groupIds = arr(groups.header).concat(arr(groups.footer),
        arr(groups.page), arr(groups.unknown));
      Object.keys(groups.sections || {}).forEach(function (name) {
        groupIds = groupIds.concat(arr(groups.sections[name]));
      });
      groupIds.forEach(function (ref) {
        checked.group_refs++;
        if (!manifestIds[ref]) {
          errors.push('asset grouping reference ' + ref +
            ' resolves to no manifest entry');
        }
      });
    }
    if (typeof opts.prompt_text === 'string') {
      var seen = {};
      var match;
      var pattern = /\b(?:excluded-asset|asset)-\d+\b/g;
      while ((match = pattern.exec(opts.prompt_text)) !== null) {
        if (seen[match[0]]) continue;
        seen[match[0]] = true;
        checked.prompt_refs++;
        if (!manifestIds[match[0]] && !excludedIds[match[0]]) {
          errors.push('prompt asset reference ' + match[0] +
            ' resolves to no manifest entry');
        }
      }
    }
    return { ok: errors.length === 0, errors: errors,
      checked: checked, manifest: manifest };
  }


  /* ---------------------------------------------------------------- */
  /* Group I1: download safety core (pure). Nothing here requests a   */
  /* file: the URL gate, filename sanitizer, magic-byte validation   */
  /* and SVG sanitizer decide whether a user-triggered download may  */
  /* proceed and whether returned bytes may be saved. The actual     */
  /* request and save are injected seams (downloadAsset below); the  */
  /* popup supplies the real ones, tests supply fabricated ones.     */
  /* ---------------------------------------------------------------- */
  var MAX_DOWNLOAD_BYTES = 50 * 1024 * 1024;
  var NO_FILE_STATUSES = ['generated_css', 'inline_vector',
    'external_embed'];

  /* Private, loopback, link-local, metadata and otherwise internal
   * hosts are refused before any request (v4 21): a recorded asset
   * URL must never turn the extension into a probe of the user's
   * own network. WHATWG URL parsing has already normalized exotic
   * IPv4 spellings (hex, octal, single-number) to dotted quad and
   * IPv4-mapped IPv6 to hex groups before this runs. */
  function isPrivateOrReservedHost(hostname) {
    var host = str(hostname).toLowerCase()
      .replace(/^\[|\]$/g, '').replace(/\.$/, '');
    if (!host) return true;
    if (host === 'localhost' ||
        /\.localhost$/.test(host) ||
        /\.local$/.test(host) ||
        /\.internal$/.test(host) ||
        host === 'metadata.google.internal' ||
        host === 'metadata.google.com') {
      return true;
    }
    if (host.indexOf(':') !== -1) {
      /* IPv6 literal. */
      if (host === '::' || host === '::1') return true;
      var mapped = host.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
      if (mapped) {
        var hi = parseInt(mapped[1], 16);
        var lo = parseInt(mapped[2], 16);
        return isPrivateOrReservedHost(
          (hi >> 8) + '.' + (hi & 255) + '.' +
          (lo >> 8) + '.' + (lo & 255));
      }
      var first = parseInt(host.split(':')[0] || '0', 16);
      if ((first & 0xffc0) === 0xfe80) return true; /* fe80::/10 */
      if ((first & 0xfe00) === 0xfc00) return true; /* fc00::/7 */
      if (host.indexOf('2001:db8:') === 0 ||
          host === '2001:db8::') return true; /* documentation */
      if ((first & 0xff00) === 0xff00) return true; /* multicast */
      return false;
    }
    var v4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
    if (v4) {
      var a = Number(v4[1]); var b = Number(v4[2]);
      if (a === 0 || a === 10 || a === 127) return true;
      if (a === 169 && b === 254) return true; /* link-local/metadata */
      if (a === 172 && b >= 16 && b <= 31) return true;
      if (a === 192 && b === 168) return true;
      if (a === 192 && b === 0) return true; /* 192.0.0.0/24, TEST-NET-1 */
      if (a === 198 && (b === 51 || b === 18 || b === 19)) return true;
      if (a === 203 && b === 0) return true; /* TEST-NET-3 */
      if (a === 100 && b >= 64 && b <= 127) return true; /* CGNAT */
      if (a >= 224) return true; /* multicast and reserved */
      return false;
    }
    /* A single-label hostname (no dot) names an internal machine,
     * never a public asset host. */
    if (host.indexOf('.') === -1) return true;
    return false;
  }

  /* URL gate for one download attempt. Relative URLs resolve
   * against the capture source URL. Token-bearing parameters and
   * userinfo are refused, never stripped-and-used: the recorded
   * URL is already cleaned, so a token here means the record was
   * tampered with or predates the privacy rules. */
  function validateDownloadUrl(url, opts) {
    opts = opts || {};
    var errors = [];
    var text = trim(url);
    if (!text) {
      return { ok: false, url: null,
        errors: ['no source URL is recorded for this asset'] };
    }
    if (isDataUrl(text) || /^blob:/i.test(text)) {
      return { ok: false, url: null, errors: [
        'data/blob URLs are generated or inline content, not a ' +
        'downloadable file (decision D7)'] };
    }
    var parsed = null;
    try {
      parsed = opts.base_url
        ? new URL(text, opts.base_url) : new URL(text);
    } catch (e) {
      return { ok: false, url: null, errors: [
        'the recorded URL cannot be resolved' +
        (opts.base_url ? '' : ' without the capture source URL') +
        ': ' + text] };
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      errors.push('scheme "' + parsed.protocol.replace(':', '') +
        '" is refused; downloads are http/https only');
    }
    if (parsed.username || parsed.password) {
      errors.push('the URL carries userinfo credentials and is ' +
        'refused; credentials are never sent');
    }
    if (isPrivateOrReservedHost(parsed.hostname)) {
      errors.push('host "' + parsed.hostname + '" is private, ' +
        'loopback, link-local or a metadata address and is ' +
        'refused before any request');
    }
    if (tokenBearing(parsed.href)) {
      errors.push('the URL still carries a token-bearing ' +
        'parameter and is refused; stripped values are never ' +
        'restored');
    }
    return { ok: errors.length === 0,
      url: errors.length === 0 ? parsed.href : null,
      hostname: parsed.hostname, errors: errors };
  }

  /* Whether a record may be offered for download at all, and why
   * not when it may not. No-file statuses (generated CSS, inline
   * vector, external embed) are never offered and their status is
   * never overwritten by a download attempt. */
  function downloadEligibility(record, opts) {
    opts = opts || {};
    if (!isObj(record) || !record.asset_id) {
      return { eligible: false, url: null,
        reason: 'not an asset library record', warnings: [] };
    }
    if (NO_FILE_STATUSES.indexOf(record.download_status) !== -1) {
      return { eligible: false, url: null,
        reason: 'status ' + record.download_status +
          ': there is no downloadable file for this asset',
        warnings: downloadWarnings(record) };
    }
    if (!record.source_url || isDataUrl(record.source_url)) {
      return { eligible: false, url: null,
        reason: 'no downloadable source URL is recorded',
        warnings: downloadWarnings(record) };
    }
    var gate = validateDownloadUrl(
      record.resolved_url || record.source_url,
      { base_url: opts.source_url });
    if (!gate.ok) {
      return { eligible: false, url: null, gate_refused: true,
        reason: gate.errors.join('; '),
        warnings: downloadWarnings(record) };
    }
    return { eligible: true, url: gate.url, reason: null,
      warnings: downloadWarnings(record) };
  }

  var RESERVED_FILENAMES = { con: 1, prn: 1, aux: 1, nul: 1,
    com1: 1, com2: 1, com3: 1, com4: 1, com5: 1, com6: 1,
    com7: 1, com8: 1, com9: 1, lpt1: 1, lpt2: 1, lpt3: 1,
    lpt4: 1, lpt5: 1, lpt6: 1, lpt7: 1, lpt8: 1, lpt9: 1 };

  /* Safe local filename with a kind-correct extension: the name
   * comes from the URL path only (never a server header), path
   * separators and control characters are removed, and the
   * extension is corrected to the detected or recorded file type
   * so an HTML page can never be saved as photo.jpg. */
  function sanitizeDownloadFilename(record, opts) {
    opts = opts || {};
    var url = str(opts.url ||
      (record && (record.resolved_url || record.source_url)));
    var pathPart = url.split(/[?#]/)[0];
    var base = pathPart.slice(pathPart.lastIndexOf('/') + 1);
    try { base = decodeURIComponent(base); } catch (e) { /* keep */ }
    base = base.replace(/[\\/:*?"<>|!@#$%^&+=~`'\u0000-\u001f\u007f]/g, '-')
      .replace(/^\.+/, '').replace(/\.+$/, '')
      .replace(/\s+/g, '-');
    var dot = base.lastIndexOf('.');
    var stem = dot > 0 ? base.slice(0, dot) : base;
    var ext = dot > 0 ? base.slice(dot + 1).toLowerCase() : '';
    var wanted = str(opts.detected_file_type ||
      (record && record.file_type && record.file_type.value))
      .toLowerCase();
    if (wanted === 'jpeg') wanted = 'jpg';
    if (wanted && /^[a-z0-9]{2,5}$/.test(wanted)) {
      ext = wanted;
    } else if (!/^[a-z0-9]{2,5}$/.test(ext)) {
      ext = 'bin';
    }
    stem = stem.replace(/[-.]+$/, '').slice(0, 100);
    if (!stem || RESERVED_FILENAMES[stem.toLowerCase()]) {
      stem = 'pixelforge-' +
        str(record && record.asset_id || 'asset')
          .replace(/[^a-z0-9-]/gi, '-');
    }
    return stem + '.' + ext;
  }

  function toByteArray(bytes) {
    if (!bytes) return null;
    if (typeof Uint8Array !== 'undefined' &&
        bytes instanceof Uint8Array) return bytes;
    if (typeof ArrayBuffer !== 'undefined' &&
        bytes instanceof ArrayBuffer) {
      return new Uint8Array(bytes);
    }
    if (Array.isArray(bytes)) return Uint8Array.from(bytes);
    if (bytes && typeof bytes.length === 'number') {
      return Uint8Array.from(bytes);
    }
    return null;
  }

  function bytesText(bytes, limit) {
    var slice = bytes.subarray(0, limit || bytes.length);
    var out = '';
    for (var i = 0; i < slice.length; i += 8192) {
      out += String.fromCharCode.apply(null,
        Array.prototype.slice.call(
          slice.subarray(i, i + 8192)));
    }
    return out;
  }

  function decodeText(bytes) {
    if (typeof TextDecoder !== 'undefined') {
      try {
        return new TextDecoder('utf-8').decode(bytes);
      } catch (e) { /* fall through */ }
    }
    return bytesText(bytes);
  }

  function encodeText(text) {
    if (typeof TextEncoder !== 'undefined') {
      return new TextEncoder().encode(text);
    }
    var utf8 = unescape(encodeURIComponent(text));
    var out = new Uint8Array(utf8.length);
    for (var i = 0; i < utf8.length; i++) {
      out[i] = utf8.charCodeAt(i);
    }
    return out;
  }

  /* Magic-byte file type detection. Returns { file_type,
   * mime_type } or null when the bytes match nothing known;
   * HTML and script content are detected as such so they can be
   * refused whatever the URL claimed. */
  function detectFileType(bytesInput) {
    var bytes = toByteArray(bytesInput);
    if (!bytes || !bytes.length) return null;
    function has(offset, values) {
      for (var i = 0; i < values.length; i++) {
        if (bytes[offset + i] !== values[i]) return false;
      }
      return true;
    }
    function ascii(offset, text) {
      for (var i = 0; i < text.length; i++) {
        if (bytes[offset + i] !== text.charCodeAt(i)) return false;
      }
      return true;
    }
    function found(fileType, mime) {
      return { file_type: fileType, mime_type: mime };
    }
    if (has(0, [0xff, 0xd8, 0xff])) return found('jpg', 'image/jpeg');
    if (has(0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
      return found('png', 'image/png');
    }
    if (ascii(0, 'GIF87a') || ascii(0, 'GIF89a')) {
      return found('gif', 'image/gif');
    }
    if (ascii(0, 'RIFF') && ascii(8, 'WEBP')) {
      return found('webp', 'image/webp');
    }
    if (ascii(4, 'ftyp')) {
      var brand = bytesText(bytes.subarray(8, 12));
      if (/^avif|^avis|^avio/.test(brand)) {
        return found('avif', 'image/avif');
      }
      if (/^qt/.test(brand)) return found('mov', 'video/quicktime');
      if (/^M4V/.test(brand)) return found('m4v', 'video/mp4');
      return found('mp4', 'video/mp4');
    }
    if (has(0, [0x00, 0x00, 0x01, 0x00])) {
      return found('ico', 'image/x-icon');
    }
    if (has(0, [0x00, 0x00, 0x02, 0x00])) {
      return found('cur', 'image/x-icon');
    }
    if (ascii(0, 'BM')) return found('bmp', 'image/bmp');
    if (has(0, [0x49, 0x49, 0x2a, 0x00]) ||
        has(0, [0x4d, 0x4d, 0x00, 0x2a])) {
      return found('tiff', 'image/tiff');
    }
    if (has(0, [0x1a, 0x45, 0xdf, 0xa3])) {
      return found('webm', 'video/webm');
    }
    if (ascii(0, 'OggS')) return found('ogv', 'video/ogg');
    if (ascii(0, 'wOF2')) return found('woff2', 'font/woff2');
    if (ascii(0, 'wOFF')) return found('woff', 'font/woff');
    if (ascii(0, 'OTTO')) return found('otf', 'font/otf');
    if (has(0, [0x00, 0x01, 0x00, 0x00]) || ascii(0, 'true') ||
        ascii(0, 'typ1')) {
      return found('ttf', 'font/ttf');
    }
    if (bytes.length > 36 && has(34, [0x4c, 0x50])) {
      return found('eot', 'application/vnd.ms-fontobject');
    }
    if (ascii(0, '%PDF-')) return found('pdf', 'application/pdf');
    /* Text formats: SVG is welcome after sanitizing; HTML and
     * script are detected so they are refused. Leading BOM,
     * whitespace, XML prolog, comments and doctype are skipped. */
    var head = bytesText(bytes, Math.min(bytes.length, 4096))
      .replace(/^\ufeff/, '');
    var probe = head.replace(/^\s+/, '');
    if (/^<!doctype\s+html/i.test(probe) ||
        /^<html[\s>]/i.test(probe) || /^<head[\s>]/i.test(probe)) {
      return found('html', 'text/html');
    }
    var svgProbe = probe
      .replace(/^<\?xml[\s\S]*?\?>/i, '')
      .replace(/^(<!--[\s\S]*?-->\s*)+/, '')
      .replace(/^<!doctype[\s\S]*?(\[[\s\S]*?\]\s*)?>/i, '')
      .replace(/^\s+/, '');
    if (/^<svg[\s>]/i.test(svgProbe)) {
      return found('svg', 'image/svg+xml');
    }
    if (/^<script[\s>]/i.test(probe) ||
        /^#!/.test(probe)) {
      return found('script', 'text/javascript');
    }
    return null;
  }

  /* SVG sanitizer for a downloaded file before it is offered as a
   * reusable local asset: script, foreignObject and other active
   * elements, event-handler attributes, javascript:/data:text
   * URLs, external references and entity declarations are removed
   * and each removal is named. Regex-based and therefore stated
   * honestly as a filter, not a parser; the saved file is still
   * the user's to inspect, and it is never executed here. */
  function sanitizeSvg(text) {
    var removed = [];
    var svg = str(text);
    function strip(pattern, label) {
      var next = svg.replace(pattern, '');
      if (next !== svg) {
        removed.push(label);
        svg = next;
      }
    }
    strip(/<!DOCTYPE[\s\S]*?(\[[\s\S]*?\]\s*)?>/i,
      'doctype/entity declarations');
    ['script', 'foreignObject', 'iframe', 'object', 'embed',
     'link', 'meta', 'base', 'form', 'input', 'button',
     'audio', 'video', 'handler', 'listener'].forEach(
      function (tag) {
        strip(new RegExp('<' + tag + '\\b[\\s\\S]*?</' + tag +
          '\\s*>', 'gi'), '<' + tag + '> elements');
        strip(new RegExp('<' + tag + '\\b[^>]*/?>', 'gi'),
          '<' + tag + '> elements');
      });
    strip(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi,
      'event handler attributes');
    strip(/\s(?:href|xlink:href|src|action|formaction)\s*=\s*("|')\s*(?:javascript|vbscript|data\s*:\s*text\/html)[\s\S]*?\1/gi,
      'javascript:/data:text/html URLs');
    strip(/\s(?:href|xlink:href|src)\s*=\s*("|')(?![#])[^"']*\1/gi,
      'external references (only same-document #fragment ' +
      'references are kept)');
    strip(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi,
      '<style> elements');
    strip(/\sstyle\s*=\s*("[^"]*"|'[^']*')/gi,
      'inline style attributes');
    strip(/<animate\b[^>]*\battributeName\s*=\s*("|')href\1[^>]*\/?>/gi,
      'SMIL href animation');
    strip(/<set\b[^>]*\battributeName\s*=\s*("|')href\1[^>]*\/?>/gi,
      'SMIL href animation');
    var ok = /<svg[\s>]/i.test(svg);
    return { ok: ok, svg: ok ? svg : null,
      removed: removed.filter(function (label, i) {
        return removed.indexOf(label) === i;
      }) };
  }

  var KIND_FILE_FAMILIES = {
    image: ['jpg', 'png', 'gif', 'webp', 'avif', 'svg', 'ico',
      'bmp', 'tiff'],
    background: ['jpg', 'png', 'gif', 'webp', 'avif', 'svg'],
    poster: ['jpg', 'png', 'gif', 'webp', 'avif'],
    icon: ['png', 'svg', 'ico', 'cur', 'jpg', 'gif', 'webp'],
    svg: ['svg'],
    video: ['mp4', 'webm', 'mov', 'ogv', 'm4v'],
    font: ['woff2', 'woff', 'ttf', 'otf', 'eot'],
    embed: ['pdf']
  };

  /* Validate returned bytes against the record before saving:
   * size cap, magic bytes against the claimed kind and file
   * type, declared content type against the detected type, SVG
   * sanitized. Original bytes are preserved as returned; the one
   * stated exception is SVG, whose saved bytes are the sanitized
   * text and whose measured size is the saved size. */
  function validateDownloadBytes(record, bytesInput, opts) {
    opts = opts || {};
    var bytes = toByteArray(bytesInput);
    var maxBytes = typeof opts.max_bytes === 'number'
      ? opts.max_bytes : MAX_DOWNLOAD_BYTES;
    if (!bytes || !bytes.length) {
      return { ok: false, errors: [
        'the server returned an empty body; nothing was saved'] };
    }
    if (bytes.length > maxBytes) {
      return { ok: false, errors: [
        'the returned file is ' + bytes.length + ' bytes, over ' +
        'the ' + maxBytes + ' byte download cap; nothing was ' +
        'saved and the file was not truncated'] };
    }
    var detected = detectFileType(bytes);
    if (!detected) {
      return { ok: false, errors: [
        'the returned bytes match no known file type for this ' +
        'asset kind; unvalidated bytes are never saved'] };
    }
    if (detected.file_type === 'html' ||
        detected.file_type === 'script') {
      return { ok: false, detected: detected, errors: [
        'the server returned ' +
        (detected.file_type === 'html'
          ? 'an HTML page' : 'script content') +
        ' instead of the recorded asset file (a login, consent ' +
        'or error page is the usual cause); it was not saved ' +
        'and no bypass was attempted'] };
    }
    var family = KIND_FILE_FAMILIES[record && record.kind] || [];
    if (family.indexOf(detected.file_type) === -1) {
      return { ok: false, detected: detected, errors: [
        'the returned bytes are ' + detected.mime_type +
        ', which does not match the recorded ' +
        str(record && record.kind) + ' asset; nothing was saved'] };
    }
    var claimed = str(record && record.file_type &&
      record.file_type.value).toLowerCase();
    if (claimed === 'jpeg') claimed = 'jpg';
    if (claimed && claimed !== detected.file_type &&
        !(claimed === 'ico' && detected.file_type === 'cur') &&
        !(claimed === 'tif' && detected.file_type === 'tiff')) {
      return { ok: false, detected: detected, errors: [
        'the returned bytes are ' + detected.mime_type +
        ' but the record claims .' + claimed +
        '; the mismatch is recorded instead of saving a ' +
        'mislabelled file'] };
    }
    var declared = str(opts.content_type).split(';')[0]
      .trim().toLowerCase();
    if (declared && declared !== 'application/octet-stream' &&
        declared !== 'binary/octet-stream' &&
        declared !== detected.mime_type &&
        !(declared === 'image/jpg' &&
          detected.mime_type === 'image/jpeg') &&
        !(declared === 'image/vnd.microsoft.icon' &&
          detected.mime_type === 'image/x-icon') &&
        !(declared.indexOf('font/') === 0 &&
          detected.mime_type.indexOf('font/') === 0)) {
      return { ok: false, detected: detected, errors: [
        'the server declared content type "' + declared +
        '" but the bytes are ' + detected.mime_type +
        '; nothing was saved'] };
    }
    if (detected.file_type === 'svg') {
      var sanitized = sanitizeSvg(decodeText(bytes));
      if (!sanitized.ok) {
        return { ok: false, detected: detected, errors: [
          'the returned SVG could not be sanitized into a ' +
          'usable vector file; nothing was saved'] };
      }
      return { ok: true, detected: detected,
        bytes: encodeText(sanitized.svg),
        sanitized: sanitized.removed.length > 0,
        validation_note: sanitized.removed.length
          ? 'SVG sanitized before saving; removed: ' +
            sanitized.removed.join(', ')
          : 'SVG checked before saving; nothing needed removal',
        errors: [] };
    }
    return { ok: true, detected: detected, bytes: bytes,
      sanitized: false,
      validation_note: 'magic bytes match ' + detected.mime_type,
      errors: [] };
  }

  /* ---------------------------------------------------------------- */
  /* Group I2/I3: user-triggered download orchestration over         */
  /* injected seams. deps.requestBytes(url, { credentials }) must    */
  /* resolve { status, content_type, bytes, final_url } or throw     */
  /* the real transport error; deps.saveFile({ filename, bytes,     */
  /* mime_type }) saves the validated bytes. Exactly one request is  */
  /* made per asset: failures are recorded restricted/missing with   */
  /* the real error, never retried, never bypassed.                  */
  /* ---------------------------------------------------------------- */
  function downloadAsset(record, deps) {
    deps = deps || {};
    var warnings = downloadWarnings(record);
    function refused(reason) {
      return Promise.resolve({ ok: false, refused: true,
        recorded: false, record: record, outcome: null,
        filename: null, bytes: null, error: reason,
        warnings: warnings });
    }
    if (deps.user_triggered !== true) {
      return refused('downloads happen only from an explicit ' +
        'user click (decision D1); nothing was requested');
    }
    var eligibility = downloadEligibility(record,
      { source_url: deps.source_url });
    if (!eligibility.eligible && !eligibility.gate_refused) {
      return refused(eligibility.reason);
    }
    if (record.possibly_expired &&
        deps.possibly_expired_acknowledged !== true) {
      return refused('asset ' + record.asset_id + ' is labelled ' +
        'possibly expired (stripped parameter(s) ' +
        arr(record.stripped_parameters).join(', ') +
        '); the warning must be shown and acknowledged before ' +
        'any request is made');
    }
    var attemptedAt = typeof deps.now === 'function'
      ? deps.now() : null;
    function recordOutcome(result, extra) {
      var outcome = Object.assign({
        result: result, user_triggered: true,
        attempted_at: attemptedAt,
        possibly_expired_acknowledged:
          deps.possibly_expired_acknowledged === true
      }, extra || {});
      var recorded = recordDownloadOutcome(record, outcome);
      return { ok: result === 'downloaded' && recorded.ok,
        refused: false, recorded: recorded.ok,
        record: recorded.record, outcome: result,
        filename: outcome.filename || null,
        bytes: typeof outcome.bytes === 'number'
          ? outcome.bytes : null,
        error: outcome.error || null,
        warnings: recorded.warnings };
    }
    if (!eligibility.eligible) {
      /* URL gate refusal: recorded restricted with the reason,
       * and no request was made. */
      return Promise.resolve(recordOutcome('restricted', {
        error: 'refused before any request: ' +
          eligibility.reason }));
    }
    if (typeof deps.requestBytes !== 'function' ||
        typeof deps.saveFile !== 'function') {
      return refused('no download seam was supplied; nothing ' +
        'was requested');
    }
    var request;
    try {
      request = deps.requestBytes(eligibility.url,
        { credentials: 'omit' });
    } catch (err) {
      return Promise.resolve(recordOutcome('restricted', {
        error: 'request failed: ' +
          str(err && err.message || err) }));
    }
    return Promise.resolve(request).then(function (response) {
      response = response || {};
      var status = typeof response.status === 'number'
        ? response.status : 0;
      if (response.final_url &&
          response.final_url !== eligibility.url) {
        var finalGate = validateDownloadUrl(response.final_url);
        if (!finalGate.ok) {
          return recordOutcome('restricted', {
            error: 'the server redirected to a refused URL (' +
              finalGate.errors.join('; ') +
              '); the returned bytes were discarded' });
        }
      }
      if (status === 404 || status === 410) {
        return recordOutcome('missing', {
          error: 'HTTP ' + status + ': the recorded URL no ' +
            'longer serves a file' });
      }
      if (status < 200 || status >= 300) {
        return recordOutcome('restricted', {
          error: 'HTTP ' + (status || 'unknown') +
            ': the server refused the request; no bypass, ' +
            'login or retry was attempted' });
      }
      var validation = validateDownloadBytes(record,
        response.bytes, { content_type: response.content_type,
          max_bytes: deps.max_bytes });
      if (!validation.ok) {
        return recordOutcome('restricted', {
          error: validation.errors.join('; ') });
      }
      var filename = sanitizeDownloadFilename(record, {
        url: eligibility.url,
        detected_file_type: validation.detected.file_type });
      return Promise.resolve(deps.saveFile({
        filename: filename, bytes: validation.bytes,
        mime_type: validation.detected.mime_type
      })).then(function () {
        return recordOutcome('downloaded', {
          bytes: validation.bytes.length,
          filename: filename,
          content_type: validation.detected.mime_type,
          sanitized: validation.sanitized === true,
          validation_note: validation.validation_note || null });
      }).catch(function (err) {
        return recordOutcome('restricted', {
          error: 'the validated file could not be saved: ' +
            str(err && err.message || err) });
      });
    }).catch(function (err) {
      /* Transport failure (CORS, network, abort): the real error
       * is recorded; cross-origin assets that cannot be read
       * under normal browser permissions stay restricted. */
      return recordOutcome('restricted', {
        error: 'request failed: ' +
          str(err && err.message || err) });
    });
  }

  /* Bulk plan (decision D2): same-origin not_verified/downloadable
   * assets only. Everything else is listed as skipped with its
   * reason; cross-origin assets stay downloadable individually
   * with their warnings, possibly-expired assets need their own
   * acknowledged attempt, and already-downloaded or failed assets
   * are never silently re-requested. */
  function planBulkDownload(records, opts) {
    opts = opts || {};
    var eligible = [];
    var skipped = [];
    arr(records).forEach(function (record) {
      function skip(reason) {
        skipped.push({ asset_id: record.asset_id,
          kind: record.kind, source_url: record.source_url,
          download_status: record.download_status,
          reason: reason });
      }
      if (NO_FILE_STATUSES.indexOf(record.download_status) !== -1) {
        skip('status ' + record.download_status +
          ': no downloadable file');
        return;
      }
      if (record.download_status === 'downloaded') {
        skip('already downloaded and recorded; bulk download ' +
          'does not request it again');
        return;
      }
      if (record.download_status === 'restricted' ||
          record.download_status === 'missing') {
        skip('recorded ' + record.download_status +
          ' from an earlier attempt; retry it individually ' +
          'if you want another attempt');
        return;
      }
      var origin = record.provenance &&
        record.provenance.origin_class;
      if (origin !== 'same-origin') {
        skip('origin ' + str(origin || 'unknown') +
          ': bulk download covers same-origin assets only ' +
          '(decision D2); download it individually with its ' +
          'licence and hotlink warnings');
        return;
      }
      if (record.possibly_expired) {
        skip('possibly expired (stripped URL parameters): ' +
          'download it individually after the warning');
        return;
      }
      var eligibility = downloadEligibility(record,
        { source_url: opts.source_url });
      if (!eligibility.eligible) {
        skip(eligibility.reason);
        return;
      }
      eligible.push(record);
    });
    return { eligible: eligible, skipped: skipped };
  }

  var BULK_LICENCE_WARNING = 'Bulk download saves same-origin ' +
    'asset files from the captured site to this device. Licence ' +
    'for every file is unknown - confirm authorization: only ' +
    'download files you are authorized to reuse, and upload ' +
    'your own copy to the target Media Library instead of ' +
    'hotlinking the source. Cross-origin assets are skipped ' +
    'and listed; they can be downloaded individually.';

  /* Sequential bulk run with progress and cancel. The licence
   * warning must have been shown and acknowledged before the
   * first request; cancel is checked between files so a file in
   * flight finishes and records its real outcome. */
  function bulkDownloadAssets(records, deps) {
    deps = deps || {};
    var plan = planBulkDownload(records,
      { source_url: deps.source_url });
    if (deps.user_triggered !== true ||
        deps.licence_acknowledged !== true) {
      return Promise.resolve({ ok: false, refused: true,
        results: [], skipped: plan.skipped, cancelled: false,
        completed: 0, total: plan.eligible.length,
        error: 'bulk download starts only from an explicit ' +
          'click after the licence warning is acknowledged; ' +
          'nothing was requested',
        licence_warning: BULK_LICENCE_WARNING });
    }
    var results = [];
    var cancelled = false;
    var chain = Promise.resolve();
    plan.eligible.forEach(function (record, index) {
      chain = chain.then(function () {
        if (cancelled) return null;
        if (typeof deps.isCancelled === 'function' &&
            deps.isCancelled()) {
          cancelled = true;
          return null;
        }
        return downloadAsset(record, {
          user_triggered: true,
          source_url: deps.source_url,
          max_bytes: deps.max_bytes,
          requestBytes: deps.requestBytes,
          saveFile: deps.saveFile,
          now: deps.now
        }).then(function (result) {
          results.push({ asset_id: record.asset_id,
            ok: result.ok, outcome: result.outcome,
            record: result.record, filename: result.filename,
            bytes: result.bytes, error: result.error });
          if (typeof deps.onProgress === 'function') {
            deps.onProgress({ index: index + 1,
              total: plan.eligible.length,
              asset_id: record.asset_id,
              outcome: result.outcome, error: result.error });
          }
        });
      });
    });
    return chain.then(function () {
      return { ok: true, refused: false, results: results,
        skipped: plan.skipped, cancelled: cancelled,
        completed: results.length,
        total: plan.eligible.length, error: null,
        licence_warning: BULK_LICENCE_WARNING };
    });
  }

  /* Structured asset counts recomputed from the records, never
   * from a stored summary (Group J2). */
  function summarizeAssets(records, excluded) {
    var summary = { total: 0, excluded_count: arr(excluded).length,
      cross_origin_count: 0, unknown_origin_count: 0,
      possibly_expired_count: 0, counts_by_kind: {},
      counts_by_status: {} };
    arr(records).forEach(function (record) {
      if (!isObj(record) || !record.asset_id) return;
      summary.total++;
      summary.counts_by_kind[record.kind] =
        (summary.counts_by_kind[record.kind] || 0) + 1;
      summary.counts_by_status[record.download_status] =
        (summary.counts_by_status[record.download_status] || 0) + 1;
      var origin = record.provenance &&
        record.provenance.origin_class;
      if (origin === 'cross-origin') summary.cross_origin_count++;
      if (origin === 'unknown') summary.unknown_origin_count++;
      if (record.possibly_expired) {
        summary.possibly_expired_count++;
      }
    });
    return summary;
  }

  /* Identical asset summary line for prompt, popup and pill
   * (Group J2). This function is copied verbatim into
   * prompt-generator.js, popup.js and pill/pill.js because each
   * runs in a separate context; keep the copies identical. Counts
   * are recomputed from the records, never from a stored summary.
   * Before mapping runs the line says so honestly and claims no
   * download status. */
  function assetSummaryLine(blueprint) {
    var assets = blueprint && Array.isArray(blueprint.assets)
      ? blueprint.assets : null;
    if (!assets) {
      return 'Assets: no asset records in this capture; no ' +
        'download status is claimed.';
    }
    var records = assets.filter(function (a) {
      return a && a.asset_id;
    });
    if (!records.length && assets.length) {
      return 'Assets: library not recorded yet (mapping has ' +
        'not run); ' + assets.length + ' discovered asset ' +
        'reference(s) recorded, no download status is claimed ' +
        'and nothing has been downloaded.';
    }
    var excluded = blueprint.asset_library &&
      Array.isArray(blueprint.asset_library.excluded)
      ? blueprint.asset_library.excluded.length : 0;
    if (!records.length) {
      return 'Assets: 0 in the asset library (no downloadable ' +
        'or inline assets were discovered); ' + excluded +
        ' excluded tracking/hidden; licence unknown - confirm ' +
        'authorization for any file you add yourself.';
    }
    var kinds = ['image', 'video', 'svg', 'font', 'icon',
      'background', 'poster', 'embed'];
    var statuses = ['downloadable', 'downloaded', 'restricted',
      'missing', 'generated_css', 'inline_vector',
      'external_embed', 'not_verified'];
    var byKind = {};
    var byStatus = {};
    var crossOrigin = 0;
    var possiblyExpired = 0;
    records.forEach(function (record) {
      byKind[record.kind] = (byKind[record.kind] || 0) + 1;
      byStatus[record.download_status] =
        (byStatus[record.download_status] || 0) + 1;
      if (record.provenance &&
          record.provenance.origin_class === 'cross-origin') {
        crossOrigin++;
      }
      if (record.possibly_expired) possiblyExpired++;
    });
    function counted(order, counts) {
      return order.filter(function (key) {
        return counts[key];
      }).map(function (key) {
        return key + ' ' + counts[key];
      }).join(', ');
    }
    return 'Assets: ' + records.length + ' in library (' +
      counted(kinds, byKind) + '; status: ' +
      counted(statuses, byStatus) + '), ' + excluded +
      ' excluded tracking/hidden, ' + crossOrigin +
      ' cross-origin' +
      (possiblyExpired
        ? ', ' + possiblyExpired + ' possibly expired ' +
          '(stripped URL parameters)' : '') +
      ', licence unknown - confirm authorization.';
  }

  /* ---------------------------------------------------------------- */
  /* Validation (Group B4): shared by capture-store and the service   */
  /* worker. Rejects a downloaded claim without a download record,   */
  /* token-bearing asset URLs, malformed status/kind values,         */
  /* duplicate ids, summary counts that disagree with the records,   */
  /* and component references that resolve to no record.             */
  /* ---------------------------------------------------------------- */
  function tokenBearing(url) {
    if (!url || typeof url !== 'string') return false;
    if (/^[a-z][a-z0-9+.-]*:\/\/[^/@\s]+@/i.test(url)) return true;
    if (privacy && privacy.sanitizeRecordedUrlDetailed) {
      var result = privacy.sanitizeRecordedUrlDetailed(url);
      return result.stripped.some(function (name) {
        return ['data-uri-payload', 'blob-url-payload',
          'file-url-path'].indexOf(name) === -1;
      });
    }
    return /[?&#](access[_-]?token|auth[_-]?token|token|secret|password|passwd|pwd|api[_-]?key|session[_-]?id|sid|signature|sig|jwt|csrf|nonce|otp)=/i
      .test(url);
  }

  function validateAssetRecord(record, where) {
    var errors = [];
    where = where || 'asset';
    if (!isObj(record)) return [where + ' is not an object'];
    if (record.asset_id) {
      if (KINDS.indexOf(record.kind) === -1) {
        errors.push(where + ' kind "' + record.kind +
          '" is not a known asset kind');
      }
      if (DOWNLOAD_STATUSES.indexOf(record.download_status) ===
          -1) {
        errors.push(where + ' download_status "' +
          record.download_status + '" is not a known status');
      }
      if (record.download_status === 'downloaded' &&
          !isObj(record.download)) {
        errors.push(where + ' claims downloaded without a ' +
          'download record');
      }
      if (record.download_status === 'downloadable' &&
          !isObj(record.download)) {
        errors.push(where + ' claims downloadable without a ' +
          'recorded user-triggered check');
      }
      if ((record.download_status === 'restricted' ||
          record.download_status === 'missing') &&
          !(isObj(record.download) &&
            trim(record.download.error))) {
        errors.push(where + ' claims ' + record.download_status +
          ' without recorded error detail');
      }
      if (isObj(record.provenance) &&
          record.provenance.licence_note !== undefined &&
          record.provenance.licence_note !== LICENCE_NOTE) {
        errors.push(where + ' provenance licence_note claims ' +
          'more than "' + LICENCE_NOTE + '"');
      }
      if (isObj(record.provenance) &&
          record.provenance.origin_class === 'cross-origin' &&
          record.provenance.hotlink_risk !== true) {
        errors.push(where + ' is cross-origin without the ' +
          'hotlink risk flag');
      }
      var target = record.suggested_elementor_target;
      if (isObj(target) && (target.widget === 'html' ||
          arr(target.also_widgets).indexOf('html') !== -1)) {
        errors.push(where + ' destination suggests the banned ' +
          'HTML widget');
      }
      if (record.possibly_expired === true &&
          !arr(record.stripped_parameters).length) {
        errors.push(where + ' is labelled possibly expired ' +
          'without stripped parameter names');
      }
      if (record.classification &&
          CLASSIFICATIONS.indexOf(record.classification.value) ===
            -1) {
        errors.push(where + ' classification "' +
          record.classification.value + '" is not known');
      }
      if (typeof record.file_size === 'number' &&
          !(isObj(record.download) &&
            typeof record.download.bytes === 'number')) {
        errors.push(where + ' carries a file_size that was not ' +
          'measured by a recorded download');
      }
    } else if (record.download_status !== undefined &&
        DOWNLOAD_STATUSES.indexOf(record.download_status) === -1) {
      errors.push(where + ' download_status "' +
        record.download_status + '" is not a known status');
    }
    ['source_url', 'url', 'resolved_url'].forEach(function (field) {
      if (tokenBearing(record[field])) {
        errors.push(where + '.' + field +
          ' still carries a token-bearing parameter or userinfo');
      }
    });
    arr(record.variants).forEach(function (variant, i) {
      if (variant && tokenBearing(variant.url)) {
        errors.push(where + '.variants[' + i +
          '].url still carries a token-bearing parameter');
      }
    });
    return errors;
  }

  function validateBlueprintAssets(blueprint) {
    var errors = [];
    if (!isObj(blueprint)) return errors;
    var assets = arr(blueprint.assets);
    var ids = {};
    assets.forEach(function (asset, i) {
      validateAssetRecord(asset, 'assets[' + i + ']')
        .forEach(function (e) { errors.push(e); });
      var id = asset && (asset.asset_id || asset.id);
      if (id) {
        if (ids[id]) {
          errors.push('assets[' + i + '] duplicates asset id ' +
            id);
        }
        ids[id] = true;
      }
    });
    var library = isObj(blueprint.asset_library)
      ? blueprint.asset_library : null;
    var excludedIds = {};
    if (library) {
      if (library.status !== 'recorded') {
        errors.push('asset_library status is not recorded');
      }
      if (typeof library.total === 'number' &&
          library.total !== assets.length) {
        errors.push('asset_library total ' + library.total +
          ' disagrees with ' + assets.length + ' asset records');
      }
      arr(library.excluded).forEach(function (record, i) {
        validateAssetRecord(record,
          'asset_library.excluded[' + i + ']')
          .forEach(function (e) { errors.push(e); });
        if (record && record.asset_id) {
          excludedIds[record.asset_id] = true;
          if (!isObj(record.exclusion) ||
              !record.exclusion.reason) {
            errors.push('asset_library.excluded[' + i +
              '] has no exclusion reason');
          }
        }
      });
      if (typeof library.excluded_count === 'number' &&
          library.excluded_count !==
            arr(library.excluded).length) {
        errors.push('asset_library excluded_count disagrees ' +
          'with the excluded list');
      }
    }
    /* Group G2: stamped CSS url label references must resolve. */
    var translations = blueprint.css_translations &&
        arr(blueprint.css_translations.translations);
    (translations || []).forEach(function (record) {
      arr(record && record.sanitization &&
        record.sanitization.url_labels).forEach(function (label) {
        if (label && label.asset_id && !ids[label.asset_id] &&
            !excludedIds[label.asset_id]) {
          errors.push('translation ' + (record.id || '?') +
            ' url label reference ' + label.asset_id +
            ' resolves to no asset record');
        }
      });
    });
    /* Component references must resolve to a library record, an
     * excluded record (via asset_refs_excluded), or a flat
     * discovery entry before mapping. */
    var index = indexComponents(blueprint);
    Object.keys(index.byId).forEach(function (id) {
      var comp = index.byId[id].comp;
      arr(comp.asset_refs).forEach(function (ref) {
        if (typeof ref === 'string' && !ids[ref] &&
            !excludedIds[ref]) {
          errors.push(id + ' asset_refs reference ' + ref +
            ' resolves to no asset record');
        }
      });
      arr(comp.asset_refs_excluded).forEach(function (ref) {
        if (typeof ref === 'string' && !excludedIds[ref]) {
          errors.push(id + ' asset_refs_excluded reference ' +
            ref + ' resolves to no excluded asset record');
        }
      });
      if (isObj(comp.pseudo)) {
        ['before', 'after'].forEach(function (which) {
          var pseudo = comp.pseudo[which];
          arr(pseudo && pseudo.asset_refs).forEach(function (ref) {
            if (typeof ref === 'string' && !ids[ref] &&
                !excludedIds[ref]) {
              errors.push(id + ' pseudo ' + which +
                ' asset_refs reference ' + ref +
                ' resolves to no asset record');
            }
          });
        });
      }
    });
    return errors;
  }

  /* Reference integrity walk (Group D4) returning named failures;
   * used by tests now and the Group K QA family later. */
  function checkReferenceIntegrity(blueprint) {
    var errors = validateBlueprintAssets(blueprint).filter(
      function (e) { return e.indexOf('resolves to no') !== -1; });
    return { ok: errors.length === 0, errors: errors };
  }

  function groupAssetsByLocation(records) {
    var groups = { header: [], footer: [], page: [], unknown: [],
      sections: {} };
    arr(records).forEach(function (record) {
      var seen = {};
      arr(record.used_in).forEach(function (usage) {
        var bucket;
        if (usage.location === 'section') {
          var name = usage.section_name || usage.section_id ||
            'Unnamed section';
          groups.sections[name] = groups.sections[name] || [];
          bucket = groups.sections[name];
        } else {
          bucket = groups[usage.location] || groups.unknown;
        }
        var key = usage.location + '|' +
          (usage.section_name || '');
        if (!seen[key]) {
          seen[key] = true;
          bucket.push(record.asset_id);
        }
      });
    });
    return groups;
  }


  /* ---------------------------------------------------------------- */
  /* Group K1: asset QA family (v4 24.4 asset parts). Pure checks    */
  /* over the library records, returned in capture_qa check shape    */
  /* (group "assets") for capture-qa.js and the mapper to merge      */
  /* with limitation/confidence mirrors. Before mapping builds the   */
  /* library there are no records to check, so the family is silent  */
  /* rather than claiming a pass over flat discovery entries.        */
  /* ---------------------------------------------------------------- */
  function assetQaChecks(blueprint) {
    var records = arr(blueprint && blueprint.assets).filter(
      function (entry) { return isObj(entry) && entry.asset_id; });
    var library = isObj(blueprint && blueprint.asset_library)
      ? blueprint.asset_library : null;
    if (!records.length && !library) return [];
    var excluded = library ? arr(library.excluded) : [];
    var checks = [];
    function add(id, ok, passDetail, failDetail) {
      checks.push({ id: id, group: 'assets',
        status: ok ? 'pass' : 'fail',
        detail: ok ? passDetail : failDetail });
    }
    function named(list) {
      return list.slice(0, 5).join('; ') +
        (list.length > 5
          ? '; and ' + (list.length - 5) + ' more' : '');
    }

    /* References resolve to a library or excluded record. */
    var integrity = checkReferenceIntegrity(blueprint);
    add('asset-references-resolve', integrity.ok,
      'Every component, pseudo-element and CSS url() asset ' +
        'reference resolves to a library or excluded record.',
      'Unresolved asset reference(s): ' + named(integrity.errors));

    /* Manifest complete: every record exactly once, counts match
     * the records they were recomputed from. */
    var manifestErrors = [];
    try {
      var manifest = buildManifest(blueprint);
      var manifestIds = {};
      arr(manifest.assets).forEach(function (entry) {
        if (manifestIds[entry.asset_id]) {
          manifestErrors.push(entry.asset_id +
            ' appears more than once in the manifest');
        }
        manifestIds[entry.asset_id] = true;
      });
      records.forEach(function (record) {
        if (!manifestIds[record.asset_id]) {
          manifestErrors.push(record.asset_id +
            ' has no manifest entry');
        }
      });
      if (arr(manifest.assets).length !== records.length) {
        manifestErrors.push('manifest holds ' +
          arr(manifest.assets).length + ' entries for ' +
          records.length + ' library records');
      }
      var recomputed = summarizeAssets(records, excluded);
      if (!manifest.summary ||
          manifest.summary.total !== recomputed.total ||
          manifest.summary.excluded_count !==
            recomputed.excluded_count ||
          manifest.summary.cross_origin_count !==
            recomputed.cross_origin_count) {
        manifestErrors.push('manifest summary counts disagree ' +
          'with the records');
      }
    } catch (err) {
      manifestErrors.push('manifest could not be built: ' +
        str(err && err.message || err));
    }
    add('asset-manifest-complete', manifestErrors.length === 0,
      'The asset manifest holds every library record exactly ' +
        'once (' + records.length + ' entries) with summary ' +
        'counts recomputed from the records.',
      'Manifest incomplete: ' + named(manifestErrors));

    /* Statuses honest: downloaded/downloadable only with a
     * recorded user-triggered outcome, restricted/missing only
     * with error detail, file size only when measured. */
    var statusErrors = [];
    records.concat(excluded).forEach(function (record) {
      var where = record.asset_id;
      if (DOWNLOAD_STATUSES.indexOf(record.download_status) ===
          -1) {
        statusErrors.push(where + ' status "' +
          record.download_status + '" is not known');
      }
      if ((record.download_status === 'downloaded' ||
          record.download_status === 'downloadable') &&
          !(isObj(record.download) &&
            record.download.user_triggered === true)) {
        statusErrors.push(where + ' claims ' +
          record.download_status + ' without a recorded ' +
          'user-triggered outcome');
      }
      if (record.download_status === 'downloaded' &&
          !(isObj(record.download) &&
            typeof record.download.bytes === 'number')) {
        statusErrors.push(where + ' claims downloaded without ' +
          'a measured byte count');
      }
      if ((record.download_status === 'restricted' ||
          record.download_status === 'missing') &&
          !(isObj(record.download) &&
            trim(record.download.error))) {
        statusErrors.push(where + ' claims ' +
          record.download_status + ' without error detail');
      }
      if (typeof record.file_size === 'number' &&
          !(isObj(record.download) &&
            record.download.bytes === record.file_size)) {
        statusErrors.push(where + ' file_size was not measured ' +
          'by its download record');
      }
    });
    add('asset-statuses-honest', statusErrors.length === 0,
      'Download statuses are honest: downloaded/downloadable ' +
        'carry recorded user-triggered outcomes, restricted/' +
        'missing carry error detail, file sizes are measured.',
      'Dishonest download status: ' + named(statusErrors));

    /* URLs token-free everywhere on the record. */
    var tokenErrors = [];
    records.concat(excluded).forEach(function (record) {
      ['source_url', 'resolved_url', 'url'].forEach(
        function (field) {
          if (tokenBearing(record[field])) {
            tokenErrors.push(record.asset_id + '.' + field);
          }
        });
      arr(record.variants).forEach(function (variant, i) {
        if (variant && tokenBearing(variant.url)) {
          tokenErrors.push(record.asset_id + '.variants[' + i +
            '].url');
        }
      });
    });
    add('asset-urls-token-free', tokenErrors.length === 0,
      'No asset URL carries a token-bearing parameter or ' +
        'userinfo.',
      'Token-bearing asset URL(s): ' + named(tokenErrors));

    /* Usage locations present and known. */
    var usageErrors = [];
    var locations = ['header', 'footer', 'section', 'page',
      'unknown'];
    records.forEach(function (record) {
      if (!arr(record.used_in).length) {
        usageErrors.push(record.asset_id +
          ' has no usage location');
        return;
      }
      arr(record.used_in).forEach(function (usage) {
        if (!usage || locations.indexOf(usage.location) === -1) {
          usageErrors.push(record.asset_id +
            ' usage location "' +
            str(usage && usage.location) + '" is not known');
        }
      });
    });
    add('asset-usage-locations', usageErrors.length === 0,
      'Every library record names at least one usage location ' +
        '(header, footer, section, page or honest unknown).',
      'Usage location problem: ' + named(usageErrors));

    /* Dedupe holds: one record per asset id and per source URL. */
    var dedupeErrors = [];
    var seenIds = {};
    var seenUrls = {};
    records.forEach(function (record) {
      if (seenIds[record.asset_id]) {
        dedupeErrors.push('duplicate asset id ' +
          record.asset_id);
      }
      seenIds[record.asset_id] = true;
      var url = record.resolved_url || record.source_url;
      if (url && !isDataUrl(url)) {
        if (seenUrls[url]) {
          dedupeErrors.push(url + ' is recorded by both ' +
            seenUrls[url] + ' and ' + record.asset_id);
        }
        seenUrls[url] = record.asset_id;
      }
    });
    add('asset-dedupe-holds', dedupeErrors.length === 0,
      'Deduplication holds: one record per asset id and per ' +
        'source URL, variants attached to their primary record.',
      'Deduplication broken: ' + named(dedupeErrors));

    /* Destinations valid: instruction present, native widget or
     * named WordPress location, HTML widget never suggested. */
    var destinationErrors = [];
    records.forEach(function (record) {
      var target = record.suggested_elementor_target;
      if (!isObj(target) || !trim(target.instruction)) {
        destinationErrors.push(record.asset_id +
          ' has no destination instruction');
        return;
      }
      if (target.widget === 'html' ||
          arr(target.also_widgets).indexOf('html') !== -1) {
        destinationErrors.push(record.asset_id +
          ' destination suggests the banned HTML widget');
      } else if (target.widget &&
          DESTINATION_WIDGETS.indexOf(target.widget) === -1) {
        destinationErrors.push(record.asset_id +
          ' destination widget "' + target.widget +
          '" is not a validated native destination');
      }
      if (/hotlink the source|keep hotlinking/i.test(
          target.instruction) &&
          !/never hotlink|do not hotlink|instead of hotlinking/i
            .test(target.instruction)) {
        destinationErrors.push(record.asset_id +
          ' destination tells the builder to hotlink');
      }
    });
    add('asset-destinations-valid',
      destinationErrors.length === 0,
      'Every record carries a destination instruction naming ' +
        'a native widget or WordPress location; the HTML ' +
        'widget is never suggested and hotlinking is never ' +
        'instructed.',
      'Destination problem: ' + named(destinationErrors));

    /* Licence note present and never upgraded to a claim. */
    var licenceErrors = [];
    records.concat(excluded).forEach(function (record) {
      var note = record.provenance &&
        record.provenance.licence_note;
      if (note !== LICENCE_NOTE) {
        licenceErrors.push(record.asset_id +
          ' licence note is ' +
          (note ? '"' + note + '"' : 'missing') +
          ', not "' + LICENCE_NOTE + '"');
      }
      if (record.provenance &&
          record.provenance.origin_class === 'cross-origin' &&
          record.provenance.hotlink_risk !== true) {
        licenceErrors.push(record.asset_id +
          ' is cross-origin without the hotlink risk flag');
      }
    });
    add('asset-licence-note', licenceErrors.length === 0,
      'Licence stays "' + LICENCE_NOTE + '" on every record ' +
        'and cross-origin records carry the hotlink risk flag.',
      'Licence honesty problem: ' + named(licenceErrors));

    /* Stored summary counts agree with the records. */
    var summaryErrors = [];
    if (library) {
      var counts = summarizeAssets(records, excluded);
      if (typeof library.total === 'number' &&
          library.total !== counts.total) {
        summaryErrors.push('asset_library total ' +
          library.total + ' disagrees with ' + counts.total +
          ' records');
      }
      if (typeof library.excluded_count === 'number' &&
          library.excluded_count !== counts.excluded_count) {
        summaryErrors.push('asset_library excluded_count ' +
          'disagrees with the excluded list');
      }
      if (typeof library.cross_origin_count === 'number' &&
          library.cross_origin_count !==
            counts.cross_origin_count) {
        summaryErrors.push('asset_library cross_origin_count ' +
          'disagrees with the records');
      }
      var storedByStatus = isObj(library.counts_by_status)
        ? library.counts_by_status : {};
      DOWNLOAD_STATUSES.forEach(function (status) {
        if ((storedByStatus[status] || 0) !==
            (counts.counts_by_status[status] || 0)) {
          summaryErrors.push('asset_library counts_by_status.' +
            status + ' disagrees with the records');
        }
      });
    }
    add('asset-summary-counts', summaryErrors.length === 0,
      library
        ? 'Stored asset_library summary counts agree with the ' +
          'records they summarize.'
        : 'No stored asset_library summary to disagree with ' +
          'the records.',
      'Summary count problem: ' + named(summaryErrors));

    return checks;
  }

  var PixelForgeAssets = {
    KINDS: KINDS.slice(),
    CLASSIFICATIONS: CLASSIFICATIONS.slice(),
    DOWNLOAD_STATUSES: DOWNLOAD_STATUSES.slice(),
    EVIDENCE_LABELS: EVIDENCE_LABELS.slice(),
    CONFIDENCE_LEVELS: CONFIDENCE_LEVELS.slice(),
    MAX_ASSETS: MAX_ASSETS,
    LICENCE_NOTE: LICENCE_NOTE,
    MANIFEST_VERSION: MANIFEST_VERSION,
    DESTINATION_WIDGETS: DESTINATION_WIDGETS.slice(),
    MANIFEST_CSV_COLUMNS: MANIFEST_CSV_COLUMNS.slice(),
    buildAssetLibrary: buildAssetLibrary,
    applyAssetLibrary: applyAssetLibrary,
    validateAssetRecord: validateAssetRecord,
    validateBlueprintAssets: validateBlueprintAssets,
    checkReferenceIntegrity: checkReferenceIntegrity,
    groupAssetsByLocation: groupAssetsByLocation,
    kindFor: kindFor,
    formatFor: formatFor,
    provenanceFor: provenanceFor,
    hostClassForFont: hostClassForFont,
    classifyAsset: classifyAsset,
    destinationFor: destinationFor,
    initialDownloadStatus: initialDownloadStatus,
    downloadWarnings: downloadWarnings,
    recordDownloadOutcome: recordDownloadOutcome,
    hostCategoryFor: hostCategoryFor,
    MAX_DOWNLOAD_BYTES: MAX_DOWNLOAD_BYTES,
    BULK_LICENCE_WARNING: BULK_LICENCE_WARNING,
    isPrivateOrReservedHost: isPrivateOrReservedHost,
    validateDownloadUrl: validateDownloadUrl,
    downloadEligibility: downloadEligibility,
    sanitizeDownloadFilename: sanitizeDownloadFilename,
    detectFileType: detectFileType,
    sanitizeSvg: sanitizeSvg,
    validateDownloadBytes: validateDownloadBytes,
    downloadAsset: downloadAsset,
    planBulkDownload: planBulkDownload,
    bulkDownloadAssets: bulkDownloadAssets,
    summarizeAssets: summarizeAssets,
    assetSummaryLine: assetSummaryLine,
    assetQaChecks: assetQaChecks,
    buildManifest: buildManifest,
    manifestToCsv: manifestToCsv,
    buildManifestCsv: buildManifestCsv,
    checkReferenceResolution: checkReferenceResolution
  };

  if (root) root.PixelForgeAssets = PixelForgeAssets;
  if (typeof module !== 'undefined' && module && module.exports) {
    module.exports = PixelForgeAssets;
  }
})(typeof self !== 'undefined' ? self
  : typeof window !== 'undefined' ? window : null);

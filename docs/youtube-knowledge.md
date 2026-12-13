# YouTube knowledge (PF7-042/PF7-043/PF7-044, 2026-12-13)

Owner supplied an Elementor YouTube playlist and extra videos and
ordered the techniques learned into PixelForge knowledge, so the
prompt structure decisions match how Elementor is really used,
including how limitations are broken with fewer elements.

Method: playlist listing and English captions fetched with yt-dlp
on 2026-12-13. Transcripts were distilled, not copied. No frame
by frame video analysis was done; learning is from spoken
transcript text only. Measured values from a captured page always
win over every habit below.

## Playlist

https://youtube.com/playlist?list=PLZyp9H25CboE6dhe7MnUxUdp4zU7OsNSe
"Course: Getting Started with Elementor in WordPress", channel
Elementor, 9 videos, all with English captions fetched.

1. How To Build a Website With Elementor [WordPress Course]
   (icTcREd1tAg, 2:03) - course overview: design system, header
   and footer, responsive, menus.
2. [01] Installing Hello and Setting Up (WAEhISns8NA, 5:07) -
   Hello theme is lightweight and Elementor compatible; create
   pages and the navigation menu before building.
3. [02] Elementor Editor Basics (4G3YjWnQE-o, 6:09) - building
   blocks sections, columns, widgets (classic model; PixelForge
   builds Flexbox containers); Layout/Style/Advanced and
   Content/Style/Advanced tabs; Navigator shows page structure;
   Theme Builder manages site parts; history and revisions.
4. [03] Building the Design System (i7d9Pn1yZFs, 5:07) - global
   colours and global fonts in Site Settings; widgets pick the
   global style instead of custom colour/font per widget; best
   practice, less CSS, faster load; one global edit updates
   every widget using it; global fonts carry responsive sizes.
5. [04] Website Essentials: Layout, Header & Footer
   (KKnFuAWtvk0, 9:35) - site identity logo and favicon set once
   and reused; header/footer boxed vs full width, content width
   in px, gap, background colour or gradient, logo width; menu
   horizontal vs dropdown, breakpoint chooses where the
   hamburger appears; content width set once in Site Settings
   layout, default page layout Elementor Full Width.
6. [05] Building the Homepage in Elementor (LjQptEShDJo, 29:59) -
   min-height px and vh (50vh is half the window height);
   background on section, column or widget, classic cover fills
   and crops, contain keeps whole image visible, fixed
   attachment scroll-over effect; margin is space outside and
   shrinks a column, padding is space inside, unlink linked
   values for per-side values, percent padding scales; column
   stretch equal height, vertical align middle; heading HTML
   tag hierarchy, duplicate widget; button hover tab colours
   plus hover animation, border radius 0 removes default
   rounding, transparent saved as a global colour; image
   descriptive file name, title, alt text, small file size,
   dimensions sized to display (full width hero about 2000px,
   half width about 1000px in the lesson); social icons columns
   auto or fixed, hover primary/secondary colours; column width
   percent precise; duplicate sections, copy and paste styled
   widgets; Navigator rename sections; anchor link CSS ID plus
   hash link, case sensitive, unique per page.
7. [06] Responsive Design & Connect the Home Page
   (sNLlysb87gY, 9:08) - responsive edits inherit downward:
   desktop to tablet and mobile, tablet to mobile; viewport
   icon marks a responsive control; tablet column width 100
   percent pushes siblings to the next row; paste style applies
   settings without changing content, but can paste an unwanted
   background so check; global font edited in tablet mode does
   not change desktop, one-off style stays custom; mobile
   columns default full width; reverse columns on mobile;
   percent padding for breathing room.
8. [07] Creating the "Our Menu" Page (9rWCfTTlpOo, 17:21) -
   save a repeated section as a template and insert it elsewhere;
   copy a section across pages; fewer widgets break limitations:
   Image Box (image, title, description in one widget) replaces
   separate image plus heading plus text, same design, fewer
   elements, better performance and loading; divider with text
   or icon; duplicated elements do not copy the CSS ID.
9. [08] Creating the "Contact Us" Page and Course Conclusion
   (ksTvSAqjfyM, 9:29) - widget width under Advanced Positioning:
   full width default, inline resizes to content, custom percent
   such as 33.3 places three widgets side by side with no inner
   section and no extra columns, exact same layout with fewer
   elements; Image Box reuse by duplicate.

## Extra owner videos

10. WordPress Customization Full Course | Elementor Crash Course
    | WordPress (z-okmE4InUE, 2:25:26, Ali Hossain) - Bengali
    spoken. PF7-044 retry: caption download still HTTP 429 on
    every player client tried (default, android, ios, tv,
    web_embedded); audio downloaded, but local Bengali
    transcription with faster-whisper small was too slow to
    finish (under about 0.3x realtime, full-audio run OOM
    killed, chunked runs produced no usable segments in the
    time available), so fine technique is still NOT learned
    from this video and claiming more would be invention.
    Chapters noted from metadata: Introduction, Environment
    Setup, Elementor Installation, Elementor Layout, Elementor
    Basic, Elementor General, Elementor Project, Elementor
    Animation, Elementor Template. Broad topics only, as
    before: WordPress customization step by step, Elementor
    header/footer templates, maintenance and coming soon mode,
    global colours and fonts. Remaining: retry captions in a
    later session when the 429 clears.
11. Elementor WordPress Tutorial for Beginners | Elementor Tips
    and Tricks (LyP0hufezJ4, 58:10, Saddam Kassim) - PF7-044:
    caption download still HTTP 429, so the audio track was
    downloaded and transcribed locally in full with
    faster-whisper small (English dubbed track), 1737
    segments to the end at 3489s. Learned: container is the
    base holding widgets; Flexbox vs Grid choice at insert;
    preset structures (equal halves, uneven split, four
    parts, single piece) and direction vertical stacks top
    to bottom while horizontal arranges left to right;
    Layout/Style/Advanced tabs; content width boxed (1140
    default, width adjustable) vs full width; container
    height follows content unless min-height holds it;
    justify content plus align items together centre both
    axes, gaps between inner containers, wrap; background
    types classic, gradient, video, slideshow; background
    image position centre, repeat no-repeat; background
    overlay colour/image with opacity darkens the image
    below; margin outside vs padding inside, unlink linked
    values per side; align-self per child; motion effects
    entrance animation, mouse and sticky effects; hide on
    desktop/tablet/mobile portrait in Advanced Responsive;
    heading link makes heading clickable, HTML tag h1-h6
    hierarchy, typography family/size/weight/transform/
    decoration/line height; heading vs text editor, long
    formatted copy in text editor; button text, link, icon
    position start/end, icon spacing px, normal vs hover
    state separate text/background/border colours, hover
    animation, border radius, button padding inner space;
    image resolution choice, custom URL link, width percent
    with max-width cap interaction, height, opacity normal
    and hover, border type/width, radius; video source
    YouTube/Vimeo/self-hosted, start/end time, custom
    thumbnail image overlay shown on page only.
12. Elementor Tutorial 2026: Complete MasterClass for Beginners
    (DSU9DlcDu90, 2:51:44, Jim Fahad Digital) - fetched
    PF7-043. Layered decoration: position absolute with
    horizontal/vertical orientation offsets in exact px,
    z-index ordering (higher in front, negative behind),
    container overflow hidden clips spilling content inside a
    card or section; entrance animation fade in up/left with
    duration and staggered delay (0, 150, 300ms across sibling
    cards); hide on mobile in Advanced Responsive; duplicate
    a finished item then change image and text. The tutorial
    free-version HTML widget Custom CSS trick is rejected:
    PixelForge HTML widget ban stands, scoped Advanced Custom
    CSS only.
13. Elementor Wordpress Tutorial, Master the Basics in Only 15
    Minutes (3YG3XLmBX4A, 14:13, Create a Pro Website, owner
    priority) - fetched PF7-043. Structure sections then
    containers then widgets; a new background usually means a
    new section; section height by top/bottom padding or
    min-height; background classic colour/image, gradient, or
    video; justify content centre on a column centres content
    vertically; entrance animation on a whole column; shape
    divider top or bottom with width and height so sections
    flow instead of a hard line; button hover colour plus
    hover animation such as grow; Pro motion effects scrolling
    and mouse 3D tilt only where measured.
14. Elementor WordPress Tutorial for Beginners 2026, Full 2026
    Update (QdxyP4SP-Bo, 32:25, Create a Pro Website) -
    fetched PF7-043. Confirms new background means new
    section, containers inside sections, widgets inside
    containers; negative bottom margin pulls an element to
    the section edge; gradient to transparent overlay;
    hide on mobile portrait in Advanced Responsive, unhide
    to restore, same principles tablet and mobile.

## Distilled into PixelForge

The compact craft line in extension/decision-playbook.js
(PF7-042) carries into every prompt: design system first with
global colours/fonts, content width once in Site Settings,
header/footer boxed or full width with menu breakpoint, fewer
widgets (Image Box/Icon Box, widget Positioning width inline or
custom percent before adding structure), margin outside vs
padding inside with unlink per side, min-height px/vh, stretch
equal height, vertical align middle, background cover vs
contain, fixed attachment measured only, responsive inheritance
downward with tablet 100 percent column wrap, mobile full width
default and reverse columns, reuse by duplicate, copy/paste,
paste style with background check, save section as template,
Navigator naming, anchor CSS ID case sensitive unique, hover
tab plus measured hover animation, radius 0 for square
reference, image file name/title/alt and display-sized files.

PF7-043 adds a second compact craft bullet in the playbook:
new background means new section, padding or min-height
section height, background classic/gradient/video, shape
divider top/bottom width and height, justify centre column,
absolute orientation offsets with z-index layering, overflow
hidden clipping, entrance animation duration and staggered
delay, hide on tablet/mobile, negative margin overlap, HTML
widget trick forbidden.

PF7-044 adds a third compact craft bullet in the playbook
from LyP0hufezJ4: container direction vertical vs
horizontal decision, justify plus align centre both axes,
align-self override, boxed vs full content width, height
follows content unless min-height, background slideshow
type and overlay opacity, button icon position and spacing,
image width percent with max-width cap, heading link and
tag hierarchy, text editor for long copy, video start/end
and custom thumbnail overlay.

Honest limits: transcript learning only, no frames watched;
classic section/column language in the course maps to Flexbox
containers in PixelForge builds; LyP0hufezJ4 is now fully
learned via local audio transcription; z-okmE4InUE Bengali
video still needs a later caption retry, chapters noted,
fine technique not learned.

# Changelog

All notable changes to this project are documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.2.3] - 2026-12-29

### Changed

- UI/UX polish pass for desktop readability and layout balance: widened the
  shared page container on large screens, gave informational pages (guides,
  formats, about, contact, privacy, terms, changelog, tool pages) a wider
  layout while keeping long-form text at a comfortable reading measure, and
  refined typography/spacing (headings, body/leads, navigation, footer, cards,
  and section rhythm) for a more consistent, professional feel.
- Added on-page tables of contents to guide, format, and informational content
  pages (desktop sticky sidebar / mobile stacked) and unified page layout
  structure so breadcrumbs and content alignment stay consistent across page types.
- Moved format converter pages under `/formats/<name>/` (with redirects from
  previous root URLs) and updated internal links/tests to match.
- Reworked the homepage “How it works” showcase into a compact image-focused grid
  (workspace plus sample conversions) with clearer spacing and responsive behavior,
  and sized the soldier sample sheet to match the exported animation preview.
- Improved responsive spacing and small-screen readability for the same shared
  layout/components without changing converter behavior.

## [0.2.2] - 2026-12-28

### Added

- Playing-frame highlight in the converter: the cell currently shown in the
  animation preview gets a thick outline on the sheet (and a matching ring in
  the frame strip), so it is easy to spot which frame to include or exclude.
  A "Highlight playing frame" toggle in the preview bar (on by default) turns
  it off.
- Region-aware advertising consent notice and AdSense auto-ads loader (publisher
  `pub-1356152339320097`). In EEA/UK/Switzerland, ad code does not load until a
  Google-certified consent platform is integrated. Outside those regions, ads
  load normally and the choice only turns personalized ads on or off (non-personalized
  ads remain when personalization is off). The choice is stored on-device and can
  be changed anytime via Cookie settings in the footer.

### Changed

- Website-wide UI polish: the homepage workspace screenshot is now capped and
  centered instead of stretched to the full column (with a smaller variant for
  phones), navigation and touch targets are larger, tables on small screens
  are more compact, small-phone header and 404 layout fixes, and the page
  width/gutter/reading-column values are now shared design tokens.

### Fixed

- Corrected a splitting-guide claim about lossy outputs (GIF and FLIC also
  reduce the palette to 256 colors), linked JPEG/WebP/ICO mentions in guides
  contextually, and clarified the advertising-consent wording in the privacy
  page.
- Corrected the Aseprite tags guide to 1-based frame numbering as shown in
  Aseprite's timeline.

## [0.2.1] - 2026-12-28

### Added

- Dark-mode version of the homepage workspace screenshot, crossfading with the
  site theme inside a padded frame that blends with the page background.

### Changed

- Footer links reorganized into clear Product, Project, and Support & legal
  groups so site, project, and policy links are easier to scan.

## [0.2.0] - 2026-12-27

### Added

- Terms of Use page (`/terms/`) linked from the footer, covering ownership of
  converted sheets, acceptable use, as-is provision, and trademark use.
- Contact and support page (`/contact/`) describing GitHub-issue support, what a
  useful report includes, and why private artwork should not be attached publicly.
- Public changelog page (`/changelog/`) curated from this file and linked from
  the footer, so site changes are visible without opening the repository.
- Privacy page now discloses the light/dark theme stored in local storage and
  the GitHub/Cloudflare processing that applies after following external links.
- Measured same-sheet sample sizes on the BMP, QOI, TGA, JPEG, PCX, ICO, PNG,
  and WebP pages and on the formats matrix, plus a verification section.
- Homepage FAQ now states the input limits (8,192 px per side, 16 megapixels,
  first-frame-only animated input); About gained an accessibility section.
- Homepage now shows a screenshot of the real converter workspace with the
  bundled Mira sample loaded, next to the generated before-and-after examples.
- All external links now open in a new tab with `rel="noopener noreferrer"`.
- Animated PNG (APNG) and animated WebP exports with loop control. APNG frames
  are assembled as acTL/fcTL/fdAT chunks; animated WebP muxes the browser's
  still frames into a RIFF animation. Both are covered by chunk-level decoders
  and by browser `ImageDecoder` checks.
- Interactive frame size calculator on the frame size guide, backed by a
  tested pure module (`src/lib/spritesheet/frame-size.ts`), with per-field
  validation, fractional results, copy, and reset.
- Genuine example exports (GIF, Aseprite project, WebP frame, frame strip)
  generated by the real converter with `npm run generate:examples` and shown
  on the home page and every format page.
- The SEO audit now validates JSON-LD syntax and required fields, Article ISO
  dates and images, Open Graph type and image, the viewport, image alt
  attributes, and sitemap inclusion/exclusion. CI runs it after the build, and
  the deploy job runs the live audit after publishing.
- A visible note near the upload control that GIF input uses only the first
  frame.
- Responsive device tests: no horizontal overflow at 320, 390, 768, 1024,
  1440, and 1920 px, plus a mobile workspace screenshot.
- Touch-target sizing on coarse pointers and large-screen layout tuning.
- `npm run audit:seo`: checks titles, descriptions, H1s, canonicals, robots,
  JSON-LD, word count, duplicates, and sitemap coverage on the built site.
- Automatic Cloudflare Pages deploy job in CI, gated on the
  `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` repository secrets.
- Dark mode with a persisted toggle, system-preference default, and a no-flash
  head script.
- Per-format landing pages for all twelve format families.
- Four new guides (Unity, Godot, GIF optimization, pixel-art scaling) and the
  Aseprite guide retargeted to animation tags.
- `llms.txt`, a web app manifest, and `npm run audit:live` for crawling the
  deployed site.
- Edge-case tests for 1x1 and fully transparent frames.
- A redesigned 1200×630 social preview rendered from the browser engine, with
  `og:image` dimensions and alt text.

### Changed

- Performance budgets raised to 100 KB initial JS, 10 KB CSS, and 60 KB encoder
  worker (gzip) to cover the APNG and animated WebP encoders; the current build
  measures 81.9 KB, 7.6 KB, and 36.3 KB respectively.

### Fixed

- Reliability: overlapping sheet loads now resolve last-action-wins, a stale export can no longer download after its sheet or settings change, rapid export clicks start one job, and frame exclusions follow their cell when the grid shape or order changes.
- The frame-order select no longer crashes the converter by reading a React event after dispatch.
- The sheet preview updates when a replacement sheet has the same dimensions, and tall sheets are bounded in both axes so they cannot allocate a multi-gigabyte canvas.
- APNG frames all share the IHDR RGBA color type; GIF reserves palette index 0 for transparency and never indexes opaque art into it; FLI uses a COLOR_64 palette; FLIC falls back to FLI_COPY when a line overflows BYTE_RUN's packet count; animated WebP enforces its real 24-bit canvas limit.
- Oversized image headers are rejected before decoding, and scaled exports are capped so a large sheet at a high scale cannot exhaust memory.
- Search-console sitemap discovery: `/sitemap.xml` is now published at the
  conventional location (the URL set, or the index when it grows), robots.txt
  advertises it, and the SEO and live audits validate its structure and content
  type. Previously only `/sitemap-index.xml` existed and `/sitemap.xml` was a
  404, which consoles report as "Sitemap could not be read".
- Aseprite export: the frame header now writes the real chunk count in the
  legacy field. LibreSprite reads only that field, and Aseprite ignored the
  new field when it was smaller than 0xFFFF, so both apps read past the frame
  (reported as "Unsupported chunk type 61946").
- Guide Article structured data now uses ISO 8601 dates (from the repository
  history), keeps publication and modification dates separate, and includes an
  absolute image URL; Open Graph type is page-specific.
- The guides hub now shares the same page shell as every other content page,
  so the breadcrumb no longer moves between pages, and a stable scrollbar
  gutter stops horizontal jumps between short and long pages.
- Format capability wording on the formats, WebP, and APNG pages was corrected
  to distinguish still-frame sequences from single animated files.
- Missing spaces around inline links on the About, Privacy, Formats,
  Splitter, and Aseprite guide pages.
- Horizontal page overflow on small screens after loading a sheet.
- Number fields can be cleared and retyped instead of snapping back.
- The animation preview keeps the frame aspect ratio at every size.
- Frame thumbnails preserve their aspect ratio.
- Corrected format capability claims (WebP is a still-frame export, ICO and
  Pixly carry alpha in their PNG payloads).
- Guides hub and privacy page content expanded for clarity.
- Mobile number fields now have stepper buttons, since browsers hide the
  native spinners on touch devices.
- The select chevron is inset from the input border and theme-aware.
- The old Aseprite guide URL redirects to the retargeted tags guide.
- The SEO audit now flags missing spaces around inline elements.

## [0.1.0] - 2026-12-19

First public build. Published before tag/release versioning was adopted, so
this build has no GitHub tag or release; 0.2.0 above is the first tagged
release.

### Added

- Browser-only spritesheet converter: upload, grid controls, margins and
  spacing, frame order, per-cell include/exclude, skip-empty, live animation
  preview, and a frame strip.
- Exports: animated GIF; Aseprite project with row tags and per-frame
  durations; FLIC (`.flc` and 320x200 `.fli`); Pixly `.anim` (XML plus
  companion PNG, zipped); PNG, WebP, JPEG, BMP, TGA, QOI and PCX frame
  sequences; multi-size ICO icons.
- Web Worker encoding with progress, cancel, and crash recovery.
- Static Astro site: home, four format landing pages, a formats matrix,
  four guides, about, privacy, and a 404 page.
- SEO plumbing: canonical URLs, per-page titles and descriptions, Open Graph
  and Twitter cards, JSON-LD, breadcrumbs, sitemap, and robots.txt.
- Verification: 52 unit tests (every encoder decoded back by an independent
  reader), 22 Playwright browser tests across every export, and axe-core
  WCAG A/AA audits on six page types.
- Performance budget checks: 75 KB initial JS (gzip), 4 KB CSS, 34 KB lazy
  encoder worker.
- Security headers and a Content Security Policy for Cloudflare Pages.
- GitHub Actions CI: lint, type check, unit tests, build, link check,
  performance budget, and Playwright.
- Live deployment on Cloudflare Pages: https://spritesheet-to-animation.pages.dev/

### Fixed

- QOI header dimensions were written little-endian instead of big-endian.
- Scaled exports kept the old project dimensions, producing inconsistent
  Aseprite and Pixly files.
- GIF transparency could be lost when the quantizer merged transparent colors.
- Aseprite and FLIC now reject frame counts and sizes the formats cannot store.
- ZIP packing now rejects duplicate entry names instead of overwriting.
- Large sheets are bounded to prevent browser memory exhaustion.
- Dropping a file outside the converter no longer navigates away from the page.

### Security

- All processing is client-side; there is no upload endpoint or stored user data.
- Input dimensions, frame counts, and output sizes are validated before allocation.
- See [SECURITY.md](SECURITY.md) for the dependency audit note and reporting process.

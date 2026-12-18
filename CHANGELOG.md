# Changelog

All notable changes to this project are documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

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
- A redesigned 1200x630 social preview rendered from the browser engine, with
  `og:image` dimensions and alt text.

### Fixed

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

First public build.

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

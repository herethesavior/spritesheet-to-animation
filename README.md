# Spritesheet to Animation

Convert sprite sheets into **GIF, APNG, animated WebP, Aseprite, FLIC, Pixly, PNG, WebP, JPEG, BMP, TGA, QOI, PCX, and ICO** - entirely in the browser, with no upload.

[![CI](https://github.com/herethesavior/spritesheet-to-animation/actions/workflows/ci.yml/badge.svg)](https://github.com/herethesavior/spritesheet-to-animation/actions/workflows/ci.yml)

**Live: [spritesheet-to-animation.pages.dev](https://spritesheet-to-animation.pages.dev/)**

All 12 format families (14 export options) are implemented and tested, and the site is deployed on Cloudflare Pages.

## Why

Most "spritesheet to GIF" tools only do GIF. This one covers the whole output matrix:

| Output | Kind |
| --- | --- |
| GIF | animated |
| APNG | animated PNG |
| WebP (animated) | animated |
| Aseprite (`.ase`, `.aseprite`) | animation project with tags |
| FLIC (`.flc`, `.fli`) | animated |
| Pixly (`.anim`) | animation project (ZIP with PNG sheet) |
| PNG | frame sequence |
| WebP | frame sequence |
| JPEG | frame sequence |
| BMP | frame sequence |
| TGA | frame sequence |
| QOI | frame sequence |
| PCX | frame sequence |
| ICO | multi-size icon |

Every conversion runs locally in a Web Worker. There is no backend, no account, and no upload endpoint. Animated formats produce one file, Aseprite produces one project, Pixly produces a ZIP with its manifest and PNG sheet, and still formats produce one file per frame (packed into a ZIP when there is more than one, or one ICO per frame).

## The converter

- Upload, paste, or drag a sheet (PNG, JPG, WebP, GIF, BMP, AVIF).
- Set columns and rows, with margins and spacing for packed sheets.
- Preview the animation, click cells to include or exclude them, reorder by row or column.
- Pick an output format and the options that format actually supports.
- Export with progress and cancel.

Input is capped at 8192 px per side and 16 megapixels so it stays stable in a browser tab.

## Sample assets

The bundled demo sheets are an original slime sprite and the Mira walk sheet, original
artwork by the site author.

## Development
Requirements: Node 22+ and npm.

```sh
npm install
npm run dev
```

Open http://localhost:4321.

| Script | What it does |
| --- | --- |
| `npm run dev` | Astro dev server |
| `npm run build` | Static production build to `dist/` |
| `npm run preview` | Preview the production build |
| `npm run check` | Astro + TypeScript diagnostics |
| `npm test` | Unit tests (Vitest) |
| `npm run test:e2e` | Browser tests (Playwright) |
| `npm run check:links` | Verify internal links in the built site |
| `npm run check:budget` | Enforce the JS/CSS size budget |
| `npm run audit:seo` | Audit titles, canonicals, JSON-LD, sitemap and ToC on the built site |
| `npm run audit:live` | Crawl the deployed site |
| `npm run generate:examples` | Regenerate the sample exports from the real converter |
| `npm run lint` | Biome lint + format check |

## Architecture

```text
src/
  lib/spritesheet/   grid math, slicing, scaling, tags, project prep
  lib/encoders/      one writer per format
  lib/workers/       typed worker protocol + client
  workers/           the encoder worker
  components/        React converter island
  pages/             Astro pages (tools, formats, guides)
  styles/            design tokens and global CSS
tests/               unit tests and independent decoders
e2e/                 Playwright tests
docs/formats.md      format matrix and manual release checklist
```

The core is pure TypeScript with no DOM dependency, so every encoder is testable in Node and runs unchanged in a worker.

## Documentation

- [Changelog](CHANGELOG.md)
- [Contributing](CONTRIBUTING.md)
- [Security policy](SECURITY.md)
- [Code of Conduct](CODE_OF_CONDUCT.md)
- [Format support and verification](docs/formats.md)

## License

MIT. See [LICENSE](LICENSE).

Aseprite, Pixly, and FLIC are referenced for interoperability only. This project is not affiliated with or endorsed by their owners. Format implementations are written from public specifications and documentation.

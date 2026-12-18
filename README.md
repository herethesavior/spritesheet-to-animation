# Spritesheet to Animation

Convert sprite sheets into **GIF, Aseprite, WebP, FLIC, Pixly, PNG, BMP, TGA, QOI, PCX, JPEG, and ICO** - entirely in the browser, with no upload.

[![CI](https://github.com/herethesavior/spritesheet-to-animation/actions/workflows/ci.yml/badge.svg)](https://github.com/herethesavior/spritesheet-to-animation/actions/workflows/ci.yml)

**Live: [spritesheet-to-animation.pages.dev](https://spritesheet-to-animation.pages.dev/)**

All 12 format families are implemented and tested, and the site is deployed on Cloudflare Pages.

## Why

Most "spritesheet to GIF" tools only do GIF. This one covers the whole output matrix:

| Output | Kind |
| --- | --- |
| GIF | animated |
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

Every conversion runs locally in a Web Worker. There is no backend, no account, and no upload endpoint. Animated and project formats produce one file; still formats produce one file per frame inside a ZIP.

## The converter

- Upload, paste, or drag a sheet (PNG, JPG, WebP, GIF, BMP, AVIF).
- Set columns and rows, with margins and spacing for packed sheets.
- Preview the animation, click cells to include or exclude them, reorder by row or column.
- Pick an output format and the options that format actually supports.
- Export with progress and cancel.

Input is capped at 8192 px per side and 16 megapixels so it stays stable in a browser tab.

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

## Deployment

Live at **https://spritesheet-to-animation.pages.dev/**, hosted on **Cloudflare Pages**.

Pushes to `main` deploy automatically once the repository has these two secrets
(Settings → Secrets and variables → Actions):

- `CLOUDFLARE_API_TOKEN` - a token with **Cloudflare Pages: Edit**
- `CLOUDFLARE_ACCOUNT_ID` - the account ID shown by `npx wrangler whoami`

The `deploy` job runs only after the full `verify` job passes. Without the secrets it
is skipped with a notice, so the pipeline stays green.

Manual deploy (after `npx wrangler login`):

```sh
npm run build
npx wrangler pages deploy dist --project-name spritesheet-to-animation --branch main
```

The project was created once with `wrangler pages project create spritesheet-to-animation --production-branch main --force`.
In 2026 the Pages CLI delegates new projects to the Workers-based Pages unless `--force` is
passed; once the project exists, plain `pages deploy` works normally.

When a custom domain is connected, update `site` in `astro.config.mjs`. The sitemap and
robots.txt follow it automatically.

## Documentation

- [Changelog](CHANGELOG.md)
- [Contributing](CONTRIBUTING.md)
- [Security policy](SECURITY.md)
- [Code of Conduct](CODE_OF_CONDUCT.md)
- [Format support and verification](docs/formats.md)

## License

MIT. See [LICENSE](LICENSE).

Aseprite, Pixly, and FLIC are referenced for interoperability only. This project is not affiliated with or endorsed by their owners. Format implementations are written from public specifications and documentation.

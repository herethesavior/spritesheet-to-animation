# Spritesheet to Animation

Turn one sprite sheet into an animation, an editable sprite project, or a sequence of image files - in the browser, with no upload.

In development. The converter exports **animated GIF**, **Aseprite**, **FLIC**, **Pixly**, and frame sequences as **PNG, WebP, JPEG, BMP, TGA, QOI, PCX, ICO**.

## Why

Most "spritesheet to GIF" tools only do GIF. This one covers the whole output matrix:

| Output | Kind | Status |
| --- | --- | --- |
| GIF | animated | ✅ |
| Aseprite (`.ase`, `.aseprite`) | animation project | ✅ |
| FLIC (`.flc`, `.fli`) | animated | ✅ |
| Pixly (`.anim`) | animation project (ZIP with PNG sheet) | ✅ |
| PNG | frame sequence | ✅ |
| WebP | frame sequence | ✅ |
| JPEG | frame sequence | ✅ |
| BMP | frame sequence | ✅ |
| TGA | frame sequence | ✅ |
| QOI | frame sequence | ✅ |
| PCX | frame sequence | ✅ |
| ICO | multi-size icon | ✅ |

Every conversion runs locally in a Web Worker. There is no backend, no account, and no upload endpoint.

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
| `npm run lint` | Biome lint + format check |

## Architecture

```text
src/
  lib/spritesheet/   grid math, slicing, frame model, scaling
  lib/encoders/      GIF, PNG, ZIP, and the remaining format writers
  lib/workers/       typed worker protocol + client
  workers/           the encoder worker
  components/        React converter island
  pages/             Astro pages
  styles/            design tokens and global CSS
tests/               unit tests and fixtures
e2e/                 Playwright tests
```

The core is pure TypeScript with no DOM dependency, so every encoder is testable in Node and runs unchanged in a worker.

## Deployment

The site is a static build, deployed on **Cloudflare Pages** from this GitHub repository.

1. In the Cloudflare dashboard, create a Pages project and connect
   `herethesavior/spritesheet-to-animation`.
2. Framework preset: Astro (or none).
3. Build command: `npm run build`
4. Build output directory: `dist`
5. Environment: set `NODE_VERSION` to `22` or newer.

When a custom domain is connected, update `site` in `astro.config.mjs` and the
sitemap URL in `public/robots.txt`.

## License

MIT. See [LICENSE](LICENSE).

Aseprite, Pixly, and FLIC are referenced for interoperability only. This project is not affiliated with or endorsed by their owners. Format implementations are written from public specifications and documentation.

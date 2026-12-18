# Spritesheet to Animation

Turn one sprite sheet into an animation, an editable sprite project, or a sequence of image files - in the browser, with no upload.

In development. The converter currently exports **animated GIF** and **ZIP of PNG frames**; the remaining formats are being added in verified batches.

## Why

Most "spritesheet to GIF" tools only do GIF. This one is built to cover the whole output matrix:

| Output | Kind | Status |
| --- | --- | --- |
| GIF | animated | ✅ |
| PNG | frame sequence | ✅ |
| Aseprite (`.ase`, `.aseprite`) | animation project | planned |
| WebP | still / animated | planned |
| BMP | frame sequence | planned |
| TGA | frame sequence | planned |
| QOI | frame sequence | planned |
| PCX | frame sequence | planned |
| ICO | multi-size icon | planned |
| JPEG | frame sequence | planned |
| FLIC (`.flc`, `.fli`) | animated | planned |
| Pixly (`.anim`) | animation project | planned |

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

Hosted on **Cloudflare Pages**, built from this GitHub repository.

- Build command: `npm run build`
- Output directory: `dist`
- Node version: 22+

## License

MIT. See [LICENSE](LICENSE).

Aseprite, Pixly, and FLIC are referenced for interoperability only. This project is not affiliated with or endorsed by their owners. Format implementations are written from public specifications and documentation.

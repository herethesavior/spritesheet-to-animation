# Contributing

Thanks for helping. This project is a browser-only spritesheet converter; small,
well-tested changes are welcome.

By participating you agree to the [Code of Conduct](CODE_OF_CONDUCT.md).

## Setup

Requirements: Node 22+ and npm.

```sh
npm install
npm run dev
```

The dev server runs at http://localhost:4321.

## Before opening a pull request

Run the same checks as CI:

```sh
npm run lint
npm run check
npm test
npm run build
npm run check:links
npm run check:budget
npm run test:e2e
```

`npm run test:e2e` builds and previews the production output, so it needs a
Playwright browser once: `npx playwright install chromium`.

## Project layout

```text
src/lib/spritesheet/   grid math, slicing, scaling, tags
src/lib/encoders/      one file per output format
src/lib/workers/       typed worker protocol and client
src/workers/           the encoder worker
src/components/        React converter island
src/pages/             Astro pages (tool pages, guides, formats)
tests/                 unit tests and independent decoders
e2e/                   Playwright tests
docs/formats.md        format matrix and manual release checklist
```

## Adding or changing a format encoder

1. Implement the writer in `src/lib/encoders/`.
2. Add an independent decoder under `tests/decoders/` and round-trip tests.
   The decoder must not share code with the encoder.
3. Register the format in `src/lib/workers/protocol.ts`,
   `src/components/converter/formats.ts`, and `src/workers/encoder.worker.ts`.
4. Add a case to `e2e/converter.e2e.ts` that downloads the file and checks its
   magic bytes.
5. Update `docs/formats.md` with the output shape and how it is verified.

## Style

- TypeScript strict, no `any` unless it is genuinely unavoidable.
- Formatting and linting: `npm run lint:fix` (Biome).
- Conventional Commits: `feat:`, `fix:`, `docs:`, `test:`, `perf:`, `refactor:`,
  `chore:`.
- Keep encoders pure: no DOM access, so they stay testable in Node and runnable
  in a worker.

## Reporting bugs

Use the issue templates:
[bug report](https://github.com/herethesavior/spritesheet-to-animation/issues/new?template=bug_report.yml)
or
[feature request](https://github.com/herethesavior/spritesheet-to-animation/issues/new?template=feature_request.yml).

Security issues go through [SECURITY.md](SECURITY.md), never a public issue.

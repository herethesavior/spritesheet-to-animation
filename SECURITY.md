# Security policy

## Supported versions

Only the latest release on `main` is supported with security fixes.

| Version | Supported |
| --- | --- |
| 0.1.x | yes |
| older | no |

## Reporting a vulnerability

**Please do not open a public issue for a security problem.**

Use GitHub's private vulnerability reporting:

https://github.com/herethesavior/spritesheet-to-animation/security/advisories/new

Include:

- What the issue is and its impact.
- Browser and operating system.
- Reproduction steps, ideally with a sample file.
- Whether it can leak data, execute code, or crash the tab.

You should get an acknowledgement within about 7 days. There is no bug bounty;
credit in the advisory is offered if you want it.

## Scope

This project is a static site with no backend and no user accounts. Relevant
issues include:

- Crafted images that crash, hang, or exhaust memory in the converter.
- Cross-site scripting in generated pages or downloaded file names.
- Anything that causes sprite data to leave the browser.
- Vulnerabilities in shipped runtime dependencies.

Out of scope: the file formats themselves, third-party services (GitHub,
Cloudflare), and social engineering.

## Design notes

- Files are decoded, sliced, and encoded in the browser. Nothing is uploaded.
- Input is capped at 8192 px per side and 16 megapixels, and the encoders
  reject frame counts the formats cannot store.
- The deployed site sends a Content Security Policy and standard security
  headers (see `public/_headers`).
- Exports are generated locally; no user content is persisted.

## Dependency audit

`npm audit` reports four moderate advisories in `css-what`, reached through
`svgo` inside Astro's build tooling. They affect the build pipeline, not code
shipped to the browser, and the suggested fix downgrades Astro to 5.x. We keep
Astro current instead of downgrading, and revisit this when the advisory is
fixed upstream.

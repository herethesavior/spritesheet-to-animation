# Format support and verification

Every export is implemented in `src/lib/encoders/` and runs in the encoder worker.
This document tracks what each format can represent and how it is verified.

## Matrix

| Format | Extensions | Output shape | Animation | Alpha | Encoder | Verified by |
| --- | --- | --- | --- | --- | --- | --- |
| GIF | `.gif` | one file | yes | 1-bit | `gif.ts` | gifuct-js decode, Playwright magic bytes |
| APNG | `.png` | one file | yes | full | `apng.ts` | Chunk reader in `tests/decoders/apng.ts`, pngjs default image, Playwright `ImageDecoder` |
| WebP (animated) | `.webp` | one file | yes | full | `animated-webp.ts` | RIFF reader in `tests/decoders/animated-webp.ts`, Playwright `ImageDecoder` |
| Aseprite | `.ase`, `.aseprite` | one project | yes + tags | full | `aseprite.ts` | Independent `.ase` parser in `tests/decoders/ase.ts` |
| FLIC | `.flc`, `.fli` | one file | yes | none | `flic.ts` | Independent FLIC reader in `tests/decoders/flic.ts` |
| Pixly | `.anim` (+ `.png`) | ZIP of two files | yes | in PNG sheet | `pixly.ts` | XML assertions + pngjs decode |
| PNG | `.png` | frame sequence | no | full | `png.ts` | pngjs decode |
| WebP | `.webp` | frame sequence | no | full | `canvas.ts` | Browser codec, Playwright RIFF check |
| JPEG | `.jpg`, `.jpeg` | frame sequence | no | none | `canvas.ts` | Browser codec, Playwright SOI check |
| BMP | `.bmp` | frame sequence | no | 32-bit kept | `bmp.ts` | Independent BMP reader in `tests/decoders/bmp.ts` |
| TGA | `.tga` | frame sequence | no | full | `tga.ts` | Independent TGA reader in `tests/decoders/tga.ts` |
| QOI | `.qoi` | frame sequence | no | full | `qoi.ts` | Independent QOI reader in `tests/decoders/qoi.ts` |
| PCX | `.pcx` | frame sequence | no | none | `pcx.ts` | Independent PCX reader in `tests/decoders/pcx.ts` |
| ICO | `.ico` | icon per frame | no | full (PNG) | `ico.ts` | Directory parse + pngjs decode per size |

## Format notes

- **GIF**: one shared palette for all frames, 1-bit transparency, delays carried
  across frames to keep the loop duration. Semitransparent pixels are thresholded
  at 50% alpha.
- **APNG**: the same lossless RGBA frames as the PNG export, assembled into one
  animated file with acTL/fcTL/fdAT chunks. The first frame is a standard PNG.
- **Animated WebP**: the browser encodes each frame as a still WebP; the frames
  are then muxed into a RIFF animation (VP8X, ANIM, ANMF) without re-encoding.
- **Aseprite**: one RGBA layer, one compressed cel per frame, per-frame duration,
  document grid set to the frame size, optional row tags. Layers from the source
  sheet cannot be recovered.
- **FLIC**: 8-bit indexed with a global palette. `.flc` keeps any size; `.fli`
  centers frames on a fixed 320x200 canvas. No transparency.
- **Pixly**: XML 1.5 manifest plus a companion PNG sheet. The legacy
  `totalCollumns`/`collumn` spelling is required. The PNG is stored bottom-up
  relative to the XML rows, matching the original format.
- **BMP**: 32-bit `BI_RGB` keeps the alpha byte, but the BMP specification
  treats that byte as unused, so some readers show the image opaque. Readers
  that understand 32-bit BGRA (game engines, most image libraries) keep it.
- **WebP / JPEG**: encoded by the browser through `OffscreenCanvas`. JPEG
  composites transparency onto the chosen background.
- **PCX**: 8-bit indexed, 256-color palette, no alpha.
- **ICO**: 16, 24, 32, 48, 64, 128, and 256 px PNG entries per frame.

## Manual release checklist

Automated tests cover structure and pixels, but native applications are the real
judges. Once per release, open a sample export in each available app and note the
result:

- [ ] Aseprite: open the `.aseprite` export, check frames, durations, tags, grid.
- [ ] LibreSprite: open the `.aseprite` and Pixly exports.
- [ ] ffmpeg: decode the `.flc` export (`ffmpeg -i animation.flc out_%03d.png`).
- [ ] ImageMagick: `identify` the BMP, TGA, QOI, PCX, and ICO exports.
- [ ] Browser: play the GIF, the APNG, and the animated WebP; open the WebP/JPEG frames.

Not every tool is installed in every environment. Record what was checked and
what was skipped in the pull request.

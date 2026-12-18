// Renders the social preview image (1200x630) with the real browser engine.
// Run with: node scripts/generate-og.mjs
import { readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const slime = readFileSync('public/samples/slime.png').toString('base64');

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: 1200px; height: 630px; overflow: hidden; }
  body {
    position: relative;
    display: flex;
    flex-direction: column;
    padding: 52px 64px 40px;
    background: #f7f5f0;
    color: #16130f;
    font-family: "Segoe UI", system-ui, -apple-system, sans-serif;
  }
  .checker {
    position: absolute;
    inset: 0;
    background-image: repeating-conic-gradient(rgba(22,19,15,.05) 0% 25%, transparent 0% 50%);
    background-size: 20px 20px;
    -webkit-mask-image: radial-gradient(70% 90% at 88% 8%, #000 8%, transparent 68%);
    mask-image: radial-gradient(70% 90% at 88% 8%, #000 8%, transparent 68%);
  }
  header { position: relative; display: flex; align-items: center; gap: 14px; }
  .mark {
    width: 40px; height: 40px;
    display: grid; place-items: center;
    border-radius: 11px;
    background: #16130f;
  }
  .brand { font-size: 21px; font-weight: 700; letter-spacing: -.02em; }
  .brand .arrow { color: #ff5a1f; }
  main {
    position: relative;
    flex: 1;
    display: grid;
    grid-template-columns: 1fr 392px;
    align-items: center;
    gap: 56px;
    padding: 14px 0 6px;
  }
  .eyebrow {
    display: inline-flex; align-items: center; gap: 8px;
    padding: 7px 13px;
    border: 1px solid #e8e2d8; border-radius: 999px;
    background: rgba(255,253,250,.78);
    font-family: ui-monospace, Consolas, monospace;
    font-size: 12px; letter-spacing: .1em; text-transform: uppercase;
    color: #6f6a62;
  }
  .eyebrow::before { content: ""; width: 7px; height: 7px; border-radius: 50%; background: #ff5a1f; }
  h1 { margin: 20px 0 14px; font-size: 80px; line-height: .93; letter-spacing: -.05em; font-weight: 800; }
  h1 em { font-style: normal; color: #b93b07; }
  .sub { max-width: 540px; color: #6f6a62; font-size: 21px; line-height: 1.42; }
  .chips { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 22px; }
  .chips span {
    padding: 6px 11px;
    border: 1px solid #e8e2d8; border-radius: 999px;
    background: #fffdfa;
    font-family: ui-monospace, Consolas, monospace;
    font-size: 13px; color: #6f6a62;
  }
  .chips span:first-child { border-color: #ff5a1f; color: #b93b07; }
  .visual { display: flex; flex-direction: column; gap: 12px; }
  .stage {
    position: relative;
    display: grid; place-items: center;
    height: 320px;
    border: 1px solid #e8e2d8; border-radius: 20px;
    background-color: #fffdfa;
    background-image: repeating-conic-gradient(#f0ece4 0% 25%, transparent 0% 50%);
    background-size: 20px 20px;
    box-shadow: 0 1px 2px rgba(22,19,15,.05), 0 26px 54px -32px rgba(22,19,15,.4);
  }
  .slime {
    width: 256px; height: 256px;
    background-image: url(data:image/png;base64,${slime});
    background-repeat: no-repeat;
    background-size: 1024px 512px;
    background-position: 0 -256px;
    image-rendering: pixelated;
  }
  .playbar {
    display: flex; align-items: center; gap: 10px;
    padding: 10px 14px;
    border: 1px solid #e8e2d8; border-radius: 12px;
    background: #fffdfa;
    font-family: ui-monospace, Consolas, monospace;
    font-size: 12px; color: #6f6a62;
  }
  .playbar .play {
    display: grid; place-items: center;
    width: 22px; height: 22px;
    border-radius: 7px;
    background: #ff5a1f; color: #16130f;
    font-size: 10px;
  }
  .playbar .right { margin-left: auto; }
  footer {
    position: relative;
    display: flex; align-items: center; justify-content: space-between;
    padding-top: 20px;
    border-top: 1px solid #e8e2d8;
    font-family: ui-monospace, Consolas, monospace;
    font-size: 13px; color: #6f6a62;
  }
</style>
</head>
<body>
  <div class="checker"></div>
  <header>
    <span class="mark">
      <svg width="20" height="20" viewBox="0 0 14 14" aria-hidden="true">
        <rect x="0" y="0" width="6" height="6" fill="#ff5a1f"></rect>
        <rect x="8" y="0" width="6" height="6" fill="#fffdfa" opacity=".38"></rect>
        <rect x="0" y="8" width="6" height="6" fill="#fffdfa" opacity=".38"></rect>
        <rect x="8" y="8" width="6" height="6" fill="#ff5a1f"></rect>
      </svg>
    </span>
    <span class="brand">Spritesheet <span class="arrow">→</span> Animation</span>
  </header>
  <main>
    <div>
      <div class="eyebrow">Free · No upload · Open source</div>
      <h1>Spritesheet<br>to <em>Animation</em></h1>
      <p class="sub">GIF, Aseprite, WebP, FLIC, PNG and 8 more formats - straight from your sheet, in your browser.</p>
      <div class="chips">
        <span>.gif</span><span>.ase</span><span>.webp</span><span>.flc</span><span>.png</span><span>.anim</span><span>+6</span>
      </div>
    </div>
    <div class="visual">
      <div class="stage"><div class="slime"></div></div>
      <div class="playbar">
        <span class="play">▶</span>
        <span>12 fps</span>
        <span class="right">8 frames · 32×32</span>
      </div>
    </div>
  </main>
  <footer>
    <span>spritesheet-to-animation.pages.dev</span>
    <span>Pixel-perfect · MIT licensed</span>
  </footer>
</body>
</html>`;

const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: { width: 1200, height: 630 },
    deviceScaleFactor: 1,
  });
  await page.setContent(html, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: 'public/og.png' });
  console.log('Wrote public/og.png (1200x630)');
} finally {
  await browser.close();
}

// Enforces the performance budget on the production build.
// Run after `npm run build` with: node scripts/check-budget.mjs
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const budgets = {
  initialJs: 100 * 1024,
  css: 10 * 1024,
  worker: 60 * 1024,
};

const assetsDirectory = 'dist/_astro';
const assets = readdirSync(assetsDirectory);

let initialJs = 0;
let css = 0;
let worker = 0;

for (const name of assets) {
  const size = gzipSync(readFileSync(join(assetsDirectory, name))).length;

  if (name.endsWith('.css')) css += size;
  else if (name.includes('worker')) worker += size;
  else if (name.endsWith('.js')) initialJs += size;
}

const kb = (bytes) => `${(bytes / 1024).toFixed(1)} KB`;

const rows = [
  ['initial JS', initialJs, budgets.initialJs],
  ['CSS', css, budgets.css],
  ['encoder worker', worker, budgets.worker],
];

let failed = false;
for (const [label, value, budget] of rows) {
  const ok = value <= budget;
  if (!ok) failed = true;
  console.log(
    `${ok ? 'ok  ' : 'FAIL'} ${label.padEnd(15)} ${kb(value).padStart(9)} / ${kb(budget)}`,
  );
}

if (failed) {
  console.error('Performance budget exceeded.');
  process.exit(1);
}

console.log('Performance budget met.');

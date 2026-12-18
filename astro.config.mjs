// @ts-check

import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import { defineConfig } from 'astro/config';

// https://astro.build/config
export default defineConfig({
  // Replace with the custom domain once it is chosen.
  site: 'https://spritesheet-to-animation.pages.dev',
  output: 'static',
  integrations: [react(), sitemap({ filter: (page) => !page.endsWith('/404/') })],
  build: {
    inlineStylesheets: 'auto',
  },
  vite: {
    worker: {
      format: 'es',
    },
  },
});

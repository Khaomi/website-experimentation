// @ts-check
import { visualizer } from "rollup-plugin-visualizer";
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// https://astro.build/config
export default defineConfig({
  site: 'https://khaomi.dev',
  integrations: [sitemap()],

  // Dev stuff
  vite: {
  }
});
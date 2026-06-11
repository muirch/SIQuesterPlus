/// <reference types="vitest/config" />
import { fileURLToPath } from 'node:url';

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// GitHub Pages serves a project site under /<repo>/, and the path is
// case-sensitive — it must match the repository name exactly. Override with
// VITE_BASE for a custom domain or a different repo name.
const base = process.env.VITE_BASE ?? '/SIQuesterPlus/';

export default defineConfig({
  base,
  resolve: {
    alias: {
      // bundle core from source so the web app builds without a prior core build
      '@siquesterplus/core': fileURLToPath(
        new URL('../../packages/core/src/index.ts', import.meta.url),
      ),
    },
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'SiQuester+',
        short_name: 'SiQuester+',
        description: 'Browser editor for SIGame .siq packages',
        theme_color: '#1f2933',
        background_color: '#1f2933',
        icons: [{ src: 'favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
      },
      workbox: {
        // cache the app shell + build assets for offline-ish use
        globPatterns: ['**/*.{js,css,html,svg,woff2}'],
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    setupFiles: ['./test/setup.ts'],
    include: ['test/**/*.test.ts', 'test/**/*.test.tsx'],
  },
});

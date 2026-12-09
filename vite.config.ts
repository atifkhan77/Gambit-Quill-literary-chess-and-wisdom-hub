import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const basePath =
  process.env.VITE_BASE_PATH ||
  (process.env.GITHUB_ACTIONS === 'true'
    ? '/Gambit-Quill-literary-chess-and-wisdom-hub/'
    : '/');

// https://vite.dev/config/
export default defineConfig({
  base: basePath,
  worker: {
    format: 'es',
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'robots.txt'],
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2,mjs}'],
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024, // Accommodates pdf.worker and WebLLM bundles
      },
      manifest: {
        name: 'Gambit & Quill',
        short_name: 'GambitQuill',
        description: 'Offline Chess, Game Analysis & Literary Sanctuary',
        theme_color: '#1c1917',
        background_color: '#1c1917',
        display: 'standalone',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
        ],
      },
    }),
  ],
});

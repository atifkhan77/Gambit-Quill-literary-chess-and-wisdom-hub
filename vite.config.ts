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
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('@mlc-ai/web-llm')) return 'webllm-vendor';
          if (id.includes('pdfjs-dist')) return 'pdfjs-vendor';
          if (id.includes('mammoth')) return 'mammoth-vendor';
          if (id.includes('jszip')) return 'jszip-vendor';
          if (id.includes('peerjs')) return 'peerjs-vendor';
          if (id.includes('@supabase/')) return 'supabase-vendor';
        },
      },
    },
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'robots.txt'],
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2,mjs}'],
        globIgnores: [
          '**/webllm-vendor-*.js',
          '**/webLlm.worker-*.js',
          '**/pdf.worker*.mjs',
          '**/pdfjs-vendor-*.js',
          '**/mammoth-vendor-*.js',
          '**/jszip-vendor-*.js',
        ],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024, // Keep initial precache lean (<3 MB per asset)
        runtimeCaching: [
          {
            urlPattern: ({ url }) =>
              /\/assets\/(webllm-vendor|webLlm\.worker|pdfjs-vendor|pdf\.worker(?:\.min)?|mammoth-vendor|jszip-vendor)-/.test(
                url.pathname
              ),
            handler: 'CacheFirst',
            options: {
              cacheName: 'gq-heavy-engines-v1',
              expiration: {
                maxEntries: 16,
                maxAgeSeconds: 60 * 60 * 24 * 30,
              },
            },
          },
          {
            urlPattern: ({ url }) => /\/puzzles\/pack-[^/]+\.json$/.test(url.pathname),
            handler: 'CacheFirst',
            options: {
              cacheName: 'gq-puzzle-packs-v1',
              expiration: {
                maxEntries: 4,
                maxAgeSeconds: 60 * 60 * 24 * 30,
              },
            },
          },
        ],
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

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// The backend that proxies Qwen + serves comms/sync. In dev we proxy /api to it;
// in production the same server serves this built app, so /api is same-origin.
const API_TARGET = process.env.VITE_DEV_API || 'http://localhost:8787';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['fonts/*.ttf', 'icons/*.png', 'demo/*'],
      manifest: {
        name: 'Keep — a keeper for your pet',
        short_name: 'Keep',
        description:
          'Prop up a spare phone. It watches your pet on-device, tells you what they need, and never lets a frame of your home leave the room.',
        theme_color: '#2B2119',
        background_color: '#F5F3EF',
        display: 'standalone',
        orientation: 'portrait',
        categories: ['lifestyle', 'utilities'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // The on-device model weights + tfjs assets are large; cache them so the
        // reflex survives a reload and, once fetched, keeps running fully offline.
        maximumFileSizeToCacheInBytes: 30 * 1024 * 1024,
        globPatterns: ['**/*.{js,css,html,ttf,png,svg,webmanifest}'],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/storage\.googleapis\.com\/tfjs-models\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'tfjs-models',
              expiration: { maxEntries: 40, maxAgeSeconds: 60 * 60 * 24 * 60 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: /\/models\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'keep-models',
              expiration: { maxEntries: 60, maxAgeSeconds: 60 * 60 * 24 * 90 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
      devOptions: { enabled: false },
    }),
  ],
  server: {
    port: 5173,
    proxy: {
      '/api': { target: API_TARGET, changeOrigin: true },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    // tfjs is large; raise the warning ceiling and split the heavy vendors out.
    chunkSizeWarningLimit: 3000,
    rollupOptions: {
      output: {
        manualChunks: {
          tfjs: ['@tensorflow/tfjs', '@tensorflow/tfjs-backend-webgpu'],
          models: ['@tensorflow-models/coco-ssd', '@tensorflow-models/blazeface'],
        },
      },
    },
  },
});

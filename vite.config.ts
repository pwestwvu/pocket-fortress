import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const base = process.env.VITE_BASE_PATH ?? '/pocket-fortress/';

export default defineConfig({
  base,
  worker: {
    format: 'es',
  },
  build: {
    target: 'es2022',
    sourcemap: false,
  },
  plugins: [
    VitePWA({
      registerType: 'prompt',
      includeAssets: [
        'icons/apple-touch-icon-180-v1.png',
        'icons/icon-192.png',
        'icons/icon-512.png',
        'icons/icon-512-maskable.png',
        'assets/tiles/atlas.png',
        'assets/tiles/atlas.json',
        'assets/audio/*.wav',
      ],
      manifest: {
        id: base,
        name: 'Pocket Fortress',
        short_name: 'Pocket Fortress',
        description: 'Clean-room touch-first pixel-art fortress colony simulator',
        start_url: base,
        scope: base,
        display: 'standalone',
        orientation: 'any',
        background_color: '#222034',
        theme_color: '#222034',
        icons: [
          {
            src: 'icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'icons/icon-512-maskable.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        clientsClaim: true,
        globPatterns: ['**/*.{js,css,html,png,wav,mp3,m4a,json,webmanifest,svg}'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
      },
    }),
  ],
});

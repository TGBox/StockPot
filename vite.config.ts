import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  // Relative URLs so the build also works below a sub path.
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.ico', 'apple-touch-icon.png'],
      workbox: { globPatterns: ['**/*.{js,css,html,woff2,png,ico}'] },
      manifest: {
        name: 'StockPot',
        short_name: 'StockPot',
        description: 'Behalte im Blick, welche Lebensmittel du hast und was zuerst weg muss.',
        lang: 'de',
        display: 'standalone',
        start_url: './',
        scope: './',
        background_color: '#fff7e0',
        theme_color: '#2c6a3a',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
    }),
  ],
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
  },
});

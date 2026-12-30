import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import type { Plugin, Rollup } from 'vite';
import { build } from 'vite';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

const { version: OCR_VERSION } = createRequire(import.meta.url)('tesseract.js/package.json') as {
  version: string;
};
const OCR_PATH = `ocr/${OCR_VERSION}/`;

/** Serves the text recognition from this app, so no photo and no request leaves for another host. */
function textRecognition(): Plugin {
  const core = ['relaxedsimd-lstm', 'simd-lstm', 'lstm'].map(
    (variant) => `tesseract.js-core/tesseract-core-${variant}.wasm.js`,
  );
  const files = new Map(
    [
      'tesseract.js/dist/worker.min.js',
      ...core,
      '@tesseract.js-data/deu/4.0.0_best_int/deu.traineddata.gz',
    ].map((path) => [path.slice(path.lastIndexOf('/') + 1), `node_modules/${path}`]),
  );
  return {
    name: 'text-recognition',
    configureServer(server) {
      server.middlewares.use(`/${OCR_PATH}`, (request, response, next) => {
        const name = request.url?.slice(1).split('?')[0] ?? '';
        const file = files.get(name);
        if (!file) return next();
        response.setHeader(
          'Content-Type',
          name.endsWith('.js') ? 'text/javascript' : 'application/gzip',
        );
        response.end(readFileSync(file));
      });
    },
    generateBundle() {
      for (const [name, file] of files) {
        this.emitFile({ type: 'asset', fileName: OCR_PATH + name, source: readFileSync(file) });
      }
    },
  };
}

/** Bundles the script that sends the daily reminders; it runs in GitHub Actions, not in the page. */
function reminderScript(): Plugin {
  return {
    name: 'reminder-script',
    apply: 'build',
    async generateBundle() {
      const result = await build({
        configFile: false,
        logLevel: 'warn',
        publicDir: false,
        build: { ssr: 'src/reminders/send.ts', target: 'node20', write: false },
      });
      const { output } = (Array.isArray(result) ? result[0] : result) as Rollup.RollupOutput;
      this.emitFile({ type: 'asset', fileName: 'erinnerungen.mjs', source: output[0].code });
    },
  };
}

/**
 * Limits what the page may load and where it may send data: GitHub for syncing, Open Food Facts for
 * the names of scanned products, and Jina Reader for loading recipe pages. Left out in development, where Vite needs inline scripts.
 */
function contentSecurityPolicy(): Plugin {
  const policy = [
    "default-src 'self'",
    "connect-src 'self' https://api.github.com https://world.openfoodfacts.org https://r.jina.ai",
    "font-src 'self' data:",
    "img-src 'self' blob: data:",
    "style-src 'self' 'unsafe-inline'",
    "script-src 'self' 'wasm-unsafe-eval'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'none'",
  ].join('; ');
  return {
    name: 'content-security-policy',
    apply: 'build',
    transformIndexHtml: () => [
      {
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content: policy },
        injectTo: 'head-prepend',
      },
    ],
  };
}

export default defineConfig({
  // Relative URLs so the build also works below a sub path.
  base: './',
  define: { __OCR_PATH__: JSON.stringify(OCR_PATH) },
  plugins: [
    react(),
    textRecognition(),
    contentSecurityPolicy(),
    reminderScript(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.ico', 'apple-touch-icon.png'],
      workbox: {
        importScripts: ['push.js'],
        globPatterns: ['**/*.{js,css,html,woff2,png,ico,wasm}'],
        // About 5 MB, so it is only fetched with the first receipt and then kept for offline use.
        globIgnores: ['ocr/**'],
        runtimeCaching: [
          {
            urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.includes('/ocr/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'text-recognition',
              cacheableResponse: { statuses: [200] },
              expiration: { maxEntries: 4 },
            },
          },
        ],
      },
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

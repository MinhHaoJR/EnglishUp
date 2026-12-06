import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
export default defineConfig({
  plugins: [
    react(),
    // Installable app whose files are cached on first visit, so practice opens without a network.
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      includeAssets: ['icons/apple-touch-icon.png', 'icons/favicon-64.png'],
      manifest: {
        name: 'EnglishUp',
        short_name: 'EnglishUp',
        description: 'Luyện tiếng Anh mỗi ngày, kể cả khi không có mạng.',
        lang: 'vi',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        background_color: '#f3f6f9',
        theme_color: '#0b5cad',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: '/icons/maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,woff,woff2,png,svg}'],
        // The face check's MediaPipe runtime loads only in the AI speaking test, never at install.
        globIgnores: ['**/vision_wasm_internal-*', '**/vision_bundle-*'],
        // The Japanese/Chinese vocabulary chunk (still bundled JSON) is larger than Workbox's 2 MB default.
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        navigateFallback: '/index.html',
        // API answers are personal and live: never serve them from the cache.
        navigateFallbackDenylist: [/^\/api\//],
      },
    }),
  ],
  // Same-origin /api keeps the browser free of CORS rules; run the ASP.NET Core API on 5080.
  server: {
    proxy: { '/api': 'http://localhost:5080' },
    // Pre-transform route entries when vite dev starts so the first click does not compile from cold.
    warmup: {
      clientFiles: [
        './src/main.tsx',
        './src/app/App.tsx',
        './src/features/dashboard/Dashboard.tsx',
        './src/features/roadmap/Roadmap.tsx',
        './src/features/vocabulary/Vocabulary.tsx',
        './src/features/listening/Listening.tsx',
        './src/features/speaking/Speaking.tsx',
        './src/features/reading/Reading.tsx',
        './src/features/writing/Writing.tsx',
        './src/features/grammar/Grammar.tsx',
        './src/features/assistant/Assistant.tsx',
        './src/features/assistant/ChatWidget.tsx',
        './src/features/achievements/Achievements.tsx',
        './src/features/game/Game.tsx',
        './src/features/settings/Settings.tsx',
        './src/features/account/Account.tsx',
        './src/features/languages/LanguageWorkspace.tsx',
      ],
    },
    // Visual Studio locks files under server/.vs, which crashes Vite's watcher; the client never imports server/.
    watch: { ignored: ['**/server/**'] },
  },
  preview: { proxy: { '/api': 'http://localhost:5080' } },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom', 'react-router-dom'],
          storage: ['dexie', 'zod'],
        },
      },
    },
  },
  test: {
    globals: true,
    pool: 'threads',
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
    restoreMocks: true,
    exclude: ['**/node_modules/**', '**/dist/**', '**/.claude/**'],
    // The admin library renders every one of ~2,500 words; with all files in parallel that passes 15 s.
    testTimeout: 40_000,
  },
});

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  // The dev server is open to the LAN: keep private files unreadable (Vite's defaults, plus .handoff).
  server: { fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.handoff/**'] } },
  define: { __APP_VERSION__: JSON.stringify(new Date().toISOString().slice(0, 16).replace('T', ' ')) },
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Blindfold Chess Trainer',
        short_name: 'Blindfold',
        description: 'Visualization and blindfold chess training',
        theme_color: '#14161b',
        background_color: '#14161b',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,json}'],
        // The Retention position bank is fetched pack by pack, never all up front.
        globIgnores: ['positions/**'],
        runtimeCaching: [{
          urlPattern: ({ url }) => url.pathname.startsWith('/positions/'),
          handler: 'CacheFirst',
          options: { cacheName: 'positions' },
        }],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        navigateFallback: '/index.html',
      },
    }),
  ],
});

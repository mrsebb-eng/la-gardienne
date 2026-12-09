import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
export default defineConfig({
  base: './',
  plugins: [react(), VitePWA({
    registerType: 'prompt', injectRegister: false,
    includeAssets: ['favicon-32.png', 'logo-rond.jpg', 'logo-carre.jpg', 'logo-noir.jpg', 'icons/*.png'],
    manifest: {
      name: 'La Gardienne de vos Compagnons', short_name: 'La Gardienne', lang: 'fr', dir: 'ltr', start_url: './#/accueil', scope: './', display: 'standalone', orientation: 'any',
      theme_color: '#06563E', background_color: '#06563E', description: 'Agenda des gardes, fiches des animaux, décomptes et comptabilité.',
      icons: [48, 72, 96, 144, 192, 512].map(s => ({ src: `icons/icon-${s}.png`, sizes: `${s}x${s}`, type: 'image/png', purpose: 'any' }))
        .concat([192, 512].map(s => ({ src: `icons/maskable-${s}.png`, sizes: `${s}x${s}`, type: 'image/png', purpose: 'maskable' }))),
    },
    workbox: { globPatterns: ['**/*.{js,css,html,png,jpg,svg,woff2}'], maximumFileSizeToCacheInBytes: 6e6, importScripts: ['sw-actions.js'], navigateFallback: 'index.html',
      runtimeCaching: [{ urlPattern: /cdninstagram|fbcdn/, handler: 'CacheFirst', options: { cacheName: 'miniatures', expiration: { maxEntries: 300 } } }] },
  })],
  build: { chunkSizeWarningLimit: 3000 },
});

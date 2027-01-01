import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
// Politique de sécurité : seuls ces sites peuvent être appelés par l'application. Service Instagram : VITE_IG_SERVICE=https://… au moment du build.
const meta = 'https://*.cdninstagram.com https://*.fbcdn.net';
const CSP = ["default-src 'self'", "script-src 'self' https://accounts.google.com/gsi/client", "style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style", "font-src 'self' data:",
  `img-src 'self' blob: data: ${meta}`, `media-src 'self' blob: data: ${meta}`, `connect-src 'self' blob: data: https://www.googleapis.com https://oauth2.googleapis.com https://accounts.google.com/gsi/ ${meta} ${process.env.VITE_IG_SERVICE || ''}`.trim(),
  'frame-src https://accounts.google.com', "worker-src 'self'", "manifest-src 'self'", "object-src 'self' blob:", "base-uri 'none'", "form-action 'self'"].join('; ');
const csp = { name: 'csp', apply: 'build' as const, transformIndexHtml: (h: string) => h.replace('<meta charset="utf-8">', `<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="${CSP}">`) };
export default defineConfig({
  base: './',
  plugins: [react(), csp, VitePWA({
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

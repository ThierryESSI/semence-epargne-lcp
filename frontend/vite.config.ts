// frontend/vite.config.ts
// © 2024-2026 MaGestion Facile — M. Thierry ESSI
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['logo.png', 'pwa-192.png', 'pwa-512.png'],
      // Manifest généré (source unique) : UNE SEULE référence dans le head HTML.
      manifest: {
        name:             'Semence Epargne',
        short_name:       'SemenceEp',
        description:      'Plateforme de microfinance — Le Credit Panafricain',
        lang:             'fr',
        orientation:      'portrait-primary',
        theme_color:      '#F65A04',
        background_color: '#0F2E52',
        display:          'standalone',
        start_url:        '/',
        scope:            '/',
        categories:       ['finance', 'productivity'],
        icons: [
          { src:'/pwa-192.png', sizes:'192x192', type:'image/png', purpose:'any maskable' },
          { src:'/pwa-512.png', sizes:'512x512', type:'image/png', purpose:'any maskable' },
        ],
        shortcuts: [
          { name:'Mon compte', short_name:'Compte', description:'Voir mon solde', url:'/client',
            icons:[{ src:'/pwa-192.png', sizes:'192x192' }] },
          { name:'Mes transactions', short_name:'Transactions', description:'Historique de mes operations', url:'/client/transactions',
            icons:[{ src:'/pwa-192.png', sizes:'192x192' }] },
        ],
      },
      workbox: {
        // Sécurité: jamais de cache/fallback sur l'API (données sensibles).
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
      },
      devOptions: { enabled: false },
    }),
  ],
  server: {
    port: 3000,
    proxy: { '/api': { target:'http://localhost:4000', changeOrigin:true } },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});

import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { precacheIndexAsRoot, SW_NAVIGATE_FALLBACK } from './src/lib/swNavigation'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      includeAssets: ['favicon.ico', 'apple-touch-icon-180x180.png', 'logo.jpg'],
      manifest: {
        name: 'Classico Social Club',
        // Nom affiché sous l'icône de l'appli installée (Android, ordinateur)
        short_name: 'CSC',
        description: 'Organisation des matchs de foot à 5 entre amis',
        lang: 'fr',
        // Identité stable de l'appli installée (= ancienne valeur implicite, pas de réinstallation)
        id: '/',
        // Toutes les adresses du site (/dispos, /join/…) appartiennent à l'appli installée :
        // sur Android, un lien partagé (WhatsApp, SMS…) peut alors l'ouvrir au lieu du navigateur.
        scope: '/',
        start_url: '/',
        display: 'standalone',
        // Ouvrir les liens du site dans l'appli installée quand le téléphone le permet
        handle_links: 'preferred',
        // Si l'appli est déjà ouverte, on réutilise sa fenêtre et on va directement à l'onglet du lien
        // (au lieu d'empiler une 2e fenêtre). « auto » en repli pour les navigateurs qui ne connaissent pas.
        launch_handler: { client_mode: ['navigate-existing', 'auto'] },
        orientation: 'portrait',
        theme_color: '#020617',
        background_color: '#020617',
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // La page (index.html) est mise en cache AVEC les fichiers de la même version : une page
        // ne peut plus réclamer un fichier d'une ancienne version supprimé du serveur (page noire).
        // Les données Supabase ne sont jamais mises en cache.
        globPatterns: ['**/*.{js,css,html,ico,png,jpg,svg,woff2}'],
        // Page en cache sous / (voir src/lib/swNavigation.ts : /index.html est redirigé par Cloudflare)
        manifestTransforms: [precacheIndexAsRoot],
        navigateFallback: SW_NAVIGATE_FALLBACK,
        cleanupOutdatedCaches: true,
        // Réception des notifications push, même appli fermée
        importScripts: ['push-sw.js'],
      },
    }),
  ],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'supabase', test: /node_modules[\\/]@supabase/ },
            // Le rendu serveur de React (image de la compo) reste dans son propre morceau, chargé à la demande
            { name: 'react', test: /node_modules[\\/](react|react-dom|react-router)[\\/](?!server|cjs[\\/]react-dom-server)/ },
          ],
        },
      },
    },
  },
})

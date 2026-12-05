/// <reference types="vitest/config" />
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// Fase 10: `vite build --mode android` (npm run build:android) genera la web de l'APK a dist-android, sense
// Service Worker: dins de l'aplicació Android els fitxers ja són al dispositiu i les versions noves
// arriben amb l'APK, així que un Service Worker només podria servir una versió antiga desada a la memòria cau.
export default defineConfig(({ mode }) => {
  const android = mode === 'android';
  return {
  // Rutes relatives: l'app funciona des d'un subdirectori, des de fitxers locals i dins de Capacitor.
  base: './',
  // Dev server accessible des del preview d'Arena (host dinàmic) i des de la xarxa local.
  server: { host: true, allowedHosts: true },
  define: {
    __APP_VERSION__: JSON.stringify(process.env.npm_package_version ?? '0.0.0'),
  },
  resolve: android
    ? { alias: { 'virtual:pwa-register/react': fileURLToPath(new URL('./src/embedded/pwa-register-stub.ts', import.meta.url)) } }
    : undefined,
  build: android ? { outDir: 'dist-android' } : undefined,
  plugins: [
    react(),
    !android && VitePWA({
      // 'prompt': mai no es recarrega l'app sola mentre algú està treballant en un formulari.
      registerType: 'prompt',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        id: 'cat.gestioapicola.pro',
        name: 'Gestió Apícola Pro',
        short_name: 'Apícola Pro',
        description: 'Gestió professional d\'apiaris i ruscos, amb dades al dispositiu i sense connexió.',
        lang: 'ca',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'any',
        background_color: '#2b2118',
        theme_color: '#2b2118',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,woff}'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  test: {
    environment: 'node',
    setupFiles: ['src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
  };
});

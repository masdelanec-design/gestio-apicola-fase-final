import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

/** Apòstrofs tipogràfics (’) al text visible de la versió allotjada: només entre lletres, dins del codi font. */
function typographicApostrophes(): Plugin {
  return {
    name: 'typographic-apostrophes',
    enforce: 'pre',
    transform(code, id) {
      if (!/[\\/]src[\\/].*\.tsx?$/.test(id)) return null;
      return code.replace(/(?<=\p{L})\\?'(?=\p{L})/gu, '’');
    },
  };
}

// Versió d'un sol fitxer HTML (JS, CSS i tipografia incrustats) per allotjar-la com a pàgina publicada.
// Sense Service Worker i amb router en memòria. S'executa amb: npm run build:embedded
export default defineConfig({
  base: './',
  define: { __APP_VERSION__: JSON.stringify(process.env.npm_package_version ?? '0.0.0') },
  resolve: {
    alias: {
      'virtual:pwa-register/react': fileURLToPath(new URL('./src/embedded/pwa-register-stub.ts', import.meta.url)),
    },
  },
  plugins: [typographicApostrophes(), react(), viteSingleFile()],
  build: { outDir: 'dist-embedded', assetsInlineLimit: 100_000_000, cssCodeSplit: false },
});

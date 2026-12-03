import type { CapacitorConfig } from '@capacitor/cli';

// Fase 10: afegir la plataforma amb `npm run build && npx cap add android && npx cap sync`.
// L'identificador de paquet (appId) és provisional: canvia'l abans de publicar a Google Play.
const config: CapacitorConfig = {
  appId: 'cat.gestioapicola.pro',
  appName: 'Gestió Apícola Pro',
  webDir: 'dist',
};

export default config;

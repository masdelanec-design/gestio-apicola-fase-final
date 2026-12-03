import type { CapacitorConfig } from '@capacitor/cli';

// Fase 10: aplicació Android. La web de l'APK es genera amb `npm run build:android` (carpeta dist-android,
// sense Service Worker) i es copia al projecte natiu amb `npm run android:sync`. L'APK de proves el compila
// GitHub Actions (.github/workflows/android.yml) o Android Studio (`npm run android:apk`).
// L'identificador de paquet (appId) és provisional: canvia'l abans de publicar a Google Play. Un cop hi hagi
// dades als mòbils, no s'ha de canviar: Android el considera una altra aplicació (amb una altra base de dades).
const config: CapacitorConfig = {
  appId: 'cat.gestioapicola.pro',
  appName: 'Gestió Apícola Pro',
  webDir: 'dist-android',
  android: {
    // Mai no carrega contingut mixt (http dins d'https): l'app no fa servir cap servidor.
    allowMixedContent: false,
  },
  plugins: {
    SplashScreen: {
      // Es tanca en quant l'app ha arrencat (src/platform/nativeShell.ts); els 3 s només són el límit de seguretat.
      launchShowDuration: 3000,
      launchAutoHide: true,
      backgroundColor: '#2b2118',
      showSpinner: false,
    },
    SystemBars: {
      // L'app ja reserva l'espai de les barres del sistema amb env(safe-area-inset-*).
      insetsHandling: 'native',
      style: 'DARK',
    },
  },
};

export default config;

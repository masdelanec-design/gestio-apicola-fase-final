/**
 * Integració amb Android (Fase 10): botó «Enrere» del sistema i pantalla d'inici.
 * Al navegador no fa res.
 */
import { App } from '@capacitor/app';
import { SplashScreen } from '@capacitor/splash-screen';
import { isNative } from './runtime';

export interface BackActions {
  back: () => void;
  minimize: () => void;
}

/**
 * «Enrere» d'Android: torna a la pantalla anterior de l'app; a la primera pantalla, la minimitza
 * (com fan les apps d'Android). Mai no la tanca del tot, perquè un formulari a mitges no es perdi.
 */
export function handleBackButton(canGoBack: boolean, actions: BackActions): void {
  if (canGoBack) actions.back();
  else actions.minimize();
}

/** Tanca la pantalla d'inici en quant l'app (o la pantalla d'error d'arrencada) ja s'ha dibuixat. */
export function hideSplashScreen(): void {
  if (!isNative()) return;
  void SplashScreen.hide().catch(() => undefined);
}

/** Instal·la el comportament natiu. Retorna la funció per desfer-lo (proves). */
export async function installNativeShell(): Promise<() => void> {
  if (!isNative()) return () => undefined;
  const handle = await App.addListener('backButton', ({ canGoBack }) => {
    handleBackButton(canGoBack, {
      back: () => window.history.back(),
      minimize: () => { void App.minimizeApp().catch(() => undefined); },
    });
  });
  return () => { void handle.remove(); };
}

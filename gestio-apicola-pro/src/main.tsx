import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/atkinson-hyperlegible/400.css';
import '@fontsource/atkinson-hyperlegible/700.css';
import './styles/global.css';
import { App } from './app/App';
import { DeviceProvider } from './app/DeviceContext';
import { StartupError } from './app/StartupError';
import { ensureDeviceIdentity } from './data/meta';
import { requestPersistentStorage } from './services/storageService';
import { hideSplashScreen, installNativeShell } from './platform/nativeShell';
import { seedCrowdfundingDemo } from './demo/seedCrowdfundingDemo';

async function bootstrap() {
  const root = createRoot(document.getElementById('root')!);
  // Android (Fase 10): botó «Enrere» del sistema. Al navegador no fa res.
  void installNativeShell().catch(() => undefined);
  try {
    if (import.meta.env.VITE_DEMO_MODE === 'true') await seedCrowdfundingDemo();
    const identity = await ensureDeviceIdentity();
    root.render(
      <StrictMode>
        <DeviceProvider identity={identity}><App /></DeviceProvider>
      </StrictMode>,
    );
    // Seguretat de dades per defecte: demana que el navegador no esborri la base de dades per falta d'espai.
    void requestPersistentStorage().catch(() => undefined);
  } catch (error) {
    root.render(<StartupError error={error} />);
  } finally {
    hideSplashScreen();
  }
}

void bootstrap();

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

async function bootstrap() {
  const root = createRoot(document.getElementById('root')!);
  try {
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
  }
}

void bootstrap();

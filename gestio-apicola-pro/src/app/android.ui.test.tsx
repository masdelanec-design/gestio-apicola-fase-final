// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Blob as NodeBlob } from 'node:buffer';
import { App } from './App';
import { DeviceProvider } from './DeviceContext';
import { db } from '../data/db';
import { createCatalogService } from '../services/catalogService';
import { apiaryInput } from '../test/helpers';

/**
 * L'app tal com es veu dins de l'APK d'Android (Fase 10): mateixa interfície, però amb els connectors
 * natius (simulats aquí) per a fitxers, GPS, càmera i navegació.
 */
vi.mock('../platform/runtime', () => ({ isNative: () => true, getPlatform: () => 'android' }));

const fs = vi.hoisted(() => ({
  rmdir: vi.fn(async () => undefined),
  writeFile: vi.fn(async (o: { path: string }) => ({ uri: `file:///data/cache/${o.path}` })),
}));
vi.mock('@capacitor/filesystem', () => ({ Directory: { Cache: 'CACHE' }, Filesystem: fs }));
const share = vi.hoisted(() => ({ share: vi.fn(async () => ({})) }));
vi.mock('@capacitor/share', () => ({ Share: share }));
type WatchCb = (p: unknown, e?: unknown) => void;
const geo = vi.hoisted(() => ({
  checkPermissions: vi.fn(async () => ({ location: 'granted', coarseLocation: 'granted' })),
  requestPermissions: vi.fn(),
  watchPosition: vi.fn(async (_o: unknown, _cb: WatchCb) => 'w1'),
  clearWatch: vi.fn(async () => undefined),
  getCurrentPosition: vi.fn(),
}));
vi.mock('@capacitor/geolocation', () => ({ Geolocation: geo }));
const camera = vi.hoisted(() => ({
  takePhoto: vi.fn(async () => ({ webPath: 'https://localhost/_capacitor_file_/foto.jpg', saved: false, type: 0 })),
  chooseFromGallery: vi.fn(),
}));
vi.mock('@capacitor/camera', () => ({ Camera: camera, MediaTypeSelection: { Photo: 0 } }));
vi.mock('@capacitor/app', () => ({ App: { addListener: vi.fn(async () => ({ remove: vi.fn() })), minimizeApp: vi.fn() } }));
vi.mock('@capacitor/splash-screen', () => ({ SplashScreen: { hide: vi.fn(async () => undefined) } }));

// Com a photos.ui.test.tsx: el jsdom no té llenç (la compressió es prova a part) i el fake-indexeddb
// només clona bé els Blob de Node.
(globalThis as Record<string, unknown>).Blob = NodeBlob;
vi.mock('../platform/camera', () => ({
  compressImage: vi.fn(async () => ({ blob: new Blob([new Uint8Array([1, 2, 3])], { type: 'image/jpeg' }), width: 1600, height: 1200 })),
}));
beforeAll(() => {
  Object.defineProperty(URL, 'createObjectURL', { value: vi.fn(() => 'blob:mock'), configurable: true });
  Object.defineProperty(URL, 'revokeObjectURL', { value: vi.fn(), configurable: true });
});

const identity = { deviceId: '11111111-2222-4333-8444-555555555555', installedAt: '2026-11-23T08:00:00.000Z' };
const catalog = () => createCatalogService(db, { deviceId: identity.deviceId, actorId: null });
function renderAt(hash: string) {
  window.location.hash = hash;
  return render(<DeviceProvider identity={identity}><App /></DeviceProvider>);
}
const decoded = (call: number) => {
  const { path, data } = fs.writeFile.mock.calls[call][0] as unknown as { path: string; data: string };
  return { path, text: new TextDecoder().decode(Uint8Array.from(atob(data), (c) => c.charCodeAt(0))) };
};

describe('aplicació Android (Fase 10)', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    await Promise.all([db.apiaries.clear(), db.hives.clear(), db.changeLog.clear(), db.photos.clear(), db.operationLog.clear()]);
  });
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

  it('fotografies amb la càmera del mòbil: es comprimeixen i es desen a la galeria de l\'apiari', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]), { status: 200 })));
    const apiary = await catalog().createApiary(apiaryInput({ name: 'Nord', latitude: 41.3851, longitude: 2.1734 }));
    const { container } = renderAt(`#/apiaris/${apiary.id}`);
    await screen.findByRole('heading', { name: 'Nord' });
    expect(await screen.findByText(/Afegiu-ne amb el botó «Fer una fotografia»/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Triar de la galeria' })).toBeTruthy();
    expect(container.querySelector('input[type="file"][accept="image/*"]')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Fer una fotografia' }));
    expect(await screen.findByRole('button', { name: /Obrir la fotografia del/ })).toBeTruthy();
    expect(camera.takePhoto).toHaveBeenCalledTimes(1);
    expect((await db.photos.toArray())[0]).toMatchObject({ kind: 'apiary', targetId: apiary.id, width: 1600, height: 1200 });

    // «Navegar-hi» obre l'app de mapes del mòbil amb un geo: i el nom de l'apiari.
    expect(screen.getByRole('link', { name: 'Navegar-hi' }).getAttribute('href')).toBe('geo:41.3851,2.1734?q=41.3851,2.1734(Nord)');
  });

  it('cancel·lar la càmera no mostra cap error ni desa res', async () => {
    camera.takePhoto.mockRejectedValueOnce(Object.assign(new Error('canceled'), { code: 'OS-PLUG-CAMR-0006' }));
    const apiary = await catalog().createApiary(apiaryInput({ name: 'Sud' }));
    renderAt(`#/apiaris/${apiary.id}`);
    fireEvent.click(await screen.findByRole('button', { name: 'Fer una fotografia' }));
    expect(await screen.findByRole('button', { name: 'Fer una fotografia' })).toBeTruthy();
    await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(await db.photos.count()).toBe(0);
  });

  it('còpia de seguretat: es crea i s\'obre el menú «Compartir» per desar-la fora del mòbil', async () => {
    await catalog().createApiary(apiaryInput({ name: 'Mas Nou' }));
    renderAt('#/configuracio');
    await screen.findByRole('heading', { name: 'Dades i còpies de seguretat' });
    expect(screen.queryByText(/no està disponible/)).toBeNull();
    const button = screen.getByRole('button', { name: 'Crear còpia de seguretat' }) as HTMLButtonElement;
    expect(button.disabled).toBe(false);
    fireEvent.click(button);
    expect(await screen.findByText(/Còpia creada: .*\.zip/)).toBeTruthy();
    expect(fs.writeFile).toHaveBeenCalledTimes(1);
    const { path } = decoded(0);
    expect(path).toMatch(/^exportacions\/.+\.zip$/);
    expect(share.share).toHaveBeenCalledWith(expect.objectContaining({ files: [`file:///data/cache/${path}`] }));
    // És un ZIP de veritat (capçalera PK).
    const raw = atob((fs.writeFile.mock.calls[0][0] as unknown as { data: string }).data);
    expect(raw.slice(0, 2)).toBe('PK');
  });

  it('si es tanca el menú de compartir, l\'app ho avisa (la còpia no s\'ha desat enlloc)', async () => {
    share.share.mockRejectedValueOnce(new Error('Share canceled'));
    renderAt('#/configuracio');
    fireEvent.click(await screen.findByRole('button', { name: 'Crear còpia de seguretat' }));
    expect((await screen.findByText(/No s'ha desat ni enviat/)).textContent).toMatch(/menú de compartir/);
  });

  it('informes: CSV i informe per imprimir es comparteixen com a fitxers', async () => {
    await catalog().createApiary(apiaryInput({ name: 'Mas Nou' }));
    renderAt('#/informes');
    const csv = await screen.findByRole('button', { name: 'Exportar CSV' });
    await screen.findByRole('heading', { name: /Detall de registres/ });
    expect(screen.queryByRole('button', { name: 'Imprimir / PDF' })).toBeNull();
    expect(screen.getByText(/menú «Compartir» del mòbil/)).toBeTruthy();

    fireEvent.click(csv);
    await vi.waitFor(() => expect(share.share).toHaveBeenCalledTimes(1));
    expect(decoded(0).path).toBe('exportacions/informe-apicola.csv');
    expect(decoded(0).text.startsWith('"Data";"Activitat";"Apiari";"Detall"')).toBe(true); // TextDecoder treu el BOM…
    expect(atob((fs.writeFile.mock.calls[0][0] as unknown as { data: string }).data).slice(0, 3)).toBe('\xef\xbb\xbf'); // …que hi és, per a Excel.

    fireEvent.click(screen.getByRole('button', { name: 'Compartir l\'informe (imprimir / PDF)' }));
    await vi.waitFor(() => expect(share.share).toHaveBeenCalledTimes(2));
    expect(decoded(1).path).toBe('exportacions/informe-apicola.html');
    expect(decoded(1).text).toMatch(/<h1>Informe de l'explotació apícola<\/h1>/);
  });

  it('GPS: el botó surt encara que el WebView no tingui navigator.geolocation, i la captura fa servir el GPS natiu', async () => {
    Reflect.deleteProperty(navigator, 'geolocation');
    renderAt('#/apiaris/nou');
    fireEvent.click(await screen.findByRole('button', { name: 'Capturar la ubicació amb el GPS' }));
    await vi.waitFor(() => expect(geo.watchPosition).toHaveBeenCalledTimes(1));
    const cb = geo.watchPosition.mock.calls[0][1];
    act(() => {
      for (const [lat, lon] of [[41.38510, 2.17340], [41.38512, 2.17338], [41.38508, 2.17342], [41.38511, 2.17341], [41.38509, 2.17339]]) {
        cb({ timestamp: Date.now(), coords: { latitude: lat, longitude: lon, accuracy: 4 } });
      }
    });
    expect(await screen.findByText(/Ubicació capturada amb la mitjana de 5 lectures/)).toBeTruthy();
    expect(geo.clearWatch).toHaveBeenCalledWith({ id: 'w1' });
    expect(Number((screen.getByLabelText('Latitud') as HTMLInputElement).value)).toBeCloseTo(41.3851, 4);
  });
});

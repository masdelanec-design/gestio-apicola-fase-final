// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Capa nativa d'Android (Fase 10) amb els connectors de Capacitor simulats: es comprova què se'ls demana
 * i com es tradueixen les seves respostes i errors. (El comportament real dins del mòbil el prova l'APK.)
 */
const native = vi.hoisted(() => ({ value: true }));
vi.mock('./runtime', () => ({ isNative: () => native.value, getPlatform: () => (native.value ? 'android' : 'web') }));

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
  requestPermissions: vi.fn(async () => ({ location: 'granted', coarseLocation: 'granted' })),
  watchPosition: vi.fn(async (_o: unknown, _cb: WatchCb) => 'watch-1'),
  clearWatch: vi.fn(async () => undefined),
  getCurrentPosition: vi.fn(async () => ({ timestamp: Date.UTC(2026, 11, 3), coords: { latitude: 41.5, longitude: 2.1, accuracy: 6 } })),
}));
vi.mock('@capacitor/geolocation', () => ({ Geolocation: geo }));

const camera = vi.hoisted(() => ({
  takePhoto: vi.fn(async () => ({ webPath: 'https://localhost/_capacitor_file_/foto.jpg', saved: false, type: 0 })),
  chooseFromGallery: vi.fn(async () => ({ results: [{ webPath: 'https://localhost/_capacitor_content_/galeria.jpg', saved: false, type: 0 }] })),
}));
vi.mock('@capacitor/camera', () => ({ Camera: camera, MediaTypeSelection: { Photo: 0 } }));

const app = vi.hoisted(() => {
  const state: { listener?: (e: { canGoBack: boolean }) => void } = {};
  return {
    state,
    addListener: vi.fn(async (_name: string, fn: (e: { canGoBack: boolean }) => void) => { state.listener = fn; return { remove: vi.fn(async () => undefined) }; }),
    minimizeApp: vi.fn(async () => undefined),
  };
});
vi.mock('@capacitor/app', () => ({ App: app }));
const splash = vi.hoisted(() => ({ hide: vi.fn(async () => undefined) }));
vi.mock('@capacitor/splash-screen', () => ({ SplashScreen: splash }));

import { bytesToBase64, canDownloadFiles, downloadBinaryFile, downloadTextFile, safeFilename } from './files';
import { canUseGeolocation, describeNativeGeoError, getCurrentPosition, watchPrecisePosition } from './geolocation';
import { pickNativePhoto } from './nativeCamera';
import { handleBackButton, hideSplashScreen, installNativeShell } from './nativeShell';
import { navigationHref } from './navigation';
import { geoUri } from '../domain/geo';

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  native.value = true;
  vi.clearAllMocks();
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('fitxers a Android: memòria cau + menú «Compartir»', () => {
  it('escriu el fitxer en base64 a la memòria cau i l\'obre al menú de compartir', async () => {
    expect(canDownloadFiles()).toBe(true);
    await downloadBinaryFile('copia-2026-12-03.zip', new Uint8Array([80, 75, 3, 4, 255]));
    expect(fs.rmdir).toHaveBeenCalledWith({ path: 'exportacions', directory: 'CACHE', recursive: true });
    expect(fs.writeFile).toHaveBeenCalledWith({ path: 'exportacions/copia-2026-12-03.zip', data: 'UEsDBP8=', directory: 'CACHE', recursive: true });
    expect(share.share).toHaveBeenCalledWith({ title: 'copia-2026-12-03.zip', files: ['file:///data/cache/exportacions/copia-2026-12-03.zip'], dialogTitle: 'Desar o enviar el fitxer' });
  });

  it('el text (CSV amb BOM) es desa en UTF-8', async () => {
    await downloadTextFile('informe.csv', '\ufeffApiari;Mel\r\nMas Nou;12', 'text/csv');
    const data = (fs.writeFile.mock.calls[0][0] as unknown as { data: string }).data;
    expect(new TextDecoder('utf-8', { ignoreBOM: true }).decode(Uint8Array.from(atob(data), (c) => c.charCodeAt(0)))).toBe('\ufeffApiari;Mel\r\nMas Nou;12');
    expect(Array.from(Uint8Array.from(atob(data), (c) => c.charCodeAt(0)).slice(0, 3))).toEqual([0xef, 0xbb, 0xbf]);
  });

  it('si l\'usuari tanca el menú, ho diu clar; si no hi ha espai, també', async () => {
    share.share.mockRejectedValueOnce(new Error('Share canceled'));
    await expect(downloadBinaryFile('copia.zip', new Uint8Array([1]))).rejects.toThrow(/No s'ha desat ni enviat «copia.zip»/);
    fs.writeFile.mockRejectedValueOnce(new Error('ENOSPC'));
    await expect(downloadBinaryFile('copia.zip', new Uint8Array([1]))).rejects.toThrow(/prou espai/);
  });

  it('base64 per trossos idèntic a Node amb fitxers grans (còpies amb fotos) i noms segurs', () => {
    const big = new Uint8Array(300_000).map((_, i) => (i * 7919) % 256);
    expect(bytesToBase64(big)).toBe(Buffer.from(big).toString('base64'));
    expect(bytesToBase64(new Uint8Array())).toBe('');
    expect(safeFilename('informe 2026/12:03?.csv')).toBe('informe 2026_12_03_.csv');
    expect(safeFilename('  ')).toBe('fitxer');
  });

  it('al navegador continua sent una descàrrega normal (sense connectors natius)', async () => {
    native.value = false;
    Object.defineProperty(URL, 'createObjectURL', { value: vi.fn(() => 'blob:x'), configurable: true });
    Object.defineProperty(URL, 'revokeObjectURL', { value: vi.fn(), configurable: true });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    await downloadTextFile('a.csv', 'x');
    expect(click).toHaveBeenCalledTimes(1);
    expect(fs.writeFile).not.toHaveBeenCalled();
    expect(share.share).not.toHaveBeenCalled();
    click.mockRestore();
  });
});

describe('GPS natiu d\'Android', () => {
  it('demana el permís, llegeix cada segon amb alta precisió i passa les lectures', async () => {
    geo.checkPermissions.mockResolvedValueOnce({ location: 'prompt', coarseLocation: 'prompt' });
    const samples: unknown[] = [];
    const errors: string[] = [];
    const stop = watchPrecisePosition((s) => samples.push(s), (e) => errors.push(e));
    await flush();
    expect(canUseGeolocation()).toBe(true);
    expect(geo.requestPermissions).toHaveBeenCalledWith({ permissions: ['location', 'coarseLocation'] });
    expect(geo.watchPosition).toHaveBeenCalledWith(
      { enableHighAccuracy: true, maximumAge: 0, timeout: 30_000, interval: 1_000, minimumUpdateInterval: 1_000 }, expect.any(Function),
    );
    const cb = geo.watchPosition.mock.calls[0][1];
    cb({ timestamp: Date.UTC(2026, 11, 3, 10), coords: { latitude: 41.3851, longitude: 2.1734, accuracy: 4 } });
    cb(null, { code: 'OS-PLUG-GLOC-0010', message: 'timeout' }); // el senyal va i ve: no atura la captura
    expect(samples).toEqual([{ latitude: 41.3851, longitude: 2.1734, accuracy: 4, at: '2026-12-03T10:00:00.000Z' }]);
    expect(errors).toEqual([]);
    cb(null, { code: 'OS-PLUG-GLOC-0007', message: 'Location services are not enabled.' });
    expect(errors).toEqual(['La ubicació del mòbil està desactivada. Activeu-la (Configuració > Ubicació) i torneu-ho a provar.']);
    stop();
    expect(geo.clearWatch).toHaveBeenCalledWith({ id: 'watch-1' });
    cb({ timestamp: 0, coords: { latitude: 1, longitude: 1, accuracy: 1 } });
    expect(samples).toHaveLength(1);
  });

  it('cancel·lar abans que respongui el permís no deixa cap GPS encès', async () => {
    let grant!: (v: { location: string; coarseLocation: string }) => void;
    geo.checkPermissions.mockReturnValueOnce(new Promise((resolve) => { grant = resolve; }));
    const stop = watchPrecisePosition(() => undefined, () => undefined);
    stop();
    grant({ location: 'granted', coarseLocation: 'granted' });
    await flush();
    expect(geo.watchPosition).not.toHaveBeenCalled();

    let resolveId!: (id: string) => void;
    geo.watchPosition.mockReturnValueOnce(new Promise((resolve) => { resolveId = resolve; }));
    const stop2 = watchPrecisePosition(() => undefined, () => undefined);
    await flush();
    stop2();
    resolveId('watch-2');
    await flush();
    expect(geo.clearWatch).toHaveBeenCalledWith({ id: 'watch-2' });
  });

  it('només ubicació aproximada: continua (la captura avisarà de la precisió baixa); denegat: error entenedor', async () => {
    geo.checkPermissions.mockResolvedValueOnce({ location: 'denied', coarseLocation: 'granted' });
    const stop = watchPrecisePosition(() => undefined, () => undefined);
    await flush();
    expect(geo.requestPermissions).not.toHaveBeenCalled();
    expect(geo.watchPosition).toHaveBeenCalledTimes(1);
    stop();

    geo.checkPermissions.mockResolvedValueOnce({ location: 'denied', coarseLocation: 'denied' });
    geo.requestPermissions.mockResolvedValueOnce({ location: 'denied', coarseLocation: 'denied' });
    const errors: string[] = [];
    watchPrecisePosition(() => undefined, (e) => errors.push(e));
    await flush();
    expect(errors[0]).toMatch(/^No s'ha permès l'accés a la ubicació/);

    geo.checkPermissions.mockRejectedValueOnce(new Error('Location services are not enabled'));
    watchPrecisePosition(() => undefined, (e) => errors.push(e));
    await flush();
    expect(errors[1]).toMatch(/ubicació del mòbil està desactivada/);
  });

  it('missatges per codi del connector i posició única', async () => {
    expect(describeNativeGeoError({ code: 'OS-PLUG-GLOC-0003' })).toMatch(/No s'ha permès/);
    expect(describeNativeGeoError({ code: 'OS-PLUG-GLOC-0009', message: 'Request to enable location was denied.' })).toMatch(/desactivada/);
    expect(describeNativeGeoError({ code: 'OS-PLUG-GLOC-0017' })).toMatch(/desactivada/);
    expect(describeNativeGeoError({ code: 'OS-PLUG-GLOC-0010' })).toMatch(/temps esgotat/);
    expect(describeNativeGeoError(new Error('boom'))).toBe('No s\'ha pogut obtenir la ubicació.');
    await expect(getCurrentPosition()).resolves.toEqual({ latitude: 41.5, longitude: 2.1, accuracy: 6, at: '2026-12-03T00:00:00.000Z' });
    expect(geo.getCurrentPosition).toHaveBeenCalledWith({ enableHighAccuracy: true, timeout: 20_000, maximumAge: 0 });
  });
});

describe('càmera nativa', () => {
  it('foto de la càmera o de la galeria → Blob d\'imatge; cancel·lar no és error', async () => {
    const fetchMock = vi.fn(async () => new Response(new Uint8Array([0xff, 0xd8, 0xff]), { status: 200 }));
    // jsdom no té Response: la del Node es fa servir tal qual (fetch del WebView = fetch estàndard).
    vi.stubGlobal('fetch', fetchMock);
    const photo = await pickNativePhoto('camera');
    expect(camera.takePhoto).toHaveBeenCalledWith({ quality: 90, correctOrientation: true });
    expect(fetchMock).toHaveBeenCalledWith('https://localhost/_capacitor_file_/foto.jpg');
    expect(photo?.type).toBe('image/jpeg');
    expect(photo?.size).toBe(3);

    fetchMock.mockResolvedValueOnce(new Response(new Uint8Array([137, 80, 78, 71]), { status: 200, headers: { 'content-type': 'image/png' } }));
    expect((await pickNativePhoto('gallery'))?.type).toBe('image/png');
    expect(camera.chooseFromGallery).toHaveBeenCalledWith({ mediaType: 0, allowMultipleSelection: false, quality: 90, correctOrientation: true });
    expect(fetchMock).toHaveBeenLastCalledWith('https://localhost/_capacitor_content_/galeria.jpg');

    camera.takePhoto.mockRejectedValueOnce(Object.assign(new Error('Couldn\'t take photo because the process was canceled.'), { code: 'OS-PLUG-CAMR-0006' }));
    await expect(pickNativePhoto('camera')).resolves.toBeNull();
    camera.chooseFromGallery.mockResolvedValueOnce({ results: [] });
    await expect(pickNativePhoto('gallery')).resolves.toBeNull();
    camera.takePhoto.mockRejectedValueOnce(new Error('User denied access to camera'));
    await expect(pickNativePhoto('camera')).rejects.toThrow(/No s'ha permès l'accés a la càmera/);
  });
});

describe('integració amb Android: «Enrere», pantalla d\'inici i navegació', () => {
  it('«Enrere» torna a la pantalla anterior; a la primera, minimitza (mai no tanca)', async () => {
    const back = vi.fn(); const minimize = vi.fn();
    handleBackButton(true, { back, minimize });
    handleBackButton(false, { back, minimize });
    expect(back).toHaveBeenCalledTimes(1);
    expect(minimize).toHaveBeenCalledTimes(1);

    const historyBack = vi.spyOn(window.history, 'back').mockImplementation(() => undefined);
    const uninstall = await installNativeShell();
    expect(app.addListener).toHaveBeenCalledWith('backButton', expect.any(Function));
    app.state.listener!({ canGoBack: true });
    expect(historyBack).toHaveBeenCalledTimes(1);
    app.state.listener!({ canGoBack: false });
    expect(app.minimizeApp).toHaveBeenCalledTimes(1);
    uninstall();
    historyBack.mockRestore();
  });

  it('la pantalla d\'inici es tanca a Android; al navegador no es toca cap connector', async () => {
    hideSplashScreen();
    expect(splash.hide).toHaveBeenCalledTimes(1);
    native.value = false;
    hideSplashScreen();
    await installNativeShell();
    expect(splash.hide).toHaveBeenCalledTimes(1);
    expect(app.addListener).not.toHaveBeenCalled();
  });

  it('«Navegar-hi»: geo: amb el nom a Android (tria l\'app de mapes), Google Maps al navegador', () => {
    const point = { latitude: 41.3851, longitude: 2.1734 };
    expect(geoUri(point, 'Mas Nou (vall)')).toBe('geo:41.3851,2.1734?q=41.3851,2.1734(Mas%20Nou%20(vall))');
    expect(geoUri(point)).toBe('geo:41.3851,2.1734?q=41.3851,2.1734');
    expect(navigationHref(point, 'Mas Nou')).toBe('geo:41.3851,2.1734?q=41.3851,2.1734(Mas%20Nou)');
    native.value = false;
    expect(navigationHref(point, 'Mas Nou')).toBe('https://www.google.com/maps?q=41.3851,2.1734');
  });
});

// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { App } from '../../app/App';
import { DeviceProvider } from '../../app/DeviceContext';
import { db } from '../../data/db';

const identity = { deviceId: '11111111-2222-4333-8444-555555555555', installedAt: '2026-11-23T08:00:00.000Z' };

/** GPS simulat: les proves decideixen quan arriba cada lectura i amb quina precisió. */
function mockGeolocation() {
  let onSuccess: ((p: GeolocationPosition) => void) | null = null;
  const geo = {
    watchPosition: vi.fn((ok: (p: GeolocationPosition) => void) => { onSuccess = ok; return 7; }),
    clearWatch: vi.fn(),
    getCurrentPosition: vi.fn(),
  };
  Object.defineProperty(navigator, 'geolocation', { value: geo, configurable: true });
  const emit = (latitude: number, longitude: number, accuracy: number) => act(() => {
    onSuccess?.({ coords: { latitude, longitude, accuracy }, timestamp: Date.now() } as unknown as GeolocationPosition);
  });
  return { geo, emit };
}

function renderAt(hash: string) {
  window.location.hash = hash;
  return render(<DeviceProvider identity={identity}><App /></DeviceProvider>);
}

const value = (label: string) => (screen.getByLabelText(label) as HTMLInputElement).value;

describe('ubicació de l\'apiari: captura precisa i coordenades d\'altres aplicacions', () => {
  beforeEach(async () => { await Promise.all([db.apiaries.clear(), db.changeLog.clear()]); });
  afterEach(() => { cleanup(); Reflect.deleteProperty(navigator, 'geolocation'); });

  it('recull lectures noves d\'alta precisió, descarta la de xarxa i acaba sola a ±5 m amb la mitjana', async () => {
    const { geo, emit } = mockGeolocation();
    renderAt('#/apiaris/nou');
    fireEvent.click(await screen.findByRole('button', { name: 'Capturar la ubicació amb el GPS' }));
    expect(geo.watchPosition).toHaveBeenCalledWith(expect.any(Function), expect.any(Function), expect.objectContaining({ enableHighAccuracy: true, maximumAge: 0 }));
    expect(screen.getByText(/Cercant satèl·lits/)).toBeTruthy();

    // Primera lectura, per xarxa: es mostra la precisió en directe, però no s'omple res.
    emit(41.40, 2.20, 1500);
    expect(screen.getByText('±1500 m · precisió baixa')).toBeTruthy();
    expect(value('Latitud')).toBe('');

    // Arriben les lectures dels satèl·lits: en tenir-ne 5 a ±4 m, la captura acaba sola.
    for (const [lat, lon] of [[41.38510, 2.17340], [41.38512, 2.17338], [41.38508, 2.17342], [41.38511, 2.17341], [41.38509, 2.17339]]) emit(lat, lon, 4);
    expect(geo.clearWatch).toHaveBeenCalledWith(7);
    expect(screen.getByText(/Ubicació capturada amb la mitjana de 5 lectures \(de 6 rebudes\), precisió ±4 m \(excel·lent\)/)).toBeTruthy();
    expect(Number(value('Latitud'))).toBeCloseTo(41.3851, 4);
    expect(Number(value('Longitud'))).toBeCloseTo(2.1734, 4);
    expect(screen.getByRole('button', { name: 'Capturar la ubicació amb el GPS' })).toBeTruthy();

    // Es desa amb les coordenades capturades.
    fireEvent.change(screen.getByLabelText('Nom'), { target: { value: 'Mas Nou' } });
    fireEvent.click(screen.getByRole('button', { name: 'Desar' }));
    await screen.findByRole('heading', { name: 'Mas Nou' });
    const saved = (await db.apiaries.toArray())[0];
    expect(saved.latitude).toBeCloseTo(41.3851, 4);
    expect(saved.longitude).toBeCloseTo(2.1734, 4);
  });

  it('es pot acabar abans; amb precisió baixa avisa que probablement és ubicació per xarxa', async () => {
    const { geo, emit } = mockGeolocation();
    renderAt('#/apiaris/nou');
    fireEvent.click(await screen.findByRole('button', { name: 'Capturar la ubicació amb el GPS' }));
    expect((screen.getByRole('button', { name: 'Fer servir aquesta ubicació' }) as HTMLButtonElement).disabled).toBe(true);
    emit(41.5, 2.3, 800);
    fireEvent.click(screen.getByRole('button', { name: 'Fer servir aquesta ubicació' }));
    expect(geo.clearWatch).toHaveBeenCalled();
    expect(value('Latitud')).toBe('41.5');
    expect(screen.getByText(/precisió ±800 m \(baixa\)/)).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toMatch(/Precisió baixa/);

    // Cancel·lar no toca els camps.
    fireEvent.click(screen.getByRole('button', { name: 'Capturar la ubicació amb el GPS' }));
    emit(42, 3, 5);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel·lar' }));
    expect(value('Latitud')).toBe('41.5');
  });

  it('importa les coordenades d\'un enllaç d\'una altra aplicació i avisa si no les reconeix', async () => {
    renderAt('#/apiaris/nou');
    fireEvent.click(await screen.findByText('Enganxar coordenades d\'una altra aplicació de GPS'));
    const input = screen.getByLabelText('Coordenades o enllaç');
    fireEvent.change(input, { target: { value: 'Mas Nou' } });
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar' }));
    expect(screen.getByRole('alert').textContent).toMatch(/No s'han reconegut/);
    expect(value('Latitud')).toBe('');

    fireEvent.change(input, { target: { value: 'https://www.google.com/maps/place/Mas/@41.38,2.17,15z/data=!3d41.3851!4d2.1734' } });
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar' }));
    expect(value('Latitud')).toBe('41.3851');
    expect(value('Longitud')).toBe('2.1734');
    expect(screen.getByText(/Coordenades importades: 41.3851, 2.1734/)).toBeTruthy();

    fireEvent.change(input, { target: { value: 'geo:42.1,3.05' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(value('Latitud')).toBe('42.1');
  });

  it('als 90 s acaba sola amb la millor posició obtinguda, encara que no arribi a ±5 m', async () => {
    const { geo, emit } = mockGeolocation();
    renderAt('#/apiaris/nou');
    const button = await screen.findByRole('button', { name: 'Capturar la ubicació amb el GPS' });
    vi.useFakeTimers();
    try {
      fireEvent.click(button);
      emit(41.2, 1.9, 40);
      emit(41.2001, 1.9001, 12);
      act(() => { vi.advanceTimersByTime(45_000); });
      expect(screen.getByText(/0:45/)).toBeTruthy();
      expect(value('Latitud')).toBe('');
      act(() => { vi.advanceTimersByTime(46_000); });
      expect(geo.clearWatch).toHaveBeenCalled();
      expect(value('Latitud')).toBe('41.2001');
      expect(screen.getByText(/amb 1 lectura \(de 2 rebudes\), precisió ±12 m \(bona\)/)).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  it('sense GPS al dispositiu no surt el botó de captura, però sí el d\'enganxar coordenades', async () => {
    renderAt('#/apiaris/nou');
    await screen.findByLabelText('Nom');
    expect(screen.queryByRole('button', { name: 'Capturar la ubicació amb el GPS' })).toBeNull();
    expect(screen.getByText('Enganxar coordenades d\'una altra aplicació de GPS')).toBeTruthy();
  });
});

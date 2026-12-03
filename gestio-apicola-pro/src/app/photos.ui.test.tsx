// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { Blob as NodeBlob } from 'node:buffer';
import { App } from './App';
import { DeviceProvider } from './DeviceContext';
import { db } from '../data/db';
import { createCatalogService } from '../services/catalogService';
import { createPhotoService } from '../services/photoService';
import { apiaryInput } from '../test/helpers';

// El fake-indexeddb no sap clonar els Blob del jsdom (els torna com a objecte pla i la
// validació del domini els rebutjaria); el de Node sí que viatja sencer per structuredClone.
// Es fa servir com a global d'aquest fitxer perquè el cicle desar-llegir sigui el del navegador.
(globalThis as Record<string, unknown>).Blob = NodeBlob;

// La compressió fa servir un llenç que el jsdom no ofereix: es substitueix només al test
// (el component real es prova al navegador; aquí interessa el flux de la interfície).
vi.mock('../platform/camera', () => ({
  compressImage: vi.fn(async () => ({ blob: new Blob([new Uint8Array([1, 2, 3])], { type: 'image/jpeg' }), width: 640, height: 480 })),
}));

// El jsdom tampoc no té objectes URL de Blob: es posa un stub mínim per poder muntar les miniatures.
beforeAll(() => {
  let next = 0;
  Object.defineProperty(URL, 'createObjectURL', { value: vi.fn(() => `blob:mock-${++next}`), configurable: true });
  Object.defineProperty(URL, 'revokeObjectURL', { value: vi.fn(), configurable: true });
});

const identity = { deviceId: '11111111-2222-4333-8444-555555555555', installedAt: '2026-11-23T08:00:00.000Z' };
const catalog = () => createCatalogService(db, { deviceId: identity.deviceId, actorId: null });
const photos = () => createPhotoService(db, { deviceId: identity.deviceId, actorId: null });

function renderAt(hash: string) {
  window.location.hash = hash;
  return render(<DeviceProvider identity={identity}><App /></DeviceProvider>);
}

describe('fotografies a la interfície (Fase 8)', () => {
  beforeEach(async () => { await Promise.all([db.apiaries.clear(), db.hives.clear(), db.changeLog.clear(), db.photos.clear()]); });
  afterEach(cleanup);

  it('afegeix una fotografia des del fitxer triat (comprimida) i la mostra a la galeria', async () => {
    const apiary = await catalog().createApiary(apiaryInput({ name: 'Nord' }));
    const { container } = renderAt(`#/apiaris/${apiary.id}`);
    await screen.findByRole('heading', { name: 'Nord' });
    await screen.findByRole('button', { name: 'Afegir fotografia' });

    const file = new File([new Uint8Array([9, 9, 9])], 'fons.jpg', { type: 'image/jpeg' });
    fireEvent.change(container.querySelector('input[type="file"]')!, { target: { files: [file] } });

    expect(await screen.findByRole('button', { name: /Obrir la fotografia del/ })).toBeTruthy();
    expect(await db.photos.count()).toBe(1);
    const stored = (await db.photos.toArray())[0];
    expect(stored).toMatchObject({ kind: 'apiary', targetId: apiary.id, mimeType: 'image/jpeg', width: 640, height: 480 });
    expect(stored.blob).toBeInstanceOf(Blob);
  });

  it('obre la fotografia, edita observacions i l\'envia a la paperera', async () => {
    const apiary = await catalog().createApiary(apiaryInput({ name: 'Nord' }));
    await photos().addPhoto({ kind: 'apiary', targetId: apiary.id, capturedOn: '2026-11-01', notes: 'fons amb cria', blob: new Blob([new Uint8Array([1, 2, 3])], { type: 'image/jpeg' }), width: 640, height: 480 });
    const photoId = (await db.photos.toArray())[0].id;

    renderAt(`#/apiaris/${apiary.id}`);
    fireEvent.click(await screen.findByRole('button', { name: /Obrir la fotografia del/ }));
    const viewer = await screen.findByRole('dialog', { name: 'Fotografia ampliada' });
    expect(within(viewer).getByText(/640 × 480 px/)).toBeTruthy();
    expect(within(viewer).getByText(/La imatge no es pot canviar/)).toBeTruthy();

    fireEvent.change(within(viewer).getByLabelText('Observacions'), { target: { value: 'fons amb cria operculada' } });
    fireEvent.click(within(viewer).getByRole('button', { name: 'Desar els canvis' }));
    expect(await within(viewer).findByText('Fotografia actualitzada.')).toBeTruthy();
    expect((await db.photos.get(photoId))?.notes).toBe('fons amb cria operculada');

    fireEvent.click(within(viewer).getByRole('button', { name: 'Enviar a la paperera' }));
    const confirm = await screen.findByRole('group', { name: 'Enviar la fotografia a la paperera?' });
    fireEvent.click(within(confirm).getByRole('button', { name: 'Enviar a la paperera' }));
    // La galeria torna a quedar buida i la foto queda a la paperera (recuperable, no esborrada).
    expect(await screen.findByText(/Encara no hi ha fotografies/)).toBeTruthy();
    expect((await db.photos.get(photoId))?.deletedAt).toBeTruthy();
    expect(await db.photos.count()).toBe(1);
  });

  it('la galeria sense fotografies ho diu i manté el botó d\'afegir amb permís d\'escriptura', async () => {
    const apiary = await catalog().createApiary(apiaryInput({ name: 'Nord' }));
    renderAt(`#/apiaris/${apiary.id}`);
    await screen.findByRole('heading', { name: 'Nord' });
    expect(await screen.findByText(/Encara no hi ha fotografies/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Afegir fotografia' })).toBeTruthy();
  });

  it('el botó de llegir el codi QR no apareix si el navegador no pot escanejar (no es simula)', async () => {
    const apiary = await catalog().createApiary(apiaryInput({ name: 'Nord' }));
    renderAt(`#/apiaris/${apiary.id}`);
    await screen.findByRole('heading', { name: 'Nord' });
    expect(screen.queryByRole('button', { name: 'Llegir el codi QR' })).toBeNull();
  });
});

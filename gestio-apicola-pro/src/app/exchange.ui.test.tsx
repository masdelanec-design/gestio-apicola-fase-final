// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App } from './App';
import { DeviceProvider } from './DeviceContext';
import { db } from '../data/db';
import { buildExchange } from '../data/exchange';
import { createRepositories } from '../data/repositories';
import { setup, apiaryInput, seed } from '../test/helpers';
import { downloadBinaryFile } from '../platform/files';
import { createWorkersService } from '../services/workersService';

vi.mock('../platform/files', () => ({
  canDownloadFiles: () => true,
  downloadBinaryFile: vi.fn(),
  downloadTextFile: vi.fn(),
}));

const identity = { deviceId: '11111111-2222-4333-8444-555555555555', installedAt: '2026-11-30T08:00:00.000Z' };
const appRepos = () => createRepositories(db, { deviceId: identity.deviceId, actorId: null });

function renderAt(hash: string) {
  window.location.hash = hash;
  return render(<DeviceProvider identity={identity}><App /></DeviceProvider>);
}

/** Dades d'un «altre dispositiu» en una base de dades independent, empaquetades com a fitxer d'intercanvi. */
async function fileFromOtherDevice(kind: 'full' | 'incremental', options: { password?: string } = {}) {
  const other = setup();
  await seed(other.repos);
  const file = await buildExchange(other.database, { deviceId: '99999999-8888-4777-6666-555555555555', appVersion: 'test' }, kind, options);
  await other.database.delete();
  return file;
}

function chooseFile(file: File): void {
  const input = document.querySelector('input[type="file"]') as HTMLInputElement;
  expect(input).toBeTruthy();
  fireEvent.change(input, { target: { files: [file] } });
}

describe('intercanvi entre dispositius a la interfície (Fase 7)', () => {
  beforeEach(async () => {
    await Promise.all([
      db.apiaries.clear(), db.hives.clear(), db.changeLog.clear(), db.queens.clear(), db.treatments.clear(),
      db.feedings.clear(), db.harvests.clear(), db.reproductions.clear(), db.workers.clear(),
      db.inspections.clear(), db.incidents.clear(), db.meta.delete('activeWorkerId'), db.meta.delete('lastExchangeAt'),
    ]);
    vi.mocked(downloadBinaryFile).mockClear();
  });
  afterEach(cleanup);

  it('crea un fitxer complet i marca l\'últim intercanvi; després en pot crear un de canvis', async () => {
    await seed(appRepos());
    renderAt('#/intercanvi');
    await screen.findByRole('heading', { name: 'Còpies i intercanvi' });
    fireEvent.click(screen.getByRole('button', { name: "Crea el fitxer d'intercanvi" }));
    expect(await screen.findByText(/Fitxer creat: gestio-apicola-intercanvi-complet-/)).toBeTruthy();
    expect(vi.mocked(downloadBinaryFile)).toHaveBeenCalledTimes(1);
    const [filename] = vi.mocked(downloadBinaryFile).mock.calls[0] as unknown as [string];
    expect(filename).toMatch(/intercanvi-complet-\d{4}-\d{2}-\d{2}-\d{2}-\d{2}\.zip$/);
    expect(typeof (await db.meta.get('lastExchangeAt'))?.value).toBe('string');

    // Després del primer fitxer, l'incremental ja té frontera.
    fireEvent.click(screen.getByText('Només els canvis nous'));
    expect(await screen.findByText(/des de l'últim fitxer creat aquí/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: "Crea el fitxer d'intercanvi" }));
    expect(await screen.findByText(/intercanvi-canvis-/)).toBeTruthy();
    expect(vi.mocked(downloadBinaryFile)).toHaveBeenCalledTimes(2);
    const types = (await db.operationLog.toArray()).map((o) => o.type);
    expect(types.filter((t) => t === 'exchange_exported')).toHaveLength(2);
  });

  it('combina un fitxer d\'un altre dispositiu sense esborrar el que ja hi ha', async () => {
    await appRepos().apiaries.create(apiaryInput({ name: 'Apiari Sud' }));
    const file = await fileFromOtherDevice('full');

    renderAt('#/intercanvi');
    await screen.findByRole('heading', { name: 'Còpies i intercanvi' });
    chooseFile(new File([file.bytes as BlobPart], file.filename, { type: 'application/zip' }));

    await screen.findByRole('group', { name: 'Combinar aquest fitxer?' });
    expect(screen.getByText(/Fitxer complet creat el/)).toBeTruthy();
    expect(screen.getByText(/Porta 1 apiaris, 1 ruscos i 3 canvis d'historial\./)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Combina amb aquest dispositiu' }));

    expect(await screen.findByText('Dades combinades. Aquest dispositiu conserva tot el que ja tenia.')).toBeTruthy();
    await waitFor(() => expect(db.hives.count()).resolves.toBe(1));
    expect(await db.apiaries.toArray()).toHaveLength(2); // el Nord de l'altre dispositiu i el Sud propi
    expect(await db.changeLog.count()).toBe(4); // 3 de l'altre + 1 del propi
    expect(screen.getByText(/S'han aplicat 1 apiaris, 1 ruscos\./)).toBeTruthy();
    expect(screen.getByText(/S'han afegit 3 entrades d'historial\./)).toBeTruthy();
    expect((await db.apiaries.toArray()).map((x) => x.name).sort()).toEqual(['Apiari Nord', 'Apiari Sud']);
  });

  it('un fitxer xifrat demana la contrasenya i la rebutja si no és la bona', async () => {
    const file = await fileFromOtherDevice('full', { password: 'mel de romaní' });
    renderAt('#/intercanvi');
    await screen.findByRole('heading', { name: 'Còpies i intercanvi' });
    chooseFile(new File([file.bytes as BlobPart], file.filename, { type: 'application/zip' }));

    await screen.findByRole('group', { name: 'Obrir el fitxer amb la contrasenya' });
    fireEvent.change(screen.getByLabelText('Contrasenya del fitxer'), { target: { value: 'contrasenya dolenta' } });
    fireEvent.click(screen.getByRole('button', { name: 'Obrir amb la contrasenya' }));
    expect(await screen.findByText(/contrasenya no és correcta/i)).toBeTruthy();
    expect(await db.apiaries.count()).toBe(0); // res no s'ha tocat

    fireEvent.change(screen.getByLabelText('Contrasenya del fitxer'), { target: { value: 'mel de romaní' } });
    fireEvent.click(screen.getByRole('button', { name: 'Obrir amb la contrasenya' }));
    await screen.findByRole('group', { name: 'Combinar aquest fitxer?' });
    fireEvent.click(screen.getByRole('button', { name: 'Combina amb aquest dispositiu' }));
    expect(await screen.findByText('Dades combinades. Aquest dispositiu conserva tot el que ja tenia.')).toBeTruthy();
    expect(await db.apiaries.count()).toBe(1);
  });

  it('el rol de treballador de camp no pot crear ni combinar fitxers', async () => {
    const workers = createWorkersService(db, { deviceId: identity.deviceId, actorId: null });
    await workers.createWorker({ name: 'Marc Puig', phone: '', role: 'field', active: true, notes: '' });
    const marc = (await db.workers.toArray())[0];
    await workers.setActiveWorker(marc.id);

    renderAt('#/intercanvi');
    await screen.findAllByTitle('Usuari actiu: canvia-ho al mòdul Treballadors');
    expect(await screen.findByRole('heading', { name: 'Còpies i intercanvi' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: "Crea el fitxer d'intercanvi" })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Tria un fitxer…' })).toBeNull();
    expect(await screen.findByText(/Només el propietari o l'encarregat poden crear fitxers d'intercanvi/)).toBeTruthy();
  });
});

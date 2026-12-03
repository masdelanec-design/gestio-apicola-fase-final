// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { App } from './App';
import { DeviceProvider } from './DeviceContext';
import { db } from '../data/db';
import { createCatalogService } from '../services/catalogService';
import { createWorkersService } from '../services/workersService';
import { apiaryInput } from '../test/helpers';

const identity = { deviceId: '11111111-2222-4333-8444-555555555555', installedAt: '2026-11-23T08:00:00.000Z' };
const service = () => createCatalogService(db, { deviceId: identity.deviceId, actorId: null });
const workersService = () => createWorkersService(db, { deviceId: identity.deviceId, actorId: null });

function renderAt(hash: string) {
  window.location.hash = hash;
  return render(<DeviceProvider identity={identity}><App /></DeviceProvider>);
}

const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe('treballadors i permisos a la interfície (Fase 6)', () => {
  beforeEach(async () => {
    await Promise.all([
      db.apiaries.clear(), db.hives.clear(), db.changeLog.clear(), db.queens.clear(), db.treatments.clear(),
      db.feedings.clear(), db.harvests.clear(), db.reproductions.clear(), db.workers.clear(),
      db.inspections.clear(), db.incidents.clear(), db.meta.delete('activeWorkerId'),
    ]);
  });
  afterEach(cleanup);

  it('afegeix un treballador, el tria com a usuari actiu i la barra superior el mostra', async () => {
    renderAt('#/treballadors');
    await screen.findByRole('heading', { name: 'Treballadors' });
    type('Nom', 'Marc Puig');
    fireEvent.click(screen.getByRole('button', { name: 'Afegir treballador' }));
    expect(await screen.findByText('Treballador afegit correctament.')).toBeTruthy();
    expect(await screen.findByText('Marc Puig')).toBeTruthy();

    const marc = (await db.workers.toArray())[0];
    fireEvent.change(await screen.findByLabelText('Qui fa servir ara el dispositiu?'), { target: { value: marc.id } });
    expect(await screen.findByText(/Usuari actiu canviat/)).toBeTruthy();
    // La llista marca qui és l'usuari actiu i la barra superior el mostra.
    expect(await screen.findByText('Marc Puig (usuari actiu)')).toBeTruthy();
    expect((await screen.findAllByTitle('Usuari actiu: canvia-ho al mòdul Treballadors')).length).toBeGreaterThan(0);
  });

  it('els registres creats amb usuari actiu queden firmats i l\'historial del rusc ho diu', async () => {
    const apiary = await service().createApiary(apiaryInput({ name: 'Nord' }));
    const marc = await workersService().createWorker({ name: 'Marc Puig', phone: '', role: 'manager', active: true, notes: '' });
    await workersService().setActiveWorker(marc.id);

    renderAt('#/ruscos/nou');
    // S'espera que la sessió (l'usuari actiu) estigui carregada abans de desar: així el registre queda firmat.
    await screen.findAllByTitle('Usuari actiu: canvia-ho al mòdul Treballadors');
    await screen.findByRole('option', { name: 'Nord' });
    type('Codi', 'R-1');
    fireEvent.change(screen.getByLabelText('Apiari'), { target: { value: apiary.id } });
    fireEvent.click(screen.getByRole('button', { name: 'Desar' }));
    expect(await screen.findByRole('heading', { name: 'Rusc R-1' })).toBeTruthy();

    const hive = (await db.hives.toArray())[0];
    expect(hive.createdBy).toBe(marc.id);
    // Traçabilitat a l'historial del rusc: qui ha fet cada canvi.
    expect(await screen.findByText(/per Marc Puig/)).toBeTruthy();
  });

  it('el rol de treballador de camp no veu el botó de crear apiaris', async () => {
    const marc = await workersService().createWorker({ name: 'Marc Puig', phone: '', role: 'field', active: true, notes: '' });
    await workersService().setActiveWorker(marc.id);

    renderAt('#/apiaris');
    await screen.findAllByTitle('Usuari actiu: canvia-ho al mòdul Treballadors');
    expect(await screen.findByRole('heading', { name: 'Apiaris' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Nou apiari' })).toBeNull();
  });

  it('el rol de treballador de camp no pot gestionar els perfils de treballador', async () => {
    const marc = await workersService().createWorker({ name: 'Marc Puig', phone: '', role: 'field', active: true, notes: '' });
    await workersService().setActiveWorker(marc.id);

    renderAt('#/treballadors');
    await screen.findAllByTitle('Usuari actiu: canvia-ho al mòdul Treballadors');
    expect(await screen.findByRole('heading', { name: 'Treballadors' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Afegir treballador' })).toBeNull();
    expect(await screen.findByText('Només el propietari pot crear o editar perfils; tu només els consultes.')).toBeTruthy();
  });

  it('el rol de treballador de camp no veu les accions de còpies de seguretat a la configuració', async () => {
    const marc = await workersService().createWorker({ name: 'Marc Puig', phone: '', role: 'field', active: true, notes: '' });
    await workersService().setActiveWorker(marc.id);

    renderAt('#/configuracio');
    expect(await screen.findByRole('heading', { name: 'Usuari actiu' })).toBeTruthy();
    expect(await screen.findByText('Marc Puig (Treballador de camp)')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Comprovar integritat' })).toBeNull();
    expect(await screen.findByText(/Només el propietari o l'encarregat poden crear còpies/)).toBeTruthy();
  });

  it('un treballador eliminat es pot restaurar des de la paperera', async () => {
    const workers = workersService();
    const marc = await workers.createWorker({ name: 'Marc Puig', phone: '', role: 'owner', active: true, notes: '' });
    await workers.removeWorker(marc.id);

    renderAt('#/paperera');
    fireEvent.click(await screen.findByRole('button', { name: 'Restaurar el treballador Marc Puig' }));
    expect(await screen.findByText('La paperera és buida.')).toBeTruthy();
    expect((await db.workers.toArray())[0].deletedAt).toBeNull();
  });
});

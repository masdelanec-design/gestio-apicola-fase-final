// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { App } from './App';
import { DeviceProvider } from './DeviceContext';
import { db } from '../data/db';
import { createCatalogService } from '../services/catalogService';
import { apiaryInput, hiveInput } from '../test/helpers';

const identity = { deviceId: '11111111-2222-4333-8444-555555555555', installedAt: '2026-11-23T08:00:00.000Z' };
const service = () => createCatalogService(db, { deviceId: identity.deviceId, actorId: null });

function renderAt(hash: string) {
  window.location.hash = hash;
  return render(<DeviceProvider identity={identity}><App /></DeviceProvider>);
}

const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe('tractaments, alimentació, reproducció i collites a la interfície (Fase 5.2)', () => {
  beforeEach(async () => {
    await Promise.all([db.apiaries.clear(), db.hives.clear(), db.changeLog.clear(), db.queens.clear(), db.treatments.clear(), db.feedings.clear(), db.harvests.clear(), db.reproductions.clear()]);
  });
  afterEach(cleanup);

  it('registra un tractament per a un rusc i l\'edita', async () => {
    const svc = service();
    const apiary = await svc.createApiary(apiaryInput({ name: 'Nord' }));
    const hive = await svc.createHive(hiveInput({ code: 'R-1', apiaryId: apiary.id }));
    renderAt(`#/tractaments?rusc=${hive.id}`);
    await screen.findByRole('heading', { name: 'Tractaments' });
    await screen.findAllByRole('option', { name: 'R-1 · Nord' });
    type('Producte', 'Àcid oxàlic');
    fireEvent.click(screen.getByRole('button', { name: 'Registrar tractament' }));
    expect(await screen.findByText('Tractament registrat correctament.')).toBeTruthy();
    expect(await db.treatments.count()).toBe(1);
    expect(await screen.findByText(/R-1 · Àcid oxàlic/)).toBeTruthy();

    fireEvent.click(await screen.findByRole('button', { name: 'Editar' }));
    await screen.findByRole('heading', { name: 'Editar el tractament' });
    type('Dosi', '5 ml per colònia');
    fireEvent.click(screen.getByRole('button', { name: 'Guardar canvis' }));
    expect(await screen.findByText('Tractament actualitzat correctament.')).toBeTruthy();
    expect((await db.treatments.toArray())[0]).toMatchObject({ dose: '5 ml per colònia', version: 2 });
  });

  it('aplica un tractament a tots els ruscos actius d\'un apiari en una sola operació', async () => {
    const svc = service();
    const apiary = await svc.createApiary(apiaryInput({ name: 'Nord' }));
    await svc.createHives([hiveInput({ code: 'A-1', apiaryId: apiary.id }), hiveInput({ code: 'A-2', apiaryId: apiary.id })]);
    renderAt('#/tractaments');
    fireEvent.click(await screen.findByLabelText("Tot l'apiari"));
    await screen.findByRole('option', { name: 'Nord' });
    fireEvent.change(screen.getByLabelText('Apiari tractat'), { target: { value: apiary.id } });
    type('Producte', 'VarroMed');
    fireEvent.click(screen.getByRole('button', { name: "Aplicar a tot l'apiari" }));
    expect(await screen.findByText(/2 ruscos de l'apiari/)).toBeTruthy();
    expect(await db.treatments.count()).toBe(2);
  });

  it('registra una alimentació, l\'envia a la paperera i la restaura', async () => {
    const svc = service();
    const apiary = await svc.createApiary(apiaryInput({ name: 'Nord' }));
    const hive = await svc.createHive(hiveInput({ code: 'R-1', apiaryId: apiary.id }));
    renderAt(`#/alimentacio?rusc=${hive.id}`);
    await screen.findAllByRole('option', { name: 'R-1 · Nord' });
    type('Quantitat', '2');
    fireEvent.click(screen.getByRole('button', { name: 'Registrar alimentació' }));
    expect(await screen.findByText('Alimentació registrada correctament.')).toBeTruthy();
    expect(await db.feedings.count()).toBe(1);

    fireEvent.click(await screen.findByRole('button', { name: 'Enviar a la paperera' }));
    const panel = await screen.findByRole('group', { name: "Enviar l'alimentació a la paperera?" });
    fireEvent.click(within(panel).getByRole('button', { name: 'Enviar a la paperera' }));
    expect(await screen.findByText(/enviada a la paperera/)).toBeTruthy();
    expect((await db.feedings.toArray())[0].deletedAt).not.toBeNull();

    renderAt('#/paperera');
    fireEvent.click(await screen.findByRole('button', { name: "Restaurar l'alimentació" }));
    expect(await screen.findByText('La paperera és buida.')).toBeTruthy();
    expect((await db.feedings.toArray())[0].deletedAt).toBeNull();
  });

  it('registra una collita per apiari i mostra el total acumulat', async () => {
    const apiary = await service().createApiary(apiaryInput({ name: 'Nord' }));
    renderAt(`#/collites?apiari=${apiary.id}`);
    await screen.findByRole('heading', { name: 'Collites' });
    await screen.findByRole('option', { name: 'Nord' });
    type('Quantitat', '25');
    fireEvent.click(screen.getByRole('button', { name: 'Registrar collita' }));
    expect(await screen.findByText('Collita registrada correctament.')).toBeTruthy();
    expect(await db.harvests.count()).toBe(1);
    // El total acumulat apareix al resum (i també al registre de la llista).
    expect(await screen.findAllByText('25 kg')).toHaveLength(2);
    expect(await screen.findByText('Total collit a Nord')).toBeTruthy();
  });

  it('registra una divisió creant el nucli de destinació, i el promociona a rusc', async () => {
    const svc = service();
    const apiary = await svc.createApiary(apiaryInput({ name: 'Nord' }));
    const hive = await svc.createHive(hiveInput({ code: 'R-1', apiaryId: apiary.id }));
    renderAt(`#/reproduccio?rusc=${hive.id}`);
    await screen.findByRole('heading', { name: 'Reproducció i nuclis' });
    await screen.findAllByRole('option', { name: 'R-1 · Nord' });
    type('Codi del nou registre', 'N-1');
    fireEvent.change(screen.getByLabelText('Quadres de cria traslladats'), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Registrar divisió' }));
    expect(await screen.findByText(/creat i divisió registrada/)).toBeTruthy();
    expect(await db.hives.count()).toBe(2);
    expect(await db.reproductions.count()).toBe(1);
    const nucli = (await db.hives.toArray()).find((h) => h.kind === 'nucleus');
    expect(nucli).toMatchObject({ code: 'N-1', origin: 'Divisió del rusc R-1' });

    fireEvent.click(await screen.findByRole('button', { name: 'Promocionar a rusc' }));
    expect(await screen.findByText(/ara és un rusc/)).toBeTruthy();
    expect((await db.hives.toArray()).filter((h) => h.kind === 'nucleus')).toHaveLength(0);
  });

  it('els tractaments i les divisions són accessibles des de la fitxa del rusc', async () => {
    const svc = service();
    const apiary = await svc.createApiary(apiaryInput({ name: 'Nord' }));
    const hive = await svc.createHive(hiveInput({ code: 'R-1', apiaryId: apiary.id }));
    renderAt(`#/ruscos/${hive.id}`);
    await screen.findByRole('heading', { name: 'Rusc R-1' });
    // El menú lateral també té enllaços amb el mateix nom: es comprova que l'enllaç de la fitxa apunti al rusc.
    for (const [label, path] of [['Tractaments', 'tractaments'], ['Alimentació', 'alimentacio'], ['Divisions', 'reproduccio']] as const) {
      const links = screen.getAllByRole('link', { name: label });
      expect(links.some((a) => a.getAttribute('href') === `#/${path}?rusc=${hive.id}`)).toBeTruthy();
    }
  });
});

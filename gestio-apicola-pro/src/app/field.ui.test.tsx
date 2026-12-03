// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { App } from './App';
import { DeviceProvider } from './DeviceContext';
import { db } from '../data/db';
import { createCatalogService } from '../services/catalogService';
import { createHusbandryService } from '../services/husbandryService';
import { apiaryInput, hiveInput, queenInput, treatmentInput, feedingInput } from '../test/helpers';

const identity = { deviceId: '11111111-2222-4333-8444-555555555555', installedAt: '2026-11-23T08:00:00.000Z' };
const catalog = () => createCatalogService(db, { deviceId: identity.deviceId, actorId: null });
const husbandry = () => createHusbandryService(db, { deviceId: identity.deviceId, actorId: null });

function renderAt(hash: string) {
  window.location.hash = hash;
  return render(<DeviceProvider identity={identity}><App /></DeviceProvider>);
}

const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
/** Coincidència pel text complet d'un element encara que estiga repartit entre elements fills (com l'historial). */
const byFullText = (text: string) => (_: string, element: Element | null) => element?.textContent === text;

describe('revisions i incidències editables, historial del rusc i cerca global ampliats', () => {
  beforeEach(async () => {
    await Promise.all([
      db.apiaries.clear(), db.hives.clear(), db.changeLog.clear(), db.queens.clear(),
      db.treatments.clear(), db.feedings.clear(), db.harvests.clear(), db.reproductions.clear(),
      db.inspections.clear(), db.incidents.clear(),
    ]);
  });
  afterEach(cleanup);

  it('registra una revisió i l\'edita des de l\'historial', async () => {
    const apiary = await catalog().createApiary(apiaryInput({ name: 'Nord' }));
    renderAt('#/revisions');
    await screen.findByRole('heading', { name: 'Registrar una revisió' });
    await screen.findByRole('option', { name: 'Nord' });
    fireEvent.change(screen.getByLabelText('Apiari'), { target: { value: apiary.id } });
    type('Treballs realitzats', 'Desbrossament');
    type('Observacions generals', 'Accés en bon estat');
    fireEvent.click(screen.getByRole('button', { name: 'Guardar revisió' }));
    expect(await screen.findByText('Revisió registrada correctament.')).toBeTruthy();
    expect(await db.inspections.count()).toBe(1);

    fireEvent.click(await screen.findByRole('button', { name: 'Editar' }));
    await screen.findByRole('heading', { name: 'Editar la revisió' });
    type('Treballs realitzats', 'Desbrossament i neteja');
    fireEvent.click(screen.getByRole('button', { name: 'Guardar canvis' }));
    expect(await screen.findByText('Revisió actualitzada correctament.')).toBeTruthy();
    expect((await db.inspections.toArray())[0]).toMatchObject({ workPerformed: 'Desbrossament i neteja', version: 2 });
  });

  it('registra una incidència amb data anterior i l\'edita completament', async () => {
    const apiary = await catalog().createApiary(apiaryInput({ name: 'Nord' }));
    renderAt('#/incidencies');
    await screen.findByRole('heading', { name: 'Registrar una incidència' });
    await screen.findByRole('option', { name: 'Nord' });
    fireEvent.change(screen.getByLabelText('Apiari'), { target: { value: apiary.id } });
    // Es pot enregistrar amb una data anterior (emplenable al formulari).
    fireEvent.change(screen.getByLabelText('Data i hora'), { target: { value: '2026-05-01T10:00' } });
    type('Títol', 'Tanca trencada');
    type('Descripció', 'S\'ha detectat un tram de tanca caigut');
    fireEvent.click(screen.getByRole('button', { name: 'Guardar incidència' }));
    expect(await screen.findByText('Incidència registrada correctament.')).toBeTruthy();
    const stored = (await db.incidents.toArray())[0];
    expect(stored.occurredAt.startsWith('2026-05-01T')).toBe(true);

    fireEvent.click(await screen.findByRole('button', { name: 'Editar' }));
    await screen.findByRole('heading', { name: 'Editar la incidència' });
    type('Títol', 'Tanca trencada al nord');
    fireEvent.change(screen.getByLabelText('Data i hora'), { target: { value: '2026-04-02T09:30' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar canvis' }));
    expect(await screen.findByText('Incidència actualitzada correctament.')).toBeTruthy();
    const updated = (await db.incidents.toArray())[0];
    expect(updated).toMatchObject({ title: 'Tanca trencada al nord', version: 2 });
    expect(updated.occurredAt.startsWith('2026-04-02T')).toBe(true);
  });

  it('la fitxa del rusc mostra a l\'historial les reines, tractaments i alimentacions', async () => {
    const cat = catalog();
    const hus = husbandry();
    const apiary = await cat.createApiary(apiaryInput({ name: 'Nord' }));
    const hive = await cat.createHive(hiveInput({ code: 'R-1', apiaryId: apiary.id }));
    await cat.createQueen(queenInput({ hiveId: hive.id, identifier: 'Blau-26' }));
    await hus.createTreatment(treatmentInput({ hiveId: hive.id, product: 'Àcid oxàlic' }));
    await hus.createFeeding(feedingInput({ hiveId: hive.id, kind: 'fondant' }));
    renderAt(`#/ruscos/${hive.id}`);
    await screen.findByRole('heading', { name: 'Rusc R-1' });
    expect(await screen.findByText(byFullText('Reina Blau-26: Creat'))).toBeTruthy();
    expect(await screen.findByText(byFullText('Tractament del rusc R-1: Creat'))).toBeTruthy();
    expect(await screen.findByText(byFullText('Alimentació del rusc R-1: Creat'))).toBeTruthy();
  });

  it('la cerca global troba reines, tractaments i alimentacions', async () => {
    const cat = catalog();
    const hus = husbandry();
    const apiary = await cat.createApiary(apiaryInput({ name: 'Nord' }));
    const hive = await cat.createHive(hiveInput({ code: 'R-12', apiaryId: apiary.id }));
    await cat.createQueen(queenInput({ hiveId: hive.id, identifier: 'Blau-26' }));
    await hus.createTreatment(treatmentInput({ hiveId: hive.id, product: 'VarroMed' }));
    await hus.createFeeding(feedingInput({ hiveId: hive.id, kind: 'syrup' }));

    const cerca = (consulta: string) => {
      cleanup();
      renderAt('#/');
      type('Cerca global', consulta);
      fireEvent.click(screen.getByRole('button', { name: 'Cerca' }));
    };

    cerca('blau');
    expect(await screen.findByRole('heading', { name: 'Reines (1)' })).toBeTruthy();
    expect(screen.getByText('Blau-26')).toBeTruthy();

    cerca('varromed');
    expect(await screen.findByRole('heading', { name: 'Tractaments (1)' })).toBeTruthy();
    expect(screen.getByText('VarroMed')).toBeTruthy();

    cerca('siropa');
    expect(await screen.findByRole('heading', { name: 'Alimentacions (1)' })).toBeTruthy();
  });
});

// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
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

describe('apiaris i ruscos a la interfície', () => {
  beforeEach(async () => { await Promise.all([db.apiaries.clear(), db.hives.clear(), db.changeLog.clear(), db.queens.clear()]); });
  afterEach(cleanup);

  it('crea un apiari des del formulari i el mostra a la fitxa i al llistat', async () => {
    renderAt('#/apiaris/nou');
    fireEvent.click(await screen.findByRole('button', { name: 'Desar' }));
    expect(await screen.findByText('El nom de l\'apiari és obligatori.')).toBeTruthy();
    expect(await db.apiaries.count()).toBe(0);

    type('Nom', 'Apiari de Prova');
    type('Latitud', '41,39');
    type('Longitud', '2,17');
    fireEvent.click(screen.getByRole('button', { name: 'Desar' }));
    expect(await screen.findByRole('heading', { name: 'Apiari de Prova' })).toBeTruthy();
    expect(await screen.findByText('41.39, 2.17')).toBeTruthy();
    expect((await db.apiaries.toArray())[0]).toMatchObject({ name: 'Apiari de Prova', latitude: 41.39, longitude: 2.17, version: 1 });
    expect(await screen.findByText('Creat')).toBeTruthy();
  });

  it('crea un rusc dins d\'un apiari i en deixa l\'historial', async () => {
    const apiary = await service().createApiary(apiaryInput({ name: 'Nord' }));
    renderAt('#/ruscos/nou');
    await screen.findByRole('heading', { name: 'Nou rusc' });
    type('Codi', 'R-1');
    await screen.findByRole('option', { name: 'Nord' });
    fireEvent.change(screen.getByLabelText('Apiari'), { target: { value: apiary.id } });
    fireEvent.click(screen.getByLabelText('Fluixa'));
    fireEvent.click(screen.getByRole('button', { name: 'Desar' }));
    expect(await screen.findByRole('heading', { name: 'Rusc R-1' })).toBeTruthy();
    expect(await screen.findByText('Creat a l\'apiari «Nord»')).toBeTruthy();
    expect((await db.hives.toArray())[0]).toMatchObject({ code: 'R-1', apiaryId: apiary.id, strength: 'weak', status: 'active' });
  });

  it('l\'alta múltiple crea diversos ruscos i no deixa codis repetits', async () => {
    renderAt('#/ruscos/nou');
    fireEvent.click(await screen.findByLabelText('Diversos'));
    type('Prefix del codi', 'N-');
    type('Número inicial', '1');
    type('Quantitat', '3');
    expect(await screen.findByText(/N-01 … N-03/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Crear ruscos' }));
    expect(await screen.findByText('N-03')).toBeTruthy();
    expect(await db.hives.count()).toBe(3);

    renderAt('#/ruscos/nou');
    fireEvent.click(await screen.findByLabelText('Diversos'));
    type('Prefix del codi', 'N-');
    type('Quantitat', '1');
    fireEvent.click(screen.getByRole('button', { name: 'Crear ruscos' }));
    expect(await screen.findByText(/Ja existeix un rusc amb el codi «N-01»/)).toBeTruthy();
    expect(await db.hives.count()).toBe(3);
  });

  it('la cerca global de la barra superior troba ruscos', async () => {
    await service().createHive(hiveInput({ code: 'R-77', origin: 'Divisió' }));
    renderAt('#/');
    type('Cerca global', 'r-77');
    fireEvent.click(screen.getByRole('button', { name: 'Cerca' }));
    expect(await screen.findByRole('heading', { name: 'Ruscos (1)' })).toBeTruthy();
    expect(screen.getByText('R-77')).toBeTruthy();
  });

  it('enviar un rusc a la paperera i restaurar-lo', async () => {
    const hive = await service().createHive(hiveInput({ code: 'R-5' }));
    renderAt(`#/ruscos/${hive.id}`);
    fireEvent.click(await screen.findByRole('button', { name: 'Enviar a la paperera' }));
    const panel = await screen.findByRole('group', { name: 'Enviar el rusc a la paperera?' });
    fireEvent.click(within(panel).getByRole('button', { name: 'Enviar a la paperera' }));
    expect(await screen.findByRole('heading', { name: 'Ruscos' })).toBeTruthy();
    expect((await db.hives.get(hive.id))?.deletedAt).not.toBeNull();

    renderAt('#/paperera');
    fireEvent.click(await screen.findByRole('button', { name: 'Restaurar el rusc R-5' }));
    expect(await screen.findByText('La paperera és buida.')).toBeTruthy();
    expect((await db.hives.get(hive.id))?.deletedAt).toBeNull();
  });

  it('no deixa eliminar un apiari amb ruscos actius i ho explica', async () => {
    const svc = service();
    const apiary = await svc.createApiary(apiaryInput({ name: 'Nord' }));
    await svc.createHive(hiveInput({ code: 'R-1', apiaryId: apiary.id }));
    renderAt(`#/apiaris/${apiary.id}`);
    fireEvent.click(await screen.findByRole('button', { name: 'Enviar a la paperera' }));
    const panel = await screen.findByRole('group', { name: 'Enviar l\'apiari a la paperera?' });
    fireEvent.click(within(panel).getByRole('button', { name: 'Enviar a la paperera' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/encara té 1 ruscos actius/);
    expect((await db.apiaries.get(apiary.id))?.deletedAt).toBeNull();
  });

  it('el tauler mostra les colònies i es pot filtrar per apiari', async () => {
    const svc = service();
    const a = await svc.createApiary(apiaryInput({ name: 'Nord' }));
    await svc.createApiary(apiaryInput({ name: 'Sud' }));
    await svc.createHives([hiveInput({ code: 'R-1', apiaryId: a.id, strength: 'strong' }), hiveInput({ code: 'R-2', strength: 'weak' })]);
    renderAt('#/');
    const farm = await screen.findByRole('region', { name: 'Explotació' });
    expect(within(farm).getByText('Ruscos').nextElementSibling?.textContent).toBe('2');
    await screen.findByRole('option', { name: 'Nord' });
    fireEvent.change(screen.getByLabelText('Apiari'), { target: { value: a.id } });
    await waitFor(() => expect(within(farm).getByText('Ruscos').nextElementSibling?.textContent).toBe('1'));
  });

  it('registra una reina per a un rusc i l\'edita', async () => {
    const apiary = await service().createApiary(apiaryInput({ name: 'Nord' }));
    const hive = await service().createHive(hiveInput({ code: 'R-9', apiaryId: apiary.id }));
    renderAt(`#/reines?rusc=${hive.id}`);
    await screen.findByRole('heading', { name: 'Gestió de reines' });
    await screen.findByRole('option', { name: 'R-9 · Nord' });
    type('Identificació / marcatge', 'Blau-26');
    fireEvent.click(screen.getByRole('button', { name: 'Registrar reina' }));
    expect(await screen.findByText('Reina registrada correctament.')).toBeTruthy();
    expect(await db.queens.count()).toBe(1);

    fireEvent.click(await screen.findByRole('button', { name: 'Editar' }));
    await screen.findByRole('heading', { name: 'Editar la reina' });
    fireEvent.change(screen.getByLabelText('Qualitat de la posta'), { target: { value: 'excellent' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar canvis' }));
    expect(await screen.findByText('Reina actualitzada correctament.')).toBeTruthy();
    expect((await db.queens.toArray())[0]).toMatchObject({ layingQuality: 'excellent', version: 2 });
  });

  it('envia una reina a la paperera i la restaura', async () => {
    const apiary = await service().createApiary(apiaryInput({ name: 'Nord' }));
    const hive = await service().createHive(hiveInput({ code: 'R-9', apiaryId: apiary.id }));
    renderAt(`#/reines?rusc=${hive.id}`);
    await screen.findByRole('option', { name: 'R-9 · Nord' });
    type('Identificació / marcatge', 'Blau-26');
    fireEvent.click(screen.getByRole('button', { name: 'Registrar reina' }));
    await screen.findByText('Reina registrada correctament.');

    fireEvent.click(await screen.findByRole('button', { name: 'Enviar a la paperera' }));
    const panel = await screen.findByRole('group', { name: 'Enviar la reina a la paperera?' });
    fireEvent.click(within(panel).getByRole('button', { name: 'Enviar a la paperera' }));
    expect(await screen.findByText(/enviada a la paperera/)).toBeTruthy();
    expect((await db.queens.toArray())[0].deletedAt).not.toBeNull();

    renderAt('#/paperera');
    fireEvent.click(await screen.findByRole('button', { name: 'Restaurar la reina Blau-26' }));
    expect(await screen.findByText('La paperera és buida.')).toBeTruthy();
    expect((await db.queens.toArray())[0].deletedAt).toBeNull();
  });
});

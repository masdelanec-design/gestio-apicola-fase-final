// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { App } from './App';
import { DeviceProvider } from './DeviceContext';
import { db } from '../data/db';
import { createCatalogService } from '../services/catalogService';
import { apiaryInput } from '../test/helpers';

const identity = { deviceId: '11111111-2222-4333-8444-555555555555', installedAt: '2026-11-23T08:00:00.000Z' };
const service = () => createCatalogService(db, { deviceId: identity.deviceId, actorId: null });

function renderAt(hash: string) {
  window.location.hash = hash;
  return render(<DeviceProvider identity={identity}><App /></DeviceProvider>);
}

describe('mapa dels apiaris a la interfície (Fase 8)', () => {
  beforeEach(async () => { await Promise.all([db.apiaries.clear(), db.hives.clear(), db.changeLog.clear()]); });
  afterEach(cleanup);

  it('ubica al mapa els apiaris amb coordenades i separa els que no en tenen', async () => {
    await service().createApiary(apiaryInput({ name: 'Nord', latitude: 41.5, longitude: 2.1 }));
    await service().createApiary(apiaryInput({ name: 'Sud', latitude: 41.3, longitude: 2.2 }));
    await service().createApiary(apiaryInput({ name: 'Port' }));

    renderAt('#/mapa');
    expect(await screen.findByText('2 apiaris ubicats de 3')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Apiari Nord \(41\.5, 2\.1\)/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Apiari Sud \(41\.3, 2\.2\)/ })).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Mapa amb 2 apiaris ubicats' })).toBeTruthy();

    expect(screen.getByRole('heading', { name: 'Sense coordenades' })).toBeTruthy();
    expect(screen.getByText('Port')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Apiari Port/ })).toBeNull();
  });

  it('el marcador obre la fitxa de l\'apiari i «Navegar-hi» enllaça a les coordenades', async () => {
    const apiary = await service().createApiary(apiaryInput({ name: 'Nord', latitude: 41.5, longitude: 2.1 }));

    renderAt('#/mapa');
    fireEvent.click(await screen.findByRole('button', { name: /Apiari Nord/ }));
    expect(await screen.findByRole('heading', { name: 'Nord' })).toBeTruthy();
    expect(window.location.hash).toBe(`#/apiaris/${apiary.id}`);

    renderAt('#/mapa');
    const link = await screen.findByRole('link', { name: 'Navegar-hi' });
    expect(link.getAttribute('href')).toBe('https://www.google.com/maps?q=41.5,2.1');
  });

  it('l\'apiari destacat marca el marcador i indica el més proper amb la distància', async () => {
    const nord = await service().createApiary(apiaryInput({ name: 'Nord', latitude: 41.5, longitude: 2.1 }));
    await service().createApiary(apiaryInput({ name: 'Sud', latitude: 41.3, longitude: 2.2 }));

    renderAt(`#/mapa?apiari=${nord.id}`);
    expect(await screen.findByText(/Apiari «Nord» destacat al mapa/)).toBeTruthy();
    expect(screen.getByText(/El més proper és «Sud»/)).toBeTruthy();
    expect(document.querySelector('.map-marker.is-focused')).not.toBeNull();
  });

  it('sense cap apiari amb coordenades ho explica i no dibuixa el mapa', async () => {
    await service().createApiary(apiaryInput({ name: 'Port' }));
    renderAt('#/mapa');
    expect(await screen.findByText(/Cap apiari té coordenades encara/)).toBeTruthy();
    expect(screen.queryByRole('img', { name: /Mapa amb/ })).toBeNull();
  });
});

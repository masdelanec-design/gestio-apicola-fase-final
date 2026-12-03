// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { App } from './App';
import { DeviceProvider } from './DeviceContext';
import { db } from '../data/db';

const identity = { deviceId: '11111111-2222-4333-8444-555555555555', installedAt: '2026-11-23T08:00:00.000Z' };

function renderAt(hash: string) {
  window.location.hash = hash;
  return render(<DeviceProvider identity={identity}><App /></DeviceProvider>);
}

describe('App (prova de fum de la interfície)', () => {
  afterEach(cleanup);

  it('mostra el tauler amb dades reals de la base de dades (buida) i la navegació', async () => {
    renderAt('#/');
    expect(await screen.findByRole('heading', { name: 'Tauler' })).toBeTruthy();
    expect(await screen.findByText('Força de les colònies')).toBeTruthy();
    expect(await screen.findByText('Encara no hi ha apiaris ni ruscos')).toBeTruthy();
    expect(screen.getAllByRole('navigation').length).toBe(2); // lateral + barra inferior
  });

  it('les revisions de camp ja estan disponibles en la Fase 4', async () => {
    renderAt('#/revisions');
    expect(await screen.findByRole('heading', { name: 'Revisions d’apiari' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Registrar una revisió' })).toBeTruthy();
  });

  it('la configuració mostra l\'identificador del dispositiu', async () => {
    renderAt('#/configuracio');
    expect(await screen.findByText(identity.deviceId)).toBeTruthy();
    expect(screen.getByText(`Versió ${db.verno}`)).toBeTruthy();
  });

  it('les rutes desconegudes no trenquen l\'aplicació', async () => {
    renderAt('#/no-existeix');
    expect(await screen.findByText('Aquesta adreça no existeix')).toBeTruthy();
  });

  it('la configuració permet comprovar la integritat i en deixa constància al registre d\'operacions', async () => {
    renderAt('#/configuracio');
    expect(await screen.findByRole('heading', { name: 'Dades i còpies de seguretat' })).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: 'Comprovar integritat' }));
    expect(await screen.findByText(/Cap problema detectat/)).toBeTruthy();
    expect(await screen.findByText('Comprovació d\'integritat: cap problema.')).toBeTruthy();
  });
});

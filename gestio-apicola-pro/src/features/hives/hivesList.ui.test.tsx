// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { App } from '../../app/App';
import { DeviceProvider } from '../../app/DeviceContext';
import { db } from '../../data/db';
import { createCatalogService } from '../../services/catalogService';
import { createHusbandryService } from '../../services/husbandryService';
import { apiaryInput, hiveInput, queenInput } from '../../test/helpers';

const identity = { deviceId: '11111111-2222-4333-8444-555555555555', installedAt: '2026-11-23T08:00:00.000Z' };
const ctx = { deviceId: identity.deviceId, actorId: null };

function renderAt(hash: string) {
  cleanup();
  window.location.hash = hash;
  return render(<DeviceProvider identity={identity}><App /></DeviceProvider>);
}

describe('llistat de ruscos: divisions i observacions', () => {
  beforeEach(async () => {
    await Promise.all([db.apiaries.clear(), db.hives.clear(), db.reproductions.clear(), db.queens.clear(), db.changeLog.clear()]);
  });
  afterEach(cleanup);

  it('al costat de «Rusc · Finca» indica si s\'ha fet una divisió i d\'on prové el nucli, i s\'actualitza sol', async () => {
    const catalog = createCatalogService(db, ctx);
    const husbandry = createHusbandryService(db, ctx);
    const finca = await catalog.createApiary(apiaryInput({ name: 'Finca' }));
    await catalog.createHive(hiveInput({ code: 'R-1', apiaryId: finca.id }));
    const r2 = await catalog.createHive(hiveInput({ code: 'R-2', apiaryId: finca.id }));

    renderAt('#/ruscos');
    const row = async (code: string) => (await screen.findByText(code)).closest('li') as HTMLElement;
    expect(within(await row('R-1')).getByText(/Rusc · Finca/)).toBeTruthy();
    expect(within(await row('R-1')).queryByText(/Dividit|divisió/)).toBeNull();

    await husbandry.registerDivision({
      sourceHiveId: r2.id, performedOn: '2026-04-15', broodFrames: 3, queenNote: '', notes: '',
      destination: { mode: 'new', code: 'N-1', kind: 'nucleus', apiaryId: finca.id },
    });
    expect(await within(await row('R-2')).findByText(/Dividit el 15 d’abr\. 2026 → N-1/)).toBeTruthy();
    const nucleus = await row('N-1');
    expect(within(nucleus).getByText(/Nucli · Finca/)).toBeTruthy();
    expect(within(nucleus).getByText(/Prové de la divisió de R-2 \(15 d’abr\. 2026\)/)).toBeTruthy();
    expect(within(await row('R-1')).queryByText(/Dividit|divisió/)).toBeNull();
  });

  it('mostra les observacions del rusc sota «Rusc · Finca» i la reina; sense observacions no surt res', async () => {
    const catalog = createCatalogService(db, ctx);
    const finca = await catalog.createApiary(apiaryInput({ name: 'Finca' }));
    const r1 = await catalog.createHive(hiveInput({ code: 'R-1', apiaryId: finca.id, notes: 'Agressives. Revisar la cria a la propera visita.' }));
    await catalog.createHive(hiveInput({ code: 'R-2', apiaryId: finca.id, notes: '   ' }));
    await catalog.createQueen(queenInput({ hiveId: r1.id, identifier: 'Blau-26', color: 'blue' }));

    renderAt('#/ruscos');
    const r1Row = (await screen.findByText('R-1')).closest('li') as HTMLElement;
    expect(within(r1Row).getByText(/Rusc · Finca/)).toBeTruthy();
    expect(await within(r1Row).findByLabelText('Reina de color blau')).toBeTruthy();
    const notes = within(r1Row).getByText(/Agressives\. Revisar la cria a la propera visita\./);
    expect(notes.textContent).toBe('Observacions: Agressives. Revisar la cria a la propera visita.');
    expect(notes.getAttribute('title')).toBe('Agressives. Revisar la cria a la propera visita.');

    const r2Row = screen.getByText('R-2').closest('li') as HTMLElement;
    expect(within(r2Row).queryByText(/Observacions/)).toBeNull();

    // En editar les observacions, el llistat s'actualitza sol.
    await catalog.updateHive(r1.id, { notes: 'Ja són més tranquil·les.' });
    expect(await within(r1Row).findByText(/Ja són més tranquil·les\./)).toBeTruthy();
  });
});

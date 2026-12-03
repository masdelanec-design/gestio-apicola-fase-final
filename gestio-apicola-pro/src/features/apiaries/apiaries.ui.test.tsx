// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { App } from '../../app/App';
import { DeviceProvider } from '../../app/DeviceContext';
import { db } from '../../data/db';
import { createCatalogService } from '../../services/catalogService';
import { createFieldService } from '../../services/fieldService';
import { createHusbandryService } from '../../services/husbandryService';
import { apiaryInput, feedingInput, hiveInput, treatmentInput } from '../../test/helpers';

const identity = { deviceId: '11111111-2222-4333-8444-555555555555', installedAt: '2026-11-23T08:00:00.000Z' };
const ctx = { deviceId: identity.deviceId, actorId: null };
const catalog = () => createCatalogService(db, ctx);

function renderAt(hash: string) {
  cleanup();
  window.location.hash = hash;
  return render(<DeviceProvider identity={identity}><App /></DeviceProvider>);
}

describe('apiaris: caixes, nuclis i darreres actuacions', () => {
  beforeEach(async () => {
    await Promise.all([db.apiaries.clear(), db.hives.clear(), db.treatments.clear(), db.feedings.clear(), db.inspections.clear(), db.changeLog.clear()]);
  });
  afterEach(cleanup);

  it('el llistat mostra per a cada apiari els ruscos, els nuclis, l\'últim tractament, l\'última alimentació i l\'última visita', async () => {
    const nord = await catalog().createApiary(apiaryInput({ name: 'Nord' }));
    const sud = await catalog().createApiary(apiaryInput({ name: 'Sud' }));
    const r1 = await catalog().createHive(hiveInput({ code: 'R-1', apiaryId: nord.id }));
    await catalog().createHive(hiveInput({ code: 'R-2', apiaryId: nord.id }));
    await catalog().createHive(hiveInput({ code: 'N-1', apiaryId: nord.id, kind: 'nucleus' }));
    const husbandry = createHusbandryService(db, ctx);
    await husbandry.createTreatment(treatmentInput({ hiveId: r1.id, product: 'Àcid oxàlic', target: 'varroa', appliedOn: '2026-11-20' }));
    await husbandry.createFeeding(feedingInput({ hiveId: r1.id, kind: 'syrup', fedOn: '2026-11-24' }));
    await createFieldService(db, ctx).addInspection({ apiaryId: nord.id, inspectedAt: '2026-12-01T09:00:00.000Z', workPerformed: 'Revisió', observations: '', nextVisitOn: null });

    renderAt('#/apiaris');
    const nordItem = (await screen.findByText('Nord')).closest('li') as HTMLElement;
    expect(within(nordItem).getByText(/2 ruscos · 1 nucli/)).toBeTruthy();
    expect(await within(nordItem).findByText(/Àcid oxàlic \(Varroa\) · 20 de nov\. 2026/)).toBeTruthy();
    expect(within(nordItem).getByText(/Síropa · 24 de nov\. 2026/)).toBeTruthy();
    expect(within(nordItem).getByText(/1 de des\. 2026/)).toBeTruthy();

    const sudItem = screen.getByText('Sud').closest('li') as HTMLElement;
    expect(within(sudItem).getByText(/0 ruscos · 0 nuclis/)).toBeTruthy();
    expect(within(sudItem).getByText('Cap tractament registrat', { exact: false })).toBeTruthy();
    expect(within(sudItem).getByText('Cap alimentació registrada', { exact: false })).toBeTruthy();
    expect(within(sudItem).getByText('Cap visita registrada', { exact: false })).toBeTruthy();

    // Un tractament nou apareix automàticament al llistat, sense recarregar.
    const s1 = await catalog().createHive(hiveInput({ code: 'S-1', apiaryId: sud.id }));
    await husbandry.createTreatment(treatmentInput({ hiveId: s1.id, product: 'Apivar', appliedOn: '2026-12-02' }));
    expect(await within(sudItem).findByText(/Apivar \(Varroa\) · 2 de des\. 2026/)).toBeTruthy();
  });

  it('la fitxa de l\'apiari mostra també les darreres actuacions', async () => {
    const nord = await catalog().createApiary(apiaryInput({ name: 'Nord' }));
    const r1 = await catalog().createHive(hiveInput({ code: 'R-1', apiaryId: nord.id }));
    await createHusbandryService(db, ctx).createFeeding(feedingInput({ hiveId: r1.id, kind: 'fondant', fedOn: '2026-11-24' }));

    renderAt(`#/apiaris/${nord.id}`);
    const panel = (await screen.findByText('Últim tractament')).closest('dl') as HTMLElement;
    expect(within(panel).getByText('Cap tractament registrat')).toBeTruthy();
    expect(within(panel).getByText(/Fondant · 24 de nov\. 2026/)).toBeTruthy();
    expect(within(panel).getByText('Cap visita registrada')).toBeTruthy();
  });
});

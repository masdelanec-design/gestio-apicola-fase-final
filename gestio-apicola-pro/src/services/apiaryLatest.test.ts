import { afterEach, describe, expect, it } from 'vitest';
import { newUuid } from '../domain/ids';
import { createCatalogService } from './catalogService';
import { createFieldService } from './fieldService';
import { createHusbandryService } from './husbandryService';
import { apiaryInput, feedingInput, hiveInput, newTestDb, treatmentInput } from '../test/helpers';
import { apiaryLatestTexts } from '../features/apiaries/apiaryLatest';

const dbs: ReturnType<typeof newTestDb>[] = [];
afterEach(async () => { await Promise.all(dbs.splice(0).map((d) => d.delete())); });

function init() {
  const database = newTestDb(); dbs.push(database);
  const ctx = { deviceId: newUuid(), actorId: null };
  return {
    database,
    catalog: createCatalogService(database, ctx),
    husbandry: createHusbandryService(database, ctx),
    field: createFieldService(database, ctx),
  };
}
const tick = () => new Promise((resolve) => setTimeout(resolve, 3));

describe('darreres actuacions de cada apiari', () => {
  it('dona el darrer tractament, la darrera alimentació i la darrera visita de cada apiari, sense barrejar apiaris', async () => {
    const { catalog, husbandry, field } = init();
    const nord = await catalog.createApiary(apiaryInput({ name: 'Nord' }));
    const sud = await catalog.createApiary(apiaryInput({ name: 'Sud' }));
    const r1 = await catalog.createHive(hiveInput({ code: 'R-1', apiaryId: nord.id }));
    await catalog.createHive(hiveInput({ code: 'R-2', apiaryId: nord.id }));
    await catalog.createHive(hiveInput({ code: 'N-1', apiaryId: nord.id, kind: 'nucleus' }));
    const s1 = await catalog.createHive(hiveInput({ code: 'S-1', apiaryId: sud.id }));

    // Tractament antic d'un rusc i, després, un tractament de tot l'apiari (un registre per rusc actiu).
    await husbandry.createTreatment(treatmentInput({ hiveId: r1.id, product: 'Apivar', appliedOn: '2026-09-01' }));
    await husbandry.createTreatmentsForApiary(nord.id, { product: 'Àcid oxàlic', target: 'varroa', method: 'trickle', dose: '5 ml', appliedOn: '2026-11-20', completedOn: null, withdrawalDays: 0, notes: '' });
    // Alimentació de tot l'apiari i, més tard, d'un sol rusc.
    await husbandry.createFeedingsForApiary(nord.id, { kind: 'syrup', amount: 1.5, unit: 'l', fedOn: '2026-11-10', notes: '' });
    await husbandry.createFeeding(feedingInput({ hiveId: r1.id, kind: 'fondant', amount: 1, unit: 'kg', fedOn: '2026-11-24' }));
    // Dues visites (revisions generals d'apiari).
    await field.addInspection({ apiaryId: nord.id, inspectedAt: '2026-10-01T09:00:00.000Z', workPerformed: 'Revisió', observations: '', nextVisitOn: null });
    await field.addInspection({ apiaryId: nord.id, inspectedAt: '2026-12-01T09:00:00.000Z', workPerformed: 'Revisió d\'hivern', observations: '', nextVisitOn: null });
    // Actuacions de l'altre apiari, més recents: no han d'afectar «Nord».
    await husbandry.createTreatment(treatmentInput({ hiveId: s1.id, product: 'VarroMed', appliedOn: '2026-12-02' }));

    const latest = await catalog.latestActivityByApiary();
    expect(latest.get(nord.id)).toEqual({
      treatment: { product: 'Àcid oxàlic', target: 'varroa', appliedOn: '2026-11-20', hives: 3 },
      feeding: { kind: 'fondant', fedOn: '2026-11-24', amount: 1, unit: 'kg', hives: 1 },
      inspection: { inspectedAt: '2026-12-01T09:00:00.000Z', workPerformed: 'Revisió d\'hivern' },
    });
    expect(latest.get(sud.id)).toMatchObject({ treatment: { product: 'VarroMed', appliedOn: '2026-12-02', hives: 1 }, feeding: null, inspection: null });

    // Textos que es mostren a la interfície.
    const texts = apiaryLatestTexts(latest.get(nord.id));
    expect(texts.treatment).toMatch(/^Àcid oxàlic \(Varroa\) · .*2026 · 3 ruscos$/);
    expect(texts.feeding).toMatch(/^Fondant · .*2026$/);
    expect(texts.inspection).toMatch(/2026/);
  });

  it('un apiari sense actuacions ho indica, i els registres a la paperera no compten', async () => {
    const { catalog, husbandry, field } = init();
    const nord = await catalog.createApiary(apiaryInput({ name: 'Nord' }));
    const r1 = await catalog.createHive(hiveInput({ code: 'R-1', apiaryId: nord.id }));
    expect((await catalog.latestActivityByApiary()).get(nord.id)).toBeUndefined();
    expect(apiaryLatestTexts(undefined)).toEqual({
      treatment: 'Cap tractament registrat', feeding: 'Cap alimentació registrada', inspection: 'Cap visita registrada',
    });

    const old = await husbandry.createTreatment(treatmentInput({ hiveId: r1.id, product: 'Apivar', appliedOn: '2026-09-01' }));
    const last = await husbandry.createTreatment(treatmentInput({ hiveId: r1.id, product: 'Àcid oxàlic', appliedOn: '2026-11-20' }));
    const feeding = await husbandry.createFeeding(feedingInput({ hiveId: r1.id }));
    await field.addInspection({ apiaryId: nord.id, inspectedAt: '2026-12-01T09:00:00.000Z', workPerformed: 'Revisió', observations: '', nextVisitOn: null });
    await husbandry.removeTreatment(last.id, last.version);
    await husbandry.removeFeeding(feeding.id, feeding.version);

    const latest = (await catalog.latestActivityByApiary()).get(nord.id);
    expect(latest?.treatment).toMatchObject({ product: old.product, appliedOn: '2026-09-01' });
    expect(latest?.feeding).toBeNull();
    expect(latest?.inspection?.inspectedAt).toBe('2026-12-01T09:00:00.000Z');
  });

  it('a igualtat de dia guanya el registre creat més tard; si el rusc es trasllada, les seues actuacions el segueixen', async () => {
    const { catalog, husbandry } = init();
    const nord = await catalog.createApiary(apiaryInput({ name: 'Nord' }));
    const sud = await catalog.createApiary(apiaryInput({ name: 'Sud' }));
    const r1 = await catalog.createHive(hiveInput({ code: 'R-1', apiaryId: nord.id }));
    await husbandry.createFeeding(feedingInput({ hiveId: r1.id, kind: 'syrup', fedOn: '2026-11-20' }));
    await tick();
    await husbandry.createFeeding(feedingInput({ hiveId: r1.id, kind: 'pollen_patty', fedOn: '2026-11-20' }));
    expect((await catalog.latestActivityByApiary()).get(nord.id)?.feeding?.kind).toBe('pollen_patty');

    await catalog.moveHive(r1.id, sud.id);
    const latest = await catalog.latestActivityByApiary();
    expect(latest.get(nord.id)).toBeUndefined();
    expect(latest.get(sud.id)?.feeding?.kind).toBe('pollen_patty');
  });
});

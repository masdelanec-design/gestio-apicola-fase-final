import { afterEach, describe, expect, it } from 'vitest';
import { newUuid } from '../domain/ids';
import { createCatalogService } from './catalogService';
import { createHusbandryService } from './husbandryService';
import { apiaryInput, hiveInput, newTestDb } from '../test/helpers';
import { hiveDivisionTexts } from '../features/hives/hiveDivisions';

const dbs: ReturnType<typeof newTestDb>[] = [];
afterEach(async () => { await Promise.all(dbs.splice(0).map((d) => d.delete())); });

function init() {
  const database = newTestDb(); dbs.push(database);
  const ctx = { deviceId: newUuid(), actorId: null };
  return { catalog: createCatalogService(database, ctx), husbandry: createHusbandryService(database, ctx) };
}
const division = (sourceHiveId: string, performedOn: string, destination: Parameters<ReturnType<typeof createHusbandryService>['registerDivision']>[0]['destination']) =>
  ({ sourceHiveId, performedOn, broodFrames: 3, queenNote: '', notes: '', destination });

describe('divisions de cada rusc per al llistat', () => {
  it('indica les divisions fetes (origen) i la divisió de la qual prové un nucli (destí)', async () => {
    const { catalog, husbandry } = init();
    const a = await catalog.createApiary(apiaryInput({ name: 'Finca' }));
    const r1 = await catalog.createHive(hiveInput({ code: 'R-1', apiaryId: a.id }));
    const r2 = await catalog.createHive(hiveInput({ code: 'R-2', apiaryId: a.id }));
    const r3 = await catalog.createHive(hiveInput({ code: 'R-3', apiaryId: a.id }));
    const first = await husbandry.registerDivision(division(r1.id, '2026-04-15', { mode: 'new', code: 'N-1', kind: 'nucleus', apiaryId: a.id }));
    const second = await husbandry.registerDivision(division(r1.id, '2026-05-20', { mode: 'new', code: 'N-2', kind: 'nucleus', apiaryId: a.id }));
    // Divisió cap a un rusc que ja existia (reforç).
    await husbandry.registerDivision(division(r2.id, '2026-06-01', { mode: 'existing', hiveId: r3.id }));

    const map = await catalog.divisionsByHive();
    expect(map.get(r1.id)).toEqual({ asSource: { count: 2, lastOn: '2026-05-20', lastDestinationCode: 'N-2' }, asDestination: null });
    expect(map.get(first.destinationHiveId)).toEqual({ asSource: null, asDestination: { performedOn: '2026-04-15', sourceCode: 'R-1' } });
    expect(map.get(second.destinationHiveId)?.asDestination).toEqual({ performedOn: '2026-05-20', sourceCode: 'R-1' });
    expect(map.get(r2.id)?.asSource).toMatchObject({ count: 1, lastDestinationCode: 'R-3' });
    expect(map.get(r3.id)?.asDestination).toMatchObject({ sourceCode: 'R-2' });

    expect(hiveDivisionTexts(map.get(r1.id))).toEqual(['Dividit 2 vegades, l’última el 20 de maig 2026 → N-2']);
    expect(hiveDivisionTexts(map.get(r2.id))).toEqual(['Dividit l’1 de juny 2026 → R-3']);
    expect(hiveDivisionTexts(map.get(first.destinationHiveId))).toEqual(['Prové de la divisió de R-1 (15 d’abr. 2026)']);
  });

  it('un rusc sense divisions no mostra res, i una divisió a la paperera deixa de comptar', async () => {
    const { catalog, husbandry } = init();
    const a = await catalog.createApiary(apiaryInput({ name: 'Finca' }));
    const r1 = await catalog.createHive(hiveInput({ code: 'R-1', apiaryId: a.id }));
    const r2 = await catalog.createHive(hiveInput({ code: 'R-2', apiaryId: a.id }));
    expect(hiveDivisionTexts((await catalog.divisionsByHive()).get(r2.id))).toEqual([]);

    const { reproduction, destinationHiveId } = await husbandry.registerDivision(division(r1.id, '2026-04-15', { mode: 'new', code: 'N-1', kind: 'nucleus', apiaryId: a.id }));
    await husbandry.removeReproduction(reproduction.id, reproduction.version);
    const map = await catalog.divisionsByHive();
    expect(map.get(r1.id)).toBeUndefined();
    expect(map.get(destinationHiveId)).toBeUndefined();
  });
});

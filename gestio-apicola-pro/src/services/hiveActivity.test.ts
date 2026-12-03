import { afterEach, describe, expect, it } from 'vitest';
import { ApiariDatabase } from '../data/db';
import { newUuid } from '../domain/ids';
import { createCatalogService } from './catalogService';
import { createFieldService } from './fieldService';
import { createHusbandryService } from './husbandryService';
import { apiaryInput, feedingInput, hiveInput, queenInput, treatmentInput } from '../test/helpers';

/**
 * v0.12.0 — proves de l'historial d'activitat de la fitxa del rusc i de la vinculació del color de la reina.
 * Es fa servir una base de dades amb nom propi per poder-la tancar i tornar a obrir (com en reiniciar l'app).
 */
const opened: ApiariDatabase[] = [];
afterEach(async () => { await Promise.all(opened.splice(0).map((d) => d.delete())); });

function openDb(name: string) {
  const database = new ApiariDatabase(name); opened.push(database);
  const ctx = { deviceId: newUuid(), actorId: null };
  return {
    database,
    catalog: createCatalogService(database, ctx),
    husbandry: createHusbandryService(database, ctx),
    field: createFieldService(database, ctx),
  };
}

/** Separa les escriptures perquè cada una tinga una marca temporal pròpia. */
const tick = () => new Promise((resolve) => setTimeout(resolve, 3));

describe('v0.12.0 · historial d\'activitat del rusc', () => {
  it('reuneix revisions de rusc, alimentacions, tractaments i canvis de reina, ordenats i sense barrejar ruscos', async () => {
    const { catalog, husbandry, field } = openDb(`test-${newUuid()}`);
    const apiary = await catalog.createApiary(apiaryInput({ name: 'Nord' }));
    const hive = await catalog.createHive(hiveInput({ code: 'R-1', apiaryId: apiary.id, registeredOn: '2026-01-01' }));
    const other = await catalog.createHive(hiveInput({ code: 'R-2', apiaryId: apiary.id, registeredOn: '2026-01-01' }));
    await tick();

    // 1. Revisió i 4. incidència: en aquest projecte són generals de l'apiari (no de cap rusc concret).
    await field.addInspection({ apiaryId: apiary.id, inspectedAt: '2026-12-01T09:00:00.000Z', workPerformed: 'Revisió general', observations: 'Bon estat', nextVisitOn: null });
    await field.addIncident({ apiaryId: apiary.id, occurredAt: '2026-11-30T09:00:00.000Z', type: 'damage', severity: 'low', status: 'open', title: 'Tanca', description: 'Tram caigut', actionTaken: '', resolvedAt: null });
    // 2. Alimentació, 3. tractament i 5. canvi de reina, del rusc R-1.
    await husbandry.createFeeding(feedingInput({ hiveId: hive.id, fedOn: '2026-11-24', kind: 'syrup', amount: 2, unit: 'l' }));
    await tick();
    await husbandry.createTreatment(treatmentInput({ hiveId: hive.id, product: 'Àcid oxàlic', appliedOn: '2026-11-15', dose: '5 ml' }));
    await tick();
    const blue = await catalog.createQueen(queenInput({ hiveId: hive.id, identifier: 'Blau-25', color: 'blue', introducedOn: '2026-05-01' }));
    await tick();
    await catalog.updateQueen(blue.id, { status: 'superseded' }, blue.version);
    await tick();
    await catalog.createQueen(queenInput({ hiveId: hive.id, identifier: 'Groc-26', color: 'yellow', introducedOn: '2026-11-08' }));
    // Activitat d'un altre rusc del mateix apiari.
    await husbandry.createTreatment(treatmentInput({ hiveId: other.id, product: 'Apivar', appliedOn: '2026-11-28' }));

    const activity = await catalog.hiveActivity(hive.id);
    const lines = activity.map((i) => `${i.performedOn ?? i.at.slice(0, 10)} ${i.subject}: ${i.text}`);

    // 6. Hi són totes les activitats del rusc, cadascuna una sola vegada.
    expect(activity.map((i) => i.id)).toHaveLength(new Set(activity.map((i) => i.id)).size);
    expect(lines.filter((l) => l.includes('Alimentació del rusc R-1: Creat'))).toHaveLength(1);
    expect(lines.filter((l) => l.includes('Tractament del rusc R-1: Creat'))).toHaveLength(1);
    expect(lines.filter((l) => l.includes('Reina Groc-26: Creat'))).toHaveLength(1);
    expect(lines.some((l) => l.includes('Reina Blau-25: Estat: Activa → Substituïda'))).toBe(true);

    // 7. Ordre cronològic per data de realització, de més recent a més antiga.
    const created = activity.filter((i) => i.operation === 'create').map((i) => `${i.performedOn} ${i.entity}`);
    expect(created).toEqual([
      '2026-11-24 feeding', '2026-11-15 treatment', '2026-11-08 queen', '2026-05-01 queen', '2026-01-01 hive',
    ]);
    const days = activity.map((i) => i.performedOn ?? i.at.slice(0, 10));
    expect([...days].sort().reverse()).toEqual(days);

    // Resum real del registre.
    expect(activity.find((i) => i.entity === 'treatment')?.detail).toContain('Àcid oxàlic');
    expect(activity.find((i) => i.entity === 'feeding')?.detail).toContain('2 l');
    expect(activity.find((i) => i.subject === 'Reina Groc-26' && i.operation === 'create')?.detail).toContain('Color groc');

    // 8. Ni activitats d'altres ruscos ni registres generals de l'apiari convertits en registres de rusc.
    expect(lines.some((l) => l.includes('Apivar') || l.includes('R-2'))).toBe(false);
    expect(activity.some((i) => (i.entity as string) === 'inspection' || (i.entity as string) === 'incident')).toBe(false);
    expect((await catalog.hiveActivity(other.id)).filter((i) => i.entity === 'treatment')).toHaveLength(1);
    // La revisió i la incidència continuen sent generals de l'apiari.
    expect(await field.listInspections(apiary.id)).toHaveLength(1);
    expect(await field.listIncidents({ apiaryId: apiary.id })).toHaveLength(1);
  });

  it('a igualtat de data, ordena per la marca temporal del registre', async () => {
    const { catalog, husbandry } = openDb(`test-${newUuid()}`);
    const hive = await catalog.createHive(hiveInput({ code: 'R-1', registeredOn: '2026-01-01' }));
    await husbandry.createFeeding(feedingInput({ hiveId: hive.id, fedOn: '2026-11-20', notes: 'primera' }));
    await tick();
    await husbandry.createFeeding(feedingInput({ hiveId: hive.id, fedOn: '2026-11-20', notes: 'segona' }));
    const feedings = (await catalog.hiveActivity(hive.id)).filter((i) => i.entity === 'feeding');
    expect(feedings.map((i) => i.detail.includes('segona') ? 'segona' : 'primera')).toEqual(['segona', 'primera']);
  });

  it('9-10. editar i eliminar una activitat actualitza l\'historial sense duplicar-la', async () => {
    const { catalog, husbandry } = openDb(`test-${newUuid()}`);
    const hive = await catalog.createHive(hiveInput({ code: 'R-1', registeredOn: '2026-01-01' }));
    const feeding = await husbandry.createFeeding(feedingInput({ hiveId: hive.id, fedOn: '2026-10-01' }));
    await tick();
    const treatment = await husbandry.createTreatment(treatmentInput({ hiveId: hive.id, product: 'Àcid oxàlic', dose: '5 ml', appliedOn: '2026-09-01' }));
    await tick();

    // Modificació: el resum i la data de realització es llegeixen del registre actual i el canvi queda anotat.
    await husbandry.updateTreatment(treatment.id, { dose: '6 ml', appliedOn: '2026-11-01' }, treatment.version);
    let activity = await catalog.hiveActivity(hive.id);
    const createdTreatment = activity.filter((i) => i.entity === 'treatment' && i.operation === 'create');
    expect(createdTreatment).toHaveLength(1);
    expect(createdTreatment[0]).toMatchObject({ performedOn: '2026-11-01' });
    expect(createdTreatment[0].detail).toContain('6 ml');
    expect(activity.some((i) => i.entity === 'treatment' && i.operation === 'update' && i.text.includes('5 ml') && i.text.includes('6 ml'))).toBe(true);
    // Ara el tractament (01/11) és més recent que l'alimentació (01/10).
    const created = activity.filter((i) => i.operation === 'create').map((i) => i.entity);
    expect(created.indexOf('treatment')).toBeLessThan(created.indexOf('feeding'));

    // Eliminació: el registre va a la paperera, deixa de ser una activitat vigent i l'historial ho anota una sola vegada.
    await tick();
    await husbandry.removeFeeding(feeding.id, feeding.version);
    activity = await catalog.hiveActivity(hive.id);
    expect(await husbandry.listFeedings(hive.id)).toHaveLength(0);
    expect(activity.filter((i) => i.entity === 'feeding' && i.operation === 'delete')).toHaveLength(1);
    expect(activity[0]).toMatchObject({ entity: 'feeding', operation: 'delete', text: 'Enviat a la paperera' });
  });

  it('11-12. l\'historial i el color de la reina persisteixen en tancar i tornar a obrir la base de dades', async () => {
    const name = `test-${newUuid()}`;
    const first = openDb(name);
    const apiary = await first.catalog.createApiary(apiaryInput({ name: 'Nord' }));
    const hive = await first.catalog.createHive(hiveInput({ code: 'R-1', apiaryId: apiary.id }));
    const nucleus = await first.catalog.createHive(hiveInput({ code: 'N-1', apiaryId: apiary.id, kind: 'nucleus' }));
    const queen = await first.catalog.createQueen(queenInput({ hiveId: hive.id, identifier: 'Blau-26', color: 'blue' }));
    await first.catalog.updateQueen(queen.id, { color: 'yellow' }, queen.version);
    await first.catalog.createQueen(queenInput({ hiveId: nucleus.id, identifier: 'Verd-24', color: 'green' }));
    await first.husbandry.createTreatment(treatmentInput({ hiveId: hive.id }));
    await first.husbandry.createFeeding(feedingInput({ hiveId: hive.id }));
    const before = await first.catalog.hiveActivity(hive.id);
    first.database.close();

    const second = openDb(name);
    await second.database.open();
    const after = await second.catalog.hiveActivity(hive.id);
    expect(after.map((i) => i.id)).toEqual(before.map((i) => i.id));
    expect(after.some((i) => i.text.includes('Color: Blau → Groc'))).toBe(true);
    const active = await second.catalog.activeQueensByHive();
    expect(active.get(hive.id)?.color).toBe('yellow');
    expect(active.get(nucleus.id)?.color).toBe('green');
  });
});

describe('v0.12.0 · vinculació del color amb la reina activa', () => {
  it('trasllat entre ruscos i nuclis: el color segueix la reina i el repositori evita dues reines actives', async () => {
    const { catalog } = openDb(`test-${newUuid()}`);
    const apiary = await catalog.createApiary(apiaryInput({ name: 'Nord' }));
    const r1 = await catalog.createHive(hiveInput({ code: 'R-1', apiaryId: apiary.id }));
    const n1 = await catalog.createHive(hiveInput({ code: 'N-1', apiaryId: apiary.id, kind: 'nucleus' }));
    const blue = await catalog.createQueen(queenInput({ hiveId: r1.id, identifier: 'Blau-26', color: 'blue' }));

    const moved = await catalog.updateQueen(blue.id, { hiveId: n1.id }, blue.version);
    expect(await catalog.getActiveQueen(r1.id)).toBeNull();
    expect((await catalog.getActiveQueen(n1.id))?.color).toBe('blue');
    let map = await catalog.activeQueensByHive();
    expect(map.has(r1.id)).toBe(false);
    expect(map.get(n1.id)?.id).toBe(blue.id);

    // Una segona reina activa al nucli no és admesa: el color mai no pot ser ambigu.
    await expect(catalog.createQueen(queenInput({ hiveId: n1.id, color: 'red' }))).rejects.toThrow();

    // Retirada: deixa de ser activa i el nucli queda sense color.
    await catalog.updateQueen(blue.id, { status: 'dead' }, moved.version);
    map = await catalog.activeQueensByHive();
    expect(map.has(n1.id)).toBe(false);
    expect(await catalog.getActiveQueen(n1.id)).toBeNull();
    // Cap duplicat: una sola reina registrada.
    expect(await catalog.listQueens()).toHaveLength(1);
  });

  it('dades antigues sense color: la reina es manté i no es mostra cap color', async () => {
    const { database, catalog } = openDb(`test-${newUuid()}`);
    const hive = await catalog.createHive(hiveInput({ code: 'R-1' }));
    const queen = await catalog.createQueen(queenInput({ hiveId: hive.id, identifier: 'Antiga' }));
    // Simula un registre guardat amb la v0.11.0 (sense el camp `color`).
    await database.queens.update(queen.id, { color: undefined as never });
    const active = await catalog.getActiveQueen(hive.id);
    expect(active?.identifier).toBe('Antiga');
    expect(active?.color).toBe('none');
    expect((await catalog.activeQueensByHive()).get(hive.id)?.color).toBe('none');
    expect((await catalog.listQueens(hive.id))[0].color).toBe('none');
  });
});

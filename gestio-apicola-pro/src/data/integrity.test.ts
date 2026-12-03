import { afterEach, describe, expect, it } from 'vitest';
import { newUuid } from '../domain/ids';
import { checkIntegrity } from './integrity';
import { makeApiary, makeHarvest, makeHive, makeTreatment, makeWorker } from '../test/factories';
import { seed, setup } from '../test/helpers';

describe('checkIntegrity', () => {
  let current: ReturnType<typeof setup>;
  afterEach(async () => { await current.database.delete(); });
  const init = () => (current = setup());
  const codes = async () => (await checkIntegrity(current.database)).issues.map((i) => i.code);

  it('no troba problemes en dades creades pels repositoris i ho deixa al registre d\'operacions', async () => {
    const { database, repos } = init();
    await seed(repos);
    const report = await checkIntegrity(database);
    expect(report.issues).toEqual([]);
    expect(report.checked).toEqual({ apiaries: 1, hives: 1, changes: 3, queens: 0, treatments: 0, feedings: 0, harvests: 0, reproductions: 0, workers: 0, photos: 0 });
    expect((await database.operationLog.toArray()).map((o) => o.type)).toContain('integrity_check');
  });

  it('detecta tractaments amb rusc inexistent i collites sense apiari', async () => {
    const { database } = init();
    await database.treatments.add(makeTreatment({ hiveId: newUuid() }));
    await database.harvests.add(makeHarvest({ apiaryId: newUuid() }));
    const codes = await (await checkIntegrity(database)).issues.map((i) => i.code);
    expect(codes).toEqual(expect.arrayContaining(['orphan_field_record', 'missing_history']));
  });

  it('detecta ruscos sense apiari i registres sense historial', async () => {
    const { database } = init();
    await database.hives.add(makeHive({ apiaryId: newUuid() }));
    expect(await codes()).toEqual(expect.arrayContaining(['orphan_hive', 'missing_history']));
  });

  it('detecta registres no vàlids', async () => {
    const { database } = init();
    await database.apiaries.add(makeApiary({ name: '' }));
    expect(await codes()).toContain('invalid_record');
  });

  it('detecta una versió que no coincideix amb l\'historial', async () => {
    const { database, repos } = init();
    const { hive } = await seed(repos);
    await database.hives.update(hive.id, { version: 9 });
    expect(await codes()).toContain('stale_history');
  });

  it('detecta codis de rusc repetits', async () => {
    const { database } = init();
    await database.hives.bulkAdd([makeHive({ code: 'R-1' }), makeHive({ code: 'r-1' })]);
    expect(await codes()).toContain('duplicate_code');
  });

  it('detecta treballadors sense historial i apiaris amb un responsable inexistent (Fase 6)', async () => {
    const { database } = init();
    await database.workers.add(makeWorker());
    await database.apiaries.add(makeApiary({ responsibleWorkerId: '00000000-0000-4000-8000-000000000000' }));
    expect(await codes()).toEqual(expect.arrayContaining(['missing_history', 'orphan_field_record']));
  });

  it('no modifica mai les dades', async () => {
    const { database } = init();
    await database.hives.add(makeHive({ apiaryId: newUuid() }));
    const before = await database.hives.toArray();
    await checkIntegrity(database);
    expect(await database.hives.toArray()).toEqual(before);
  });
});

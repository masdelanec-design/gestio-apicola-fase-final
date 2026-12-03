import { afterEach, describe, expect, it } from 'vitest';
import { createHusbandryService } from './husbandryService';
import { apiaryInput, hiveInput, reproductionInput, setup, treatmentInput } from '../test/helpers';
import { ValidationError } from '../domain/errors';

describe('husbandryService (Fase 5.2)', () => {
  let current: ReturnType<typeof setup>;
  afterEach(async () => { await current.database.delete(); });

  const init = () => {
    const s = setup();
    const service = createHusbandryService(s.database, { deviceId: crypto.randomUUID(), actorId: null });
    current = s;
    return { ...s, service };
  };

  it('aplica el mateix tractament a tots els ruscos actius d\'un apiari, en una sola operació', async () => {
    const { database, repos, service } = init();
    const apiary = await repos.apiaries.create(apiaryInput({ name: 'Nord' }));
    await repos.hives.create(hiveInput({ code: 'A-1', apiaryId: apiary.id }));
    await repos.hives.create(hiveInput({ code: 'A-2', apiaryId: apiary.id }));
    await repos.hives.create(hiveInput({ code: 'A-3', apiaryId: apiary.id, status: 'dead' })); // no compta: no és actiu
    const { hiveId: _hive, ...treatment } = treatmentInput();
    void _hive;
    const created = await service.createTreatmentsForApiary(apiary.id, treatment);
    expect(created).toHaveLength(2);
    const treated = new Set((await database.treatments.toArray()).map((t) => t.hiveId));
    expect(treated).toEqual(new Set([created[0].hiveId, created[1].hiveId]));
    // Cada tractament té la seva entrada al registre de canvis.
    const entries = (await database.changeLog.toArray()).filter((c) => c.entity === 'treatment');
    expect(entries).toHaveLength(2);
    // I l'apiari sense ruscos actius es rebutja amb un missatge clar.
    const empty = await repos.apiaries.create(apiaryInput({ name: 'Buit' }));
    await expect(service.createTreatmentsForApiary(empty.id, treatment)).rejects.toThrow(/no té ruscos actius/);
  });

  it('si un tractament de l\'aplicació massiva és invàlid, no se\'n desa cap', async () => {
    const { database, repos, service } = init();
    const apiary = await repos.apiaries.create(apiaryInput({ name: 'Nord' }));
    await repos.hives.create(hiveInput({ code: 'A-1', apiaryId: apiary.id }));
    await repos.hives.create(hiveInput({ code: 'A-2', apiaryId: apiary.id }));
    const { hiveId: _hive, ...treatment } = treatmentInput({ product: '' });
    void _hive;
    await expect(service.createTreatmentsForApiary(apiary.id, treatment)).rejects.toBeInstanceOf(ValidationError);
    expect(await database.treatments.count()).toBe(0);
    expect(await database.changeLog.count()).toBe(3); // apiari + 2 ruscos
  });

  it('registra una divisió creant el nucli de destinació dins de la mateixa transacció', async () => {
    const { database, repos, service } = init();
    const apiary = await repos.apiaries.create(apiaryInput({ name: 'Nord' }));
    const source = await repos.hives.create(hiveInput({ code: 'R-1', apiaryId: apiary.id }));
    const { destinationHiveId, reproduction } = await service.registerDivision({
      sourceHiveId: source.id,
      performedOn: '2026-04-15',
      broodFrames: 3,
      queenNote: 'Cel·la madura',
      notes: 'Divisió de primavera',
      destination: { mode: 'new', code: 'N-1', kind: 'nucleus', apiaryId: apiary.id },
    });
    const nucli = await database.hives.get(destinationHiveId);
    expect(nucli).toMatchObject({ code: 'N-1', kind: 'nucleus', status: 'active', apiaryId: apiary.id, origin: 'Divisió del rusc R-1', registeredOn: '2026-04-15' });
    expect(reproduction).toMatchObject({ sourceHiveId: source.id, destinationHiveId, broodFrames: 3, queenNote: 'Cel·la madura' });
    expect(await database.reproductions.count()).toBe(1);

    // El nucli apareix al llistat i es pot promocionar a rusc conservant la identitat.
    expect((await service.listNuclei()).map((n) => n.code)).toEqual(['N-1']);
    const promoted = await service.promoteNucleus(destinationHiveId, nucli!.version);
    expect(promoted).toMatchObject({ id: destinationHiveId, kind: 'hive' });
    expect(await service.listNuclei()).toEqual([]);
  });

  it('si la divisió no es pot registrar, tampoc es crea el rusc nou', async () => {
    const { database, repos, service } = init();
    const apiary = await repos.apiaries.create(apiaryInput({ name: 'Nord' }));
    const source = await repos.hives.create(hiveInput({ code: 'R-1', apiaryId: apiary.id }));
    await repos.hives.create(hiveInput({ code: 'N-1', apiaryId: apiary.id })); // ja existeix: el codi xocarà
    await expect(service.registerDivision({
      sourceHiveId: source.id,
      performedOn: '2026-04-15',
      broodFrames: 2,
      queenNote: '',
      notes: '',
      destination: { mode: 'new', code: 'N-1', kind: 'nucleus', apiaryId: apiary.id },
    })).rejects.toThrow(/Ja existeix un rusc amb el codi «N-1»/);
    expect(await database.hives.count()).toBe(2); // R-1 i l'N-1 preexistent: cap rusc nou ha quedat desat
    expect(await database.reproductions.count()).toBe(0);
  });

  it('resumeix els totals collits per producte i unitat', async () => {
    const { repos, service } = init();
    const apiary = await repos.apiaries.create(apiaryInput({ name: 'Nord' }));
    const other = await repos.apiaries.create(apiaryInput({ name: 'Sud' }));
    await repos.harvests.create({ apiaryId: apiary.id, product: 'honey', quantity: 120, unit: 'kg', harvestedOn: '2026-06-15', notes: '' });
    await repos.harvests.create({ apiaryId: apiary.id, product: 'wax', quantity: 3, unit: 'kg', harvestedOn: '2026-06-15', notes: '' });
    await repos.harvests.create({ apiaryId: apiary.id, product: 'honey', quantity: 5, unit: 'kg', harvestedOn: '2026-07-01', notes: '' });
    await repos.harvests.create({ apiaryId: other.id, product: 'honey', quantity: 90, unit: 'kg', harvestedOn: '2026-07-01', notes: '' });
    expect(await service.harvestTotals(apiary.id)).toEqual([
      { product: 'honey', unit: 'kg', quantity: 125 },
      { product: 'wax', unit: 'kg', quantity: 3 },
    ]);
    expect(await service.harvestTotals()).toContainEqual({ product: 'honey', unit: 'kg', quantity: 215 });
  });

  it('les divisions es llisten per rusc participant (origen o destinació)', async () => {
    const { database, repos, service } = init();
    const apiary = await repos.apiaries.create(apiaryInput({ name: 'Nord' }));
    const a = await repos.hives.create(hiveInput({ code: 'A-1', apiaryId: apiary.id }));
    const b = await repos.hives.create(hiveInput({ code: 'A-2', apiaryId: apiary.id }));
    const c = await repos.hives.create(hiveInput({ code: 'A-3', apiaryId: apiary.id }));
    await repos.reproductions.create(reproductionInput({ sourceHiveId: a.id, destinationHiveId: b.id }));
    await repos.reproductions.create(reproductionInput({ sourceHiveId: c.id, destinationHiveId: a.id }));
    expect(await service.listReproductions(a.id)).toHaveLength(2);
    expect(await service.listReproductions(b.id)).toHaveLength(1);
    expect(await service.listReproductions()).toHaveLength(2);
    // L'eliminació lògica treu el registre del llistat però el conserva.
    const division = (await database.reproductions.toArray())[0];
    await service.removeReproduction(division.id, division.version);
    expect(await service.listReproductions()).toHaveLength(1);
    expect(await database.reproductions.count()).toBe(2);
  });
});

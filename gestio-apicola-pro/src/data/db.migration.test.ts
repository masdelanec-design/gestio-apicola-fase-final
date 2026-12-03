import Dexie from 'dexie';
import { afterEach, describe, expect, it } from 'vitest';
import { ApiariDatabase } from './db';
import { makeApiary, makeHive } from '../test/factories';

const omit = <T extends object>(obj: T, keys: string[]) =>
  Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));

const V1 = {
  meta: 'key',
  apiaries: 'id, name, updatedAt, deletedAt',
  hives: 'id, apiaryId, kind, strength, updatedAt, deletedAt',
  changeLog: 'id, at, originDeviceId, [entity+entityId]',
};

describe('migracions de la base de dades', () => {
  let name = '';
  afterEach(async () => { await Dexie.delete(name); });

  it('v1 → v5: conserva les dades de la Fase 1 i les completa amb els valors per defecte', async () => {
    name = `test-${crypto.randomUUID()}`;
    const old = new Dexie(name);
    old.version(1).stores(V1);
    await old.table('apiaries').add(omit(makeApiary({ name: 'Antic', createdAt: '2026-03-05T10:00:00.000Z' }), ['version', 'manager', 'responsibleWorkerId', 'registeredOn']));
    await old.table('hives').add(omit(makeHive({ code: 'R-7' }), ['version', 'status', 'origin', 'qrCode', 'registeredOn']));
    await old.table('meta').put({ key: 'deviceId', value: 'dispositiu-antic' });
    old.close();

    const database = new ApiariDatabase(name);
    await database.open();
    expect(database.verno).toBe(9);
    expect((await database.apiaries.toArray())[0]).toMatchObject({ name: 'Antic', version: 1, manager: '', responsibleWorkerId: null, registeredOn: '2026-03-05' });
    expect((await database.hives.toArray())[0]).toMatchObject({ code: 'R-7', version: 1, status: 'active', origin: '', qrCode: null });
    expect((await database.meta.get('deviceId'))?.value).toBe('dispositiu-antic');
    expect(await database.inspections.count()).toBe(0);
    expect(await database.incidents.count()).toBe(0);
    expect(await database.queens.count()).toBe(0);
    expect(await database.treatments.count()).toBe(0);
    expect(await database.feedings.count()).toBe(0);
    expect(await database.harvests.count()).toBe(0);
    expect(await database.reproductions.count()).toBe(0);
    expect(await database.workers.count()).toBe(0);
    expect(await database.photos.count()).toBe(0);
    const details = (await database.operationLog.toArray()).map((o) => o.details);
    expect(details).toEqual(expect.arrayContaining([{ from: 1, to: 2 }, { from: 2, to: 3 }, { from: 3, to: 4 }, { from: 4, to: 5 }, { from: 5, to: 6 }, { from: 6, to: 7 }, { from: 7, to: 8 }, { from: 8, to: 9 }]));
    database.close();
  });

  it('v2 → v6: completa els registres existents i ho deixa al registre d\'operacions', async () => {
    name = `test-${crypto.randomUUID()}`;
    const old = new Dexie(name);
    old.version(1).stores(V1);
    old.version(2).stores({ operationLog: 'id, at, type', snapshots: 'id, createdAt' });
    await old.table('hives').add(omit(makeHive({ code: 'R-2', createdAt: '2026-02-01T08:00:00.000Z' }), ['status', 'origin', 'qrCode', 'registeredOn']));
    old.close();

    const database = new ApiariDatabase(name);
    await database.open();
    expect((await database.hives.toArray())[0]).toMatchObject({ code: 'R-2', status: 'active', registeredOn: '2026-02-01' });
    const log = await database.operationLog.toArray();
    expect(log).toHaveLength(7);
    expect(log.map(x => x.details)).toEqual(expect.arrayContaining([{ from: 2, to: 3 }, { from: 3, to: 4 }, { from: 4, to: 5 }, { from: 5, to: 6 }, { from: 6, to: 7 }, { from: 7, to: 8 }, { from: 8, to: 9 }]));
    database.close();
  });

  it('v6 → v7: afegeix les taules de la Fase 5.2 sense tocar les dades existents', async () => {
    name = `test-${crypto.randomUUID()}`;
    const old = new Dexie(name);
    old.version(1).stores(V1);
    old.version(2).stores({ operationLog: 'id, at, type', snapshots: 'id, createdAt' });
    old.version(3).stores({ hives: 'id, apiaryId, code, kind, strength, status, updatedAt, deletedAt' });
    old.version(4).stores({
      inspections: 'id, hiveId, inspectedAt, strength, broodStatus, updatedAt, deletedAt, [hiveId+inspectedAt]',
      incidents: 'id, hiveId, occurredAt, type, severity, status, updatedAt, deletedAt, [hiveId+occurredAt], [status+occurredAt]',
    });
    old.version(5).stores({
      inspections: 'id, apiaryId, inspectedAt, updatedAt, deletedAt, [apiaryId+inspectedAt]',
      incidents: 'id, apiaryId, occurredAt, type, severity, status, updatedAt, deletedAt, [apiaryId+occurredAt], [status+occurredAt]',
    });
    old.version(6).stores({ queens: 'id, hiveId, introducedOn, status, updatedAt, deletedAt, [hiveId+introducedOn], [hiveId+status]' });
    const apiary = makeApiary();
    const hive = makeHive({ apiaryId: apiary.id, code: 'R-6' });
    const base = { id: crypto.randomUUID(), createdAt: '2026-09-01T10:00:00.000Z', updatedAt: '2026-09-01T10:00:00.000Z', createdBy: null, updatedBy: null, originDeviceId: 'old-device', version: 1, deletedAt: null };
    await old.table('apiaries').add(apiary);
    await old.table('hives').add(hive);
    await old.table('queens').add({ ...base, hiveId: hive.id, identifier: 'Blau-26', introducedOn: '2026-09-01', origin: 'Cria pròpia', geneticLine: 'Buckfast', layingQuality: 'good', status: 'active', notes: '' });
    old.close();

    const database = new ApiariDatabase(name);
    await database.open();
    expect(database.verno).toBe(9);
    expect((await database.queens.toArray())[0]).toMatchObject({ identifier: 'Blau-26', hiveId: hive.id, status: 'active' });
    expect((await database.hives.toArray())[0]).toMatchObject({ code: 'R-6', apiaryId: apiary.id });
    for (const table of ['treatments', 'feedings', 'harvests', 'reproductions', 'workers', 'photos'] as const) {
      expect(await database[table].count()).toBe(0);
    }
    const summaries = (await database.operationLog.toArray()).map((o) => o.summary);
    expect(summaries).toContain('Base de dades actualitzada a v7 (tractaments, alimentació, reproducció i collites).');
    expect(summaries).toContain('Base de dades actualitzada a v8 (treballadors i permisos).');
    expect(summaries).toContain('Base de dades actualitzada a v9 (fotografies).');
    database.close();
  });

  it('v7 → v8: afegeix treballadors i l\'enllaç de responsable sense tocar les dades existents', async () => {
    name = `test-${crypto.randomUUID()}`;
    const old = new Dexie(name);
    old.version(1).stores(V1);
    old.version(2).stores({ operationLog: 'id, at, type', snapshots: 'id, createdAt' });
    old.version(3).stores({ hives: 'id, apiaryId, code, kind, strength, status, updatedAt, deletedAt' });
    old.version(4).stores({
      inspections: 'id, hiveId, inspectedAt, strength, broodStatus, updatedAt, deletedAt, [hiveId+inspectedAt]',
      incidents: 'id, hiveId, occurredAt, type, severity, status, updatedAt, deletedAt, [hiveId+occurredAt], [status+occurredAt]',
    });
    old.version(5).stores({
      inspections: 'id, apiaryId, inspectedAt, updatedAt, deletedAt, [apiaryId+inspectedAt]',
      incidents: 'id, apiaryId, occurredAt, type, severity, status, updatedAt, deletedAt, [apiaryId+occurredAt], [status+occurredAt]',
    });
    old.version(6).stores({ queens: 'id, hiveId, introducedOn, status, updatedAt, deletedAt, [hiveId+introducedOn], [hiveId+status]' });
    old.version(7).stores({
      treatments: 'id, hiveId, appliedOn, target, updatedAt, deletedAt, [hiveId+appliedOn]',
      feedings: 'id, hiveId, fedOn, kind, updatedAt, deletedAt, [hiveId+fedOn]',
      harvests: 'id, apiaryId, harvestedOn, product, updatedAt, deletedAt, [apiaryId+harvestedOn]',
      reproductions: 'id, sourceHiveId, destinationHiveId, performedOn, updatedAt, deletedAt, [sourceHiveId+performedOn], [destinationHiveId+performedOn]',
    });
    const apiary = makeApiary({ name: 'Nord', manager: 'Responsable antiga' });
    const { responsibleWorkerId, ...apiaryV7 } = apiary;
    await old.table('apiaries').add(apiaryV7);
    old.close();

    const database = new ApiariDatabase(name);
    await database.open();
    expect(database.verno).toBe(9);
    expect((await database.apiaries.toArray())[0]).toMatchObject({ name: 'Nord', manager: 'Responsable antiga', responsibleWorkerId: null });
    expect(await database.workers.count()).toBe(0);
    expect(await database.photos.count()).toBe(0);
    const summaries = (await database.operationLog.toArray()).map((o) => o.summary);
    expect(summaries).toContain('Base de dades actualitzada a v8 (treballadors i permisos).');
    database.close();
  });

  it('v8 → v9: afegeix la taula de fotografies sense tocar cap altra dada', async () => {
    name = `test-${crypto.randomUUID()}`;
    const old = new Dexie(name);
    old.version(1).stores(V1);
    old.version(2).stores({ operationLog: 'id, at, type', snapshots: 'id, createdAt' });
    old.version(3).stores({ hives: 'id, apiaryId, code, kind, strength, status, updatedAt, deletedAt' });
    old.version(4).stores({
      inspections: 'id, hiveId, inspectedAt, strength, broodStatus, updatedAt, deletedAt, [hiveId+inspectedAt]',
      incidents: 'id, hiveId, occurredAt, type, severity, status, updatedAt, deletedAt, [hiveId+occurredAt], [status+occurredAt]',
    });
    old.version(5).stores({
      inspections: 'id, apiaryId, inspectedAt, updatedAt, deletedAt, [apiaryId+inspectedAt]',
      incidents: 'id, apiaryId, occurredAt, type, severity, status, updatedAt, deletedAt, [apiaryId+occurredAt], [status+occurredAt]',
    });
    old.version(6).stores({ queens: 'id, hiveId, introducedOn, status, updatedAt, deletedAt, [hiveId+introducedOn], [hiveId+status]' });
    old.version(7).stores({
      treatments: 'id, hiveId, appliedOn, target, updatedAt, deletedAt, [hiveId+appliedOn]',
      feedings: 'id, hiveId, fedOn, kind, updatedAt, deletedAt, [hiveId+fedOn]',
      harvests: 'id, apiaryId, harvestedOn, product, updatedAt, deletedAt, [apiaryId+harvestedOn]',
      reproductions: 'id, sourceHiveId, destinationHiveId, performedOn, updatedAt, deletedAt, [sourceHiveId+performedOn], [destinationHiveId+performedOn]',
    });
    old.version(8).stores({
      workers: 'id, name, role, active, updatedAt, deletedAt',
      changeLog: 'id, at, originDeviceId, authorId, [entity+entityId]',
    });
    const apiary = makeApiary({ name: 'Estable' });
    await old.table('apiaries').add(apiary);
    old.close();

    const database = new ApiariDatabase(name);
    await database.open();
    expect(database.verno).toBe(9);
    expect(await database.photos.count()).toBe(0);
    expect((await database.apiaries.toArray())[0]).toMatchObject({ name: 'Estable', responsibleWorkerId: null });
    const summaries = (await database.operationLog.toArray()).map((o) => o.summary);
    expect(summaries).toContain('Base de dades actualitzada a v9 (fotografies).');
    database.close();
  });
  it('v4 → v6: converteix les revisions i incidències de rusc en registres generals de l’apiari', async () => {
    name = `test-${crypto.randomUUID()}`;
    const old = new Dexie(name);
    old.version(1).stores(V1);
    old.version(2).stores({ operationLog: 'id, at, type', snapshots: 'id, createdAt' });
    old.version(3).stores({ hives: 'id, apiaryId, code, kind, strength, status, updatedAt, deletedAt' });
    old.version(4).stores({
      inspections: 'id, hiveId, inspectedAt, strength, broodStatus, updatedAt, deletedAt, [hiveId+inspectedAt]',
      incidents: 'id, hiveId, occurredAt, type, severity, status, updatedAt, deletedAt, [hiveId+occurredAt], [status+occurredAt]',
    });
    const apiary = makeApiary();
    const hive = makeHive({ apiaryId: apiary.id, code: 'R-9' });
    await old.table('apiaries').add(apiary);
    await old.table('hives').add(hive);
    const base = { id: crypto.randomUUID(), createdAt: '2026-05-01T10:00:00.000Z', updatedAt: '2026-05-01T10:00:00.000Z', createdBy: null, updatedBy: null, originDeviceId: 'old-device', version: 1, deletedAt: null };
    await old.table('inspections').add({ ...base, hiveId: hive.id, inspectedAt: '2026-05-01T10:00:00.000Z', strength: 'strong', broodStatus: 'good', eggsPresent: true, queenSeen: true, honeyStores: 2, pollenStores: 1, broodScratch: true, notes: 'Nota antiga', nextVisitOn: null });
    await old.table('incidents').add({ ...base, hiveId: hive.id, occurredAt: '2026-05-01T10:00:00.000Z', type: 'queenless', severity: 'high', status: 'open', statusHistory: [{ status: 'open', at: '2026-05-01T10:00:00.000Z' }], title: 'Incidència antiga', description: 'Descripció', actionTaken: '', resolvedAt: null });
    old.close();

    const database = new ApiariDatabase(name);
    await database.open();
    expect(await database.inspections.toArray()).toEqual([expect.objectContaining({ apiaryId: apiary.id, workPerformed: '', observations: expect.stringContaining('Nota antiga') })]);
    expect(await database.incidents.toArray()).toEqual([expect.objectContaining({ apiaryId: apiary.id, type: 'other', description: expect.stringContaining('queenless') })]);
    expect((await database.inspections.toArray())[0]).not.toHaveProperty('hiveId');
    database.close();
  });

});

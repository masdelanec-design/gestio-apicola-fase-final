import { afterEach, describe, expect, it } from 'vitest';
import { BackupError } from '../domain/errors';
import { newUuid } from '../domain/ids';
import { createBackup, listSnapshots, makeBackupFile, MAX_SNAPSHOTS, parseBackup, readData, restoreBackup, snapshotAsBackup, type BackupData } from './backup';
import { newTestDb, seed, setup, treatmentInput, harvestInput, photoInput } from '../test/helpers';
import { makeApiary, makeHive } from '../test/factories';
import type { ApiariDatabase } from './db';

const info = { deviceId: newUuid(), appVersion: 'test' };
const created: ApiariDatabase[] = [];
const track = <T extends { database: ApiariDatabase }>(s: T): T => { created.push(s.database); return s; };
afterEach(async () => { await Promise.all(created.splice(0).map((d) => d.delete())); });

describe('còpia de seguretat', () => {
  it('fa un viatge d\'anada i tornada complet cap a una altra base de dades', async () => {
    const a = track(setup());
    const { hive, apiary } = await seed(a.repos);
    await a.repos.queens.create({
      hiveId: hive.id, identifier: 'Blau-26', introducedOn: '2026-04-10', origin: 'Cria pròpia',
      geneticLine: 'Buckfast', layingQuality: 'good', status: 'active', notes: '', color: 'none',
    });
    await a.repos.treatments.create(treatmentInput({ hiveId: hive.id }));
    await a.repos.harvests.create(harvestInput({ apiaryId: apiary.id }));
    const treballador = await a.repos.workers.create({ name: 'Marc Puig', phone: '600123456', role: 'manager', active: true, notes: '' });
    await a.repos.apiaries.update(apiary.id, { responsibleWorkerId: treballador.id, manager: treballador.name });
    const backup = await createBackup(a.database, info);
    expect(backup.counts).toEqual({ apiaries: 1, hives: 1, changeLog: 8, inspections: 0, incidents: 0, queens: 1, treatments: 1, feedings: 0, harvests: 1, reproductions: 0, workers: 1, photos: 0 });

    const parsed = await parseBackup(JSON.stringify(backup), a.database.verno);
    const b = newTestDb(); created.push(b);
    await restoreBackup(b, parsed);
    expect(await readData(b)).toEqual(await readData(a.database));
    expect((await b.apiaries.toArray())[0]).toMatchObject({ responsibleWorkerId: treballador.id, manager: 'Marc Puig' });
  });

  it('v0.12.0: el color de la reina viatja dins la còpia i una còpia de la v0.11.0 (sense color) es restaura igual', async () => {
    const a = track(setup());
    const { hive } = await seed(a.repos);
    await a.repos.queens.create({
      hiveId: hive.id, identifier: 'Blau-26', introducedOn: '2026-04-10', origin: 'Cria pròpia',
      geneticLine: 'Buckfast', layingQuality: 'good', status: 'active', notes: '', color: 'blue',
    });
    const backup = await createBackup(a.database, info);
    const b = newTestDb(); created.push(b);
    await restoreBackup(b, await parseBackup(JSON.stringify(backup), a.database.verno));
    expect((await b.queens.toArray())[0]).toMatchObject({ identifier: 'Blau-26', color: 'blue' });

    // Còpia feta amb la v0.11.0: les reines no porten el camp `color`.
    const oldData = { ...backup.data, queens: (backup.data.queens as Record<string, unknown>[]).map(({ color: _color, ...rest }) => rest) };
    const file = await makeBackupFile(oldData as unknown as BackupData, { ...info, appVersion: '0.11.0', schemaVersion: a.database.verno });
    const c = newTestDb(); created.push(c);
    await restoreBackup(c, await parseBackup(JSON.stringify(file), a.database.verno));
    const restored = (await c.queens.toArray())[0];
    expect(restored.identifier).toBe('Blau-26');
    expect(restored.color).toBeUndefined(); // no es modifica la dada; la lectura la tracta com a «sense color»
  });

  it('una fotografia viatja dins la còpia i torna com a Blob exactament igual (Fase 8)', async () => {
    const a = track(setup());
    const { hive } = await seed(a.repos);
    const photo = await a.repos.photos.create(photoInput({ targetId: hive.id, notes: 'fons amb cria' }));

    const backup = await createBackup(a.database, info);
    expect(backup.counts.photos).toBe(1);
    // Al fitxer viatja serialitzada (base64), no com a Blob.
    expect((backup.data.photos[0] as { data: string }).data).toEqual(expect.any(String));

    const parsed = await parseBackup(JSON.stringify(backup), a.database.verno);
    const b = newTestDb(); created.push(b);
    await restoreBackup(b, parsed);
    expect(await b.photos.count()).toBe(1);
    const restored = (await b.photos.toArray())[0];
    expect(restored.id).toBe(photo.id);
    expect(restored).toMatchObject({ kind: 'hive', targetId: hive.id, notes: 'fons amb cria', mimeType: 'image/jpeg', width: 640, height: 480, sizeBytes: photo.blob.size, version: photo.version });
    expect(restored.blob).toBeInstanceOf(Blob);
    expect(new Uint8Array(await restored.blob.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));
    // La foto eliminada (paperera) també hi va: la còpia és tot l'estat.
    expect(restored.deletedAt).toBeNull();
  });

  it('una còpia anterior a v9 (sense taula de fotografies) s\'importa amb la taula buida', async () => {
    const a = track(setup());
    const { hive } = await seed(a.repos);
    await a.repos.photos.create(photoInput({ targetId: hive.id }));
    const backup = await createBackup(a.database, info);
    const oldData = { ...backup.data } as Record<string, unknown[]>;
    delete oldData.photos;
    const file = await makeBackupFile(oldData as unknown as BackupData, { ...info, schemaVersion: 8 });

    const parsed = await parseBackup(JSON.stringify(file), a.database.verno);
    expect(parsed.counts.photos).toBe(0);
    expect(parsed.data.photos).toEqual([]);
    const b = newTestDb(); created.push(b);
    await restoreBackup(b, parsed);
    expect(await b.photos.count()).toBe(0);
    expect(await b.hives.count()).toBe(1);
  });

  it('importa una còpia de l\'esquema 6 (Fase 5.1) amb les taules de la Fase 5.2 buides', async () => {
    const a = track(setup());
    const { hive } = await seed(a.repos);
    const backup = await createBackup(a.database, info);
    const oldData = { ...backup.data } as Record<string, unknown[]>;
    delete oldData.treatments; delete oldData.feedings; delete oldData.harvests; delete oldData.reproductions; delete oldData.workers;
    const file = await makeBackupFile(oldData as unknown as BackupData, { ...info, schemaVersion: 6 });
    const parsed = await parseBackup(JSON.stringify(file), 7);
    expect(parsed.counts.treatments).toBe(0);
    expect(parsed.counts.feedings).toBe(0);
    expect(parsed.counts.harvests).toBe(0);
    expect(parsed.counts.reproductions).toBe(0);
    expect(parsed.counts.workers).toBe(0);
    await restoreBackup(a.database, parsed);
    expect(await a.database.treatments.count()).toBe(0);
    expect(await a.database.workers.count()).toBe(0);
    // Els apiaris importats queden amb l'enllaç de responsable definit (buit si no n'hi havia).
    expect((await a.database.apiaries.toArray())[0]).toMatchObject({ responsibleWorkerId: null });
    expect((await a.database.hives.toArray())[0]).toMatchObject({ code: hive.code });
  });

  it('importa una còpia de l\'esquema 7 amb la taula de treballadors buida i completa l\'enllaç del responsable', async () => {
    const a = track(setup());
    const { apiary } = await seed(a.repos);
    const backup = await createBackup(a.database, info);
    const oldData = { ...backup.data } as Record<string, unknown[]>;
    delete oldData.workers;
    const oldApiaries = (oldData.apiaries as Array<Record<string, unknown>>).map(({ responsibleWorkerId: link, ...rest }) => rest);
    const file = await makeBackupFile({ ...oldData, apiaries: oldApiaries } as unknown as BackupData, { ...info, schemaVersion: 7 });
    const parsed = await parseBackup(JSON.stringify(file), 8);
    expect(parsed.counts.workers).toBe(0);
    expect(parsed.data.apiaries[0]).toMatchObject({ id: apiary.id, responsibleWorkerId: null });
    await restoreBackup(a.database, parsed);
    expect((await a.database.apiaries.toArray())[0]).toMatchObject({ responsibleWorkerId: null });
  });

  it('detecta una còpia modificada o malmesa', async () => {
    const a = track(setup());
    await seed(a.repos);
    const text = JSON.stringify(await createBackup(a.database, info)).replace('R-1', 'R-9');
    await expect(parseBackup(text, a.database.verno)).rejects.toThrow(/suma de verificació/);
  });

  it('rebutja fitxers que no són còpies o que són d\'una versió més nova', async () => {
    await expect(parseBackup('això no és json', 3)).rejects.toBeInstanceOf(BackupError);
    await expect(parseBackup('{"format":"altre"}', 3)).rejects.toThrow(/no és una còpia/);
    const a = track(setup());
    const backup = await createBackup(a.database, info);
    await expect(parseBackup(JSON.stringify({ ...backup, schemaVersion: 99 }), 3)).rejects.toThrow(/més nova/);
    await expect(parseBackup(JSON.stringify({ ...backup, formatVersion: 99 }), 3)).rejects.toThrow(/més nova/);
  });

  it('rebutja registres no vàlids encara que la suma de verificació sigui correcta', async () => {
    const data: BackupData = { apiaries: [], hives: [{ ...makeHive(), strength: 'super' }], changeLog: [], inspections: [], incidents: [], queens: [], treatments: [], feedings: [], harvests: [], reproductions: [], workers: [], photos: [] };
    const file = await makeBackupFile(data, { ...info, schemaVersion: 3 });
    const error = await parseBackup(JSON.stringify(file), 3).catch((e) => e);
    expect(error).toBeInstanceOf(BackupError);
    expect(error.details.join(' ')).toMatch(/força/);
  });

  it('una restauració que falla no canvia res i queda registrada', async () => {
    const a = track(setup());
    await seed(a.repos);
    const before = await readData(a.database);
    const dup = makeApiary();
    const broken = await makeBackupFile({ apiaries: [dup, dup], hives: [], changeLog: [], inspections: [], incidents: [], queens: [], treatments: [], feedings: [], harvests: [], reproductions: [], workers: [], photos: [] }, { ...info, schemaVersion: 3 });
    await expect(restoreBackup(a.database, broken)).rejects.toBeInstanceOf(BackupError);
    expect(await readData(a.database)).toEqual(before);
    const types = (await a.database.operationLog.toArray()).map((o) => o.type);
    expect(types).toContain('backup_restore_failed');
    expect(await a.database.snapshots.count()).toBe(0);
  });

  it('abans de restaurar desa una còpia automàtica de l\'estat actual, que es pot recuperar', async () => {
    const a = track(setup());
    const { apiary } = await seed(a.repos);
    const original = await readData(a.database);
    const empty = await makeBackupFile({ apiaries: [], hives: [], changeLog: [], inspections: [], incidents: [], queens: [], treatments: [], feedings: [], harvests: [], reproductions: [], workers: [], photos: [] }, { ...info, schemaVersion: 3 });
    await restoreBackup(a.database, empty);
    expect((await readData(a.database)).apiaries).toHaveLength(0);

    const snapshots = await listSnapshots(a.database);
    expect(snapshots).toHaveLength(1);
    expect(snapshots[0].counts.apiaries).toBe(1);
    await restoreBackup(a.database, await snapshotAsBackup(a.database, snapshots[0].id, info));
    expect(await readData(a.database)).toEqual(original);
    expect((await a.repos.apiaries.get(apiary.id))?.name).toBe('Apiari Nord');
    expect((await a.database.operationLog.toArray()).filter((o) => o.type === 'backup_restored')).toHaveLength(2);
  });

  it(`només conserva les últimes ${MAX_SNAPSHOTS} còpies automàtiques`, async () => {
    const a = track(setup());
    await seed(a.repos);
    const same = await createBackup(a.database, info);
    for (let i = 0; i < MAX_SNAPSHOTS + 2; i++) await restoreBackup(a.database, same);
    expect(await a.database.snapshots.count()).toBe(MAX_SNAPSHOTS);
  });

  it('no desa còpia automàtica si no hi ha dades a substituir', async () => {
    const a = track(setup());
    const b = track(setup());
    await seed(b.repos);
    await restoreBackup(a.database, await createBackup(b.database, info));
    expect(await a.database.snapshots.count()).toBe(0);
  });
});

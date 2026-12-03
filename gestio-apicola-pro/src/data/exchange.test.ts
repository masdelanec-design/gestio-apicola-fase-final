import { afterEach, describe, expect, it } from 'vitest';
import { BackupError } from '../domain/errors';
import { newUuid } from '../domain/ids';
import { EncryptionError } from '../platform/encryption';
import { isZip, makeZip, readZip } from '../platform/zip';
import { createFieldService } from '../services/fieldService';
import { makeHive } from '../test/factories';
import { newTestDb, setup, apiaryInput, hiveInput, seed, treatmentInput, photoInput } from '../test/helpers';
import { createBackup, makeBackupFile, packBackupZip, readData, type BackupData } from './backup';
import type { ApiariDatabase } from './db';
import { buildExchange, getLastExchangeAt, inspectExchangeFile, loadExchangeFile, mergeIntoDatabase } from './exchange';

const info = { deviceId: newUuid(), appVersion: 'test' };
const zeros = { apiaries: 0, hives: 0, changeLog: 0, inspections: 0, incidents: 0, queens: 0, treatments: 0, feedings: 0, harvests: 0, reproductions: 0, workers: 0, photos: 0 };
const emptyData = (): BackupData => ({ apiaries: [], hives: [], changeLog: [], inspections: [], incidents: [], queens: [], treatments: [], feedings: [], harvests: [], reproductions: [], workers: [], photos: [] });
const wait = (ms = 5) => new Promise((resolve) => setTimeout(resolve, ms));

const created: ApiariDatabase[] = [];
const track = <T extends { database: ApiariDatabase }>(s: T): T => { created.push(s.database); return s; };
afterEach(async () => { await Promise.all(created.splice(0).map((d) => d.delete())); });

describe('intercanvi complet (Fase 7)', () => {
  it('un fitxer complet porta un dispositiu buit a tenir exactament les mateixes dades', async () => {
    const a = track(setup());
    const { hive, apiary } = await seed(a.repos);
    await a.repos.queens.create({ hiveId: hive.id, identifier: 'Blau-26', introducedOn: '2026-04-10', origin: 'Cria pròpia', geneticLine: 'Buckfast', layingQuality: 'good', status: 'active', notes: '', color: 'none' });
    const marc = await a.repos.workers.create({ name: 'Marc Puig', phone: '600123456', role: 'manager', active: true, notes: '' });
    await a.repos.apiaries.update(apiary.id, { responsibleWorkerId: marc.id, manager: marc.name });
    await createFieldService(a.database, { deviceId: info.deviceId, actorId: null }).addInspection({
      apiaryId: apiary.id, inspectedAt: '2026-11-28T09:00:00.000Z', workPerformed: 'Revisió general', observations: '', nextVisitOn: null,
    });

    const file = await buildExchange(a.database, info, 'full');
    expect(isZip(file.bytes)).toBe(true);
    expect(file.filename).toMatch(/^gestio-apicola-intercanvi-complet-\d{4}-\d{2}-\d{2}-\d{2}-\d{2}\.zip$/);
    expect(file.manifest).toMatchObject({ format: 'gestio-apicola-exchange', kind: 'full', encrypted: false, deviceId: info.deviceId });
    expect(file.manifest.counts.apiaries).toBe(1);
    expect(file.manifest.counts.inspections).toBe(1);

    const b = newTestDb(); created.push(b);
    const { backup } = await loadExchangeFile(file.bytes, b.verno);
    const report = await mergeIntoDatabase(b, backup);
    expect(await readData(b)).toEqual(await readData(a.database));
    expect(report.applied).toEqual({ ...backup.counts, changeLog: 0 });
    expect(report.changesAdded).toBe(backup.data.changeLog.length);
    expect(report.keptLocal).toEqual(zeros);
    expect(report.conflicts).toEqual([]);
  });

  it('una fotografia viatja en un fitxer d\'intercanvi i arriba com a Blob igual (Fase 8)', async () => {
    const a = track(setup());
    const { hive } = await seed(a.repos);
    const photo = await a.repos.photos.create(photoInput({ targetId: hive.id, notes: 'fons amb cria' }));

    const file = await buildExchange(a.database, info, 'full');
    expect(file.manifest.counts.photos).toBe(1);

    const b = newTestDb(); created.push(b);
    const { backup } = await loadExchangeFile(file.bytes, b.verno);
    const report = await mergeIntoDatabase(b, backup);
    expect(report.applied.photos).toBe(1);
    expect(await b.photos.count()).toBe(1);
    const arrived = (await b.photos.toArray())[0];
    expect(arrived).toMatchObject({ id: photo.id, kind: 'hive', targetId: hive.id, notes: 'fons amb cria', mimeType: 'image/jpeg', sizeBytes: photo.blob.size });
    expect(arrived.blob).toBeInstanceOf(Blob);
    expect(new Uint8Array(await arrived.blob.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));
  });

  it('combinar no esborra res: les dades pròpies del dispositiu que rep es conserven', async () => {
    const a = track(setup());
    await seed(a.repos);
    const b = track(setup());
    const sud = await b.repos.apiaries.create(apiaryInput({ name: 'Apiari Sud' }));

    const file = await buildExchange(a.database, info, 'full');
    const { backup } = await loadExchangeFile(file.bytes, b.database.verno);
    const report = await mergeIntoDatabase(b.database, backup);
    expect(report.applied.apiaries).toBe(1);
    expect((await b.repos.apiaries.list()).map((x) => x.name).sort()).toEqual(['Apiari Nord', 'Apiari Sud']);
    expect((await b.repos.apiaries.get(sud.id))?.name).toBe('Apiari Sud');
  });

  it('importar el mateix fitxer dues vegades no canvia ni duplica res', async () => {
    const a = track(setup());
    await seed(a.repos);
    const file = await buildExchange(a.database, info, 'full');
    const b = newTestDb(); created.push(b);
    const { backup } = await loadExchangeFile(file.bytes, b.verno);
    await mergeIntoDatabase(b, backup);
    const afterFirst = await readData(b);

    const again = await mergeIntoDatabase(b, backup);
    expect(again.applied).toEqual(zeros);
    expect(again.unchanged.apiaries).toBe(1);
    expect(again.unchanged.hives).toBe(1);
    expect(again.changesAdded).toBe(0);
    expect(await readData(b)).toEqual(afterFirst);
  });

  it('si el registre local és més nou, es conserva el local (versions, mai rellotges)', async () => {
    const a = track(setup());
    const { apiary } = await seed(a.repos);
    const full = await buildExchange(a.database, info, 'full');
    const b = track(setup());
    await mergeIntoDatabase(b.database, (await loadExchangeFile(full.bytes, b.database.verno)).backup);
    await wait();
    await b.repos.apiaries.update(apiary.id, { name: 'Apiari Nord revisat' }); // v2 local

    const apiaryRow = await a.repos.apiaries.get(apiary.id); // v1: més vell que el local
    const stale = await makeBackupFile({ ...emptyData(), apiaries: [apiaryRow as never], changeLog: [] }, { ...info, schemaVersion: 8 });
    const report = await mergeIntoDatabase(b.database, stale);
    expect(report.keptLocal.apiaries).toBe(1);
    expect(report.applied.apiaries).toBe(0);
    expect((await b.repos.apiaries.get(apiary.id))?.name).toBe('Apiari Nord revisat');
    expect((await b.repos.apiaries.get(apiary.id))?.version).toBe(2);
  });

  it('una edició divergent amb la mateixa versió s\'avisa i es conserva el valor local', async () => {
    const a = track(setup());
    const { hive } = await seed(a.repos);
    const full = await buildExchange(a.database, info, 'full');
    const b = track(setup());
    await mergeIntoDatabase(b.database, (await loadExchangeFile(full.bytes, b.database.verno)).backup);

    await wait();
    await a.repos.hives.update(hive.id, { notes: 'des d\'A' });   // v3 a A
    await b.repos.hives.update(hive.id, { notes: 'des de B' });   // v3 a B: mateixa versió, contingut diferent
    const delta = await buildExchange(a.database, info, 'incremental');
    const { backup } = await loadExchangeFile(delta.bytes, b.database.verno);
    const report = await mergeIntoDatabase(b.database, backup);

    expect(report.conflicts).toEqual([{ table: 'hives', id: hive.id, version: 3 }]);
    expect((await b.repos.hives.get(hive.id))?.notes).toBe('des de B');
    expect((await b.repos.hives.get(hive.id))?.version).toBe(3);

    // Si A continua editant (v4), ara sí que guanya la seva versió.
    await wait();
    await a.repos.hives.update(hive.id, { notes: 'des d\'A, ja més nova' }); // v4 a A
    const delta2 = await buildExchange(a.database, info, 'incremental');
    const second = await mergeIntoDatabase(b.database, (await loadExchangeFile(delta2.bytes, b.database.verno)).backup);
    expect(second.applied.hives).toBe(1);
    expect((await b.repos.hives.get(hive.id))?.notes).toBe('des d\'A, ja més nova');
    expect((await b.repos.hives.get(hive.id))?.version).toBe(4);
  });
});

describe('intercanvi incremental (Fase 7)', () => {
  it('després d\'un complet, l\'incremental només porta els canvis nous i l\'altre dispositiu queda igual', async () => {
    const a = track(setup());
    const apiary = await a.repos.apiaries.create(apiaryInput({ name: 'Apiari Nord', latitude: 41.39, longitude: 2.17 }));
    await wait();
    const hive = await a.repos.hives.create(hiveInput({ apiaryId: apiary.id, strength: 'strong' }));
    await wait();
    await a.repos.hives.update(hive.id, { strength: 'weak' });
    const b = track(setup());

    const full = await buildExchange(a.database, info, 'full');
    await mergeIntoDatabase(b.database, (await loadExchangeFile(full.bytes, b.database.verno)).backup);
    const marker = await getLastExchangeAt(a.database);
    expect(marker).toBe((await a.repos.hives.get(hive.id))?.updatedAt);

    await wait();
    const tractament = await a.repos.treatments.create(treatmentInput({ hiveId: hive.id }));
    const delta = await buildExchange(a.database, info, 'incremental');
    expect(delta.manifest).toMatchObject({ kind: 'incremental', since: marker });
    // El rusc tocat (la seva escriptura coincideix amb la frontera) i el tractament nou; res més.
    expect(delta.manifest.counts).toMatchObject({ apiaries: 0, hives: 1, treatments: 1, queens: 0, workers: 0, inspections: 0 });
    expect(delta.manifest.counts.changeLog).toBe(2); // la frontera (tornada a incloure, mai perduda) + el tractament

    const report = await mergeIntoDatabase(b.database, (await loadExchangeFile(delta.bytes, b.database.verno)).backup);
    expect(report.applied.treatments).toBe(1);
    expect(report.unchanged.hives).toBe(1);
    expect(await readData(b.database)).toEqual(await readData(a.database));
    expect((await b.repos.treatments.get(tractament.id))?.product).toBe('Àcid oxàlic');
    expect((await b.repos.apiaries.get(apiary.id))?.name).toBe('Apiari Nord');
  });

  it('la marca avança amb cada export i, sense canvis nous, l\'incremental queda mínim', async () => {
    const a = track(setup());
    const { hive } = await seed(a.repos);
    await buildExchange(a.database, info, 'full');
    const first = await getLastExchangeAt(a.database);

    await wait();
    await a.repos.hives.update(hive.id, { notes: 'canvi nou' });
    await buildExchange(a.database, info, 'incremental');
    const second = await getLastExchangeAt(a.database);
    expect(second).toBe((await a.repos.hives.get(hive.id))?.updatedAt);
    expect(String(second) > String(first)).toBe(true);

    const delta = await buildExchange(a.database, info, 'incremental');
    expect(delta.manifest.counts.hives).toBe(1);
    expect(delta.manifest.counts.changeLog).toBe(1);
    expect(delta.manifest.since).toBe(second);
  });

  it('el primer intercanvi incremental d\'un dispositiu nou inclou tot', async () => {
    const a = track(setup());
    await seed(a.repos);
    const delta = await buildExchange(a.database, info, 'incremental');
    expect(delta.manifest.since).toBeNull();
    expect(delta.manifest.counts).toMatchObject({ apiaries: 1, hives: 1 });
  });
});

describe('fitxers xifrats i fitxers antics (Fase 7)', () => {
  it('un fitxer complet xifrat amb contrasenya: el manifest es llegeix, el contingut no', async () => {
    const a = track(setup());
    await seed(a.repos);
    const file = await buildExchange(a.database, info, 'full', { password: 'mel de romaní' });
    expect(file.manifest.encrypted).toBe(true);

    const inspection = await inspectExchangeFile(file.bytes, a.database.verno);
    if (inspection.type !== 'exchange') throw new Error('esperava un intercanvi');
    expect(inspection.needsPassword).toBe(true);
    expect(inspection.backup).toBeUndefined();

    await expect(loadExchangeFile(file.bytes, a.database.verno, 'contrasenya dolenta')).rejects.toBeInstanceOf(EncryptionError);
    const { backup } = await loadExchangeFile(file.bytes, a.database.verno, 'mel de romaní');
    expect(backup.counts.apiaries).toBe(1);

    const b = newTestDb(); created.push(b);
    const report = await mergeIntoDatabase(b, backup);
    expect(report.applied.apiaries).toBe(1);
    expect(await readData(b)).toEqual(await readData(a.database));
  });

  it('accepta una còpia de seguretat antiga en JSON en clar i la combina sense esborrar res', async () => {
    const a = track(setup());
    const { hive } = await seed(a.repos);
    const bytes = new TextEncoder().encode(JSON.stringify(await createBackup(a.database, info)));

    const inspection = await inspectExchangeFile(bytes, 9);
    if (inspection.type !== 'backup') throw new Error('esperava una còpia');

    const b = track(setup());
    await b.repos.apiaries.create(apiaryInput({ name: 'Apiari Sud' }));
    const report = await mergeIntoDatabase(b.database, inspection.backup);
    expect(report.applied.hives).toBe(1);
    expect((await b.repos.hives.get(hive.id))?.code).toBe(hive.code);
    expect((await b.repos.apiaries.list()).map((x) => x.name).sort()).toEqual(['Apiari Nord', 'Apiari Sud']);
  });

  it('un ZIP de còpia de seguretat (com el de Configuració) també es pot combinar aquí', async () => {
    const a = track(setup());
    await seed(a.repos);
    const bytes = await packBackupZip(await createBackup(a.database, info));
    const inspection = await inspectExchangeFile(bytes, 9);
    if (inspection.type !== 'backup') throw new Error('esperava una còpia');

    const b = newTestDb(); created.push(b);
    const report = await mergeIntoDatabase(b, inspection.backup);
    expect(report.applied.apiaries).toBe(1);
    expect(report.applied.hives).toBe(1);
  });
});

describe('combinacions invàlides (Fase 7)', () => {
  it('rebutja i no toca res si el fitxer fa referència a registres que no hi són', async () => {
    const b = track(setup());
    await seed(b.repos);
    const before = await readData(b.database);

    const orphanHive = { ...makeHive(), apiaryId: newUuid() };
    const file = await makeBackupFile({ ...emptyData(), hives: [orphanHive], changeLog: [] }, { ...info, schemaVersion: 8 });
    const error = await mergeIntoDatabase(b.database, file).catch((e) => e);
    expect(error).toBeInstanceOf(BackupError);
    expect(error.details.join(' ')).toMatch(/no és ni al dispositiu ni al fitxer/);
    expect(await readData(b.database)).toEqual(before);
    expect(await b.database.hives.count()).toBe(1);
  });

  it('rebutja registres no vàlids encara que la suma sigui correcta', async () => {
    const b = track(setup());
    const before = await readData(b.database);
    const bad = { ...makeHive(), strength: 'super' };
    const file = await makeBackupFile({ ...emptyData(), hives: [bad], changeLog: [] }, { ...info, schemaVersion: 8 });
    const error = await mergeIntoDatabase(b.database, file).catch((e) => e);
    expect(error).toBeInstanceOf(BackupError);
    expect(error.details.join(' ')).toMatch(/força/);
    expect(await readData(b.database)).toEqual(before);
  });

  it('detecta un manifest que no coincideix amb el contingut', async () => {
    const a = track(setup());
    await seed(a.repos);
    const file = await buildExchange(a.database, info, 'incremental');
    const entries = await readZip(file.bytes);
    const manifest = JSON.parse(new TextDecoder().decode(entries[0].data));
    manifest.counts.apiaries = 99;
    const tampered = await makeZip([
      { name: 'manifest.json', data: new TextEncoder().encode(JSON.stringify(manifest)) },
      entries[1],
    ]);
    const error = await loadExchangeFile(tampered, 9).catch((e) => e);
    expect(error).toBeInstanceOf(BackupError);
    expect(error.message).toMatch(/no coincideix/);
  });

  it('rebutja ZIPs que no són de l\'aplicació', async () => {
    const other = await makeZip([{ name: 'gossos.txt', data: new TextEncoder().encode(' buckle') }]);
    await expect(inspectExchangeFile(other, 8)).rejects.toBeInstanceOf(BackupError);
  });
});

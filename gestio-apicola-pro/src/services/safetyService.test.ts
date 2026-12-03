import { afterEach, describe, expect, it } from 'vitest';
import { newUuid } from '../domain/ids';
import { isZip } from '../platform/zip';
import { applyBackup, exportBackup, listOperations, previewBackupBytes, runIntegrityCheck } from './safetyService';
import { newTestDb, seed, setup } from '../test/helpers';
import type { ApiariDatabase } from '../data/db';

const open: ApiariDatabase[] = [];
afterEach(async () => { await Promise.all(open.splice(0).map((d) => d.delete())); });

describe('safetyService', () => {
  it('exporta (ZIP), previsualitza i restaura una còpia a una altra base de dades', async () => {
    const a = setup(); open.push(a.database);
    await seed(a.repos);
    const { filename, bytes } = await exportBackup(newUuid(), a.database);
    expect(isZip(bytes)).toBe(true);
    expect(filename).toMatch(/^gestio-apicola-\d{4}-\d{2}-\d{2}-\d{2}-\d{2}\.zip$/);

    const b = newTestDb(); open.push(b);
    const preview = await previewBackupBytes(bytes, b);
    expect(preview.current).toEqual({ apiaries: 0, hives: 0, changeLog: 0, inspections: 0, incidents: 0, queens: 0, treatments: 0, feedings: 0, harvests: 0, reproductions: 0, workers: 0, photos: 0 });
    expect(preview.backup.counts).toEqual({ apiaries: 1, hives: 1, changeLog: 3, inspections: 0, incidents: 0, queens: 0, treatments: 0, feedings: 0, harvests: 0, reproductions: 0, workers: 0, photos: 0 });
    await applyBackup(preview.backup, b);
    expect((await runIntegrityCheck(b)).issues).toEqual([]);
  });

  it('també accepta les còpies antigues en JSON en clar', async () => {
    const a = setup(); open.push(a.database);
    const { backup } = await exportBackup(newUuid(), a.database);
    const legacy = new TextEncoder().encode(JSON.stringify(backup));
    const b = newTestDb(); open.push(b);
    const preview = await previewBackupBytes(legacy, b);
    expect(preview.backup.counts.apiaries).toBe(0);
    await applyBackup(preview.backup, b);
    expect((await b.apiaries.count()).valueOf()).toBe(0);
  });

  it('llista les operacions més recents primer', async () => {
    const a = setup(); open.push(a.database);
    await seed(a.repos);
    await exportBackup(newUuid(), a.database);
    // Les dues operacions han de tenir marques de temps diferents: amb la mateixa data exacta
    // l'ordre del registre es desempata per identificador (aleatori) i el resultat no seria estable.
    await new Promise((resolve) => setTimeout(resolve, 5));
    await runIntegrityCheck(a.database);
    const types = (await listOperations(10, a.database)).map((o) => o.type);
    expect(types).toEqual(['integrity_check', 'backup_created']);
  });
});

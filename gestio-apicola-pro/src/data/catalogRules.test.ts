import { afterEach, describe, expect, it } from 'vitest';
import { ValidationError } from '../domain/errors';
import { parseBackup, makeBackupFile, restoreBackup } from './backup';
import { apiaryInput, hiveInput, setup } from '../test/helpers';
import { makeApiary, makeHive } from '../test/factories';

describe('regles d\'apiaris i ruscos', () => {
  let current: ReturnType<typeof setup>;
  afterEach(async () => { await current.database.delete(); });
  const init = () => (current = setup());

  it('treu els espais sobrers i no accepta codis de rusc repetits (sense mirar majúscules)', async () => {
    const { repos } = init();
    const h = await repos.hives.create(hiveInput({ code: '  R-1  ' }));
    expect(h.code).toBe('R-1');
    await expect(repos.hives.create(hiveInput({ code: 'r-1' }))).rejects.toBeInstanceOf(ValidationError);
  });

  it('no accepta dos apiaris amb el mateix nom, però sí si l\'altre és a la paperera', async () => {
    const { repos } = init();
    const a = await repos.apiaries.create(apiaryInput({ name: 'Nord' }));
    await expect(repos.apiaries.create(apiaryInput({ name: ' nord ' }))).rejects.toThrow(/Ja existeix un apiari/);
    await repos.apiaries.remove(a.id);
    await expect(repos.apiaries.create(apiaryInput({ name: 'Nord' }))).resolves.toBeTruthy();
    await expect(repos.apiaries.restore(a.id)).rejects.toBeInstanceOf(ValidationError);
  });

  it('l\'alta múltiple crea tots els ruscos amb el seu historial, en una sola operació', async () => {
    const { database, repos } = init();
    const a = await repos.apiaries.create(apiaryInput());
    const created = await repos.hives.createMany(['A-01', 'A-02', 'A-03'].map((code) => hiveInput({ code, apiaryId: a.id })));
    expect(created).toHaveLength(3);
    const hiveLog = (await database.changeLog.toArray()).filter((c) => c.entity === 'hive');
    expect(hiveLog).toHaveLength(3);
  });

  it('si un sol rusc de l\'alta múltiple falla, no se\'n crea cap', async () => {
    const { database, repos } = init();
    await repos.hives.create(hiveInput({ code: 'A-02' }));
    const before = await database.changeLog.count();
    await expect(repos.hives.createMany(['A-01', 'A-02', 'A-03'].map((code) => hiveInput({ code })))).rejects.toThrow(/A-02/);
    await expect(repos.hives.createMany([hiveInput({ code: 'B-1' }), hiveInput({ code: 'b-1' })])).rejects.toBeInstanceOf(ValidationError);
    expect(await database.hives.count()).toBe(1);
    expect(await database.changeLog.count()).toBe(before);
  });

  it('traslladar un rusc conserva la seva identitat i en deixa l\'historial', async () => {
    const { database, repos } = init();
    const a = await repos.apiaries.create(apiaryInput({ name: 'Nord' }));
    const b = await repos.apiaries.create(apiaryInput({ name: 'Sud' }));
    const h = await repos.hives.create(hiveInput({ apiaryId: a.id }));
    const moved = await repos.hives.update(h.id, { apiaryId: b.id });
    expect(moved.id).toBe(h.id);
    expect(moved.apiaryId).toBe(b.id);
    const entries = (await database.changeLog.toArray()).filter((c) => c.entityId === h.id);
    expect(entries.map((e) => e.operation).sort()).toEqual(['create', 'update']);
  });

  it('importa còpies de seguretat de la Fase 2 (esquema 2) completant els camps nous', async () => {
    const { database } = init();
    const { manager: _m, registeredOn: _r, ...oldApiary } = makeApiary({ name: 'Antic' });
    const { status: _s, origin: _o, qrCode: _q, registeredOn: _d, ...oldHive } = makeHive({ code: 'V-1' });
    void [_m, _r, _s, _o, _q, _d];
    const file = await makeBackupFile({ apiaries: [oldApiary], hives: [oldHive], changeLog: [], inspections: [], incidents: [], queens: [], treatments: [], feedings: [], harvests: [], reproductions: [], workers: [], photos: [] }, { deviceId: 'x', appVersion: '0.2.0', schemaVersion: 2 });
    const parsed = await parseBackup(JSON.stringify(file), 3);
    await restoreBackup(database, parsed);
    expect((await database.hives.toArray())[0]).toMatchObject({ code: 'V-1', status: 'active', qrCode: null, origin: '' });
    expect((await database.apiaries.toArray())[0]).toMatchObject({ name: 'Antic', manager: '' });
  });

  it('una còpia de l\'esquema 3 amb camps que falten es rebutja', async () => {
    const { manager: _m, ...bad } = makeApiary();
    void _m;
    const file = await makeBackupFile({ apiaries: [bad], hives: [], changeLog: [], inspections: [], incidents: [], queens: [], treatments: [], feedings: [], harvests: [], reproductions: [], workers: [], photos: [] }, { deviceId: 'x', appVersion: '0.3.0', schemaVersion: 3 });
    await expect(parseBackup(JSON.stringify(file), 3)).rejects.toThrow(/no vàlids/);
  });
});

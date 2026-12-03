import { afterEach, describe, expect, it, vi } from 'vitest';
import { BlockedError, ConflictError, NotFoundError, ValidationError } from '../domain/errors';
import { apiaryInput, feedingInput, harvestInput, hiveInput, reproductionInput, setup, treatmentInput, workerInput } from '../test/helpers';

describe('Repository', () => {
  let current: ReturnType<typeof setup>;
  afterEach(async () => { vi.restoreAllMocks(); await current.database.delete(); });
  const init = () => (current = setup());

  it('crea un registre i la seva entrada al registre de canvis, amb versió 1', async () => {
    const { database, repos } = init();
    const a = await repos.apiaries.create(apiaryInput());
    expect(a.version).toBe(1);
    expect(await repos.apiaries.get(a.id)).toEqual(a);
    const log = await database.changeLog.toArray();
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ entity: 'apiary', entityId: a.id, operation: 'create', version: 1, baseVersion: null, originDeviceId: a.originDeviceId });
  });

  it('una validació fallida no deixa res escrit', async () => {
    const { database, repos } = init();
    await expect(repos.apiaries.create(apiaryInput({ name: '' }))).rejects.toBeInstanceOf(ValidationError);
    expect(await database.apiaries.count()).toBe(0);
    expect(await database.changeLog.count()).toBe(0);
  });

  it('si falla el registre de canvis, es desfà també l\'escriptura (atomicitat)', async () => {
    const { database, repos } = init();
    vi.spyOn(database.changeLog, 'bulkAdd').mockRejectedValue(new Error('error simulat'));
    await expect(repos.apiaries.create(apiaryInput())).rejects.toThrow('error simulat');
    expect(await database.apiaries.count()).toBe(0);
  });

  it('en editar incrementa la versió i només registra els camps que canvien', async () => {
    const { database, repos } = init();
    const a = await repos.apiaries.create(apiaryInput());
    const b = await repos.apiaries.update(a.id, { name: 'Nord-2', notes: '' });
    expect(b.version).toBe(2);
    const log = await database.changeLog.orderBy('at').toArray();
    const last = log[log.length - 1];
    expect(last).toMatchObject({ operation: 'update', version: 2, baseVersion: 1, changes: { name: 'Nord-2' } });
  });

  it('una edició sense canvis reals no incrementa la versió ni afegeix registre', async () => {
    const { database, repos } = init();
    const a = await repos.apiaries.create(apiaryInput());
    const same = await repos.apiaries.update(a.id, { name: 'Nord' });
    expect(same.version).toBe(1);
    expect(await database.changeLog.count()).toBe(1);
  });

  it('rebutja l\'escriptura si la versió esperada ja no és la vigent', async () => {
    const { repos } = init();
    const a = await repos.apiaries.create(apiaryInput());
    await repos.apiaries.update(a.id, { name: 'Canviat per un altre' });
    await expect(repos.apiaries.update(a.id, { name: 'El meu canvi' }, { expectedVersion: 1 })).rejects.toBeInstanceOf(ConflictError);
    expect((await repos.apiaries.get(a.id))?.name).toBe('Canviat per un altre');
  });

  it('dues edicions simultànies de camps diferents no es perden', async () => {
    const { repos } = init();
    const a = await repos.apiaries.create(apiaryInput());
    await Promise.all([repos.apiaries.update(a.id, { name: 'Nou nom' }), repos.apiaries.update(a.id, { notes: 'Nota' })]);
    expect(await repos.apiaries.get(a.id)).toMatchObject({ name: 'Nou nom', notes: 'Nota', version: 3 });
  });

  it('no permet editar camps de control (id, versió, dates…)', async () => {
    const { repos } = init();
    const a = await repos.apiaries.create(apiaryInput());
    await expect(repos.apiaries.update(a.id, { version: 99 } as never)).rejects.toBeInstanceOf(ValidationError);
  });

  it('l\'eliminació és lògica i es pot restaurar; el registre ho deixa tot apuntat', async () => {
    const { database, repos } = init();
    const a = await repos.apiaries.create(apiaryInput());
    const removed = await repos.apiaries.remove(a.id);
    expect(removed.deletedAt).not.toBeNull();
    expect(await repos.apiaries.list()).toHaveLength(0);
    expect(await repos.apiaries.list({ includeDeleted: true })).toHaveLength(1);
    await expect(repos.apiaries.update(a.id, { name: 'X' })).rejects.toBeInstanceOf(BlockedError);
    const restored = await repos.apiaries.restore(a.id);
    expect(restored.deletedAt).toBeNull();
    expect(restored.version).toBe(3);
    const ops = (await database.changeLog.orderBy('at').toArray()).map((c) => c.operation);
    expect(ops).toEqual(['create', 'delete', 'restore']);
  });

  it('un registre inexistent dóna NotFoundError', async () => {
    const { repos } = init();
    await expect(repos.apiaries.update(crypto.randomUUID(), { name: 'X' })).rejects.toBeInstanceOf(NotFoundError);
  });

  it('no deixa eliminar un apiari amb ruscos actius', async () => {
    const { repos } = init();
    const a = await repos.apiaries.create(apiaryInput());
    const h = await repos.hives.create(hiveInput({ apiaryId: a.id }));
    await expect(repos.apiaries.remove(a.id)).rejects.toBeInstanceOf(BlockedError);
    expect((await repos.apiaries.get(a.id))?.deletedAt).toBeNull();
    await repos.hives.remove(h.id);
    await expect(repos.apiaries.remove(a.id)).resolves.toMatchObject({ version: 2 });
  });

  it('un rusc només pot pertànyer a un apiari que existeix i no és a la paperera', async () => {
    const { database, repos } = init();
    await expect(repos.hives.create(hiveInput({ apiaryId: crypto.randomUUID() }))).rejects.toBeInstanceOf(ValidationError);
    expect(await database.changeLog.count()).toBe(0);
    const a = await repos.apiaries.create(apiaryInput());
    const h = await repos.hives.create(hiveInput({ apiaryId: a.id }));
    await repos.hives.remove(h.id);
    await repos.apiaries.remove(a.id);
    await expect(repos.hives.restore(h.id)).rejects.toBeInstanceOf(ValidationError);
  });

  it('registra l’historial de reines i impedeix dues reines actives al mateix rusc', async () => {
    const { database, repos } = init();
    const hive = await repos.hives.create(hiveInput({ code: 'R-REINA' }));
    const queenInput = {
      hiveId: hive.id, identifier: 'Blau-26', introducedOn: '2026-04-10', origin: 'Cria pròpia',
      geneticLine: 'Buckfast', layingQuality: 'good' as const, status: 'active' as const, notes: '', color: 'none' as const,
    };
    const first = await repos.queens.create(queenInput);
    // El registre de canvis s'ordena per identificador, no per temps: es busca l'entrada per contingut.
    const queenLog = await database.changeLog.toArray();
    expect(queenLog).toContainEqual(expect.objectContaining({ entity: 'queen', entityId: first.id, operation: 'create', version: 1 }));
    await expect(repos.queens.create({ ...queenInput, identifier: 'Groc-26' })).rejects.toBeInstanceOf(ValidationError);
    await repos.queens.update(first.id, { status: 'superseded' });
    const second = await repos.queens.create({ ...queenInput, identifier: 'Groc-26' });
    expect(await database.queens.where('hiveId').equals(hive.id).count()).toBe(2);
    expect(second.status).toBe('active');
  });
});

describe('repositori de treballadors (Fase 6)', () => {
  let current: ReturnType<typeof setup>;
  afterEach(async () => { await current.database.delete(); });
  const init = () => (current = setup());

  it('valida el nom obligatori i únic entre els no eliminats, i el rol permès', async () => {
    const { database, repos } = init();
    await expect(repos.workers.create(workerInput({ name: '   ' }))).rejects.toBeInstanceOf(ValidationError);
    await expect(repos.workers.create(workerInput({ role: 'cap' as never }))).rejects.toBeInstanceOf(ValidationError);
    const marc = await repos.workers.create(workerInput({ name: 'Marc Puig' }));
    expect(marc.version).toBe(1);
    await expect(repos.workers.create(workerInput({ name: 'marc puig' }))).rejects.toBeInstanceOf(ValidationError);
    await expect(repos.workers.update(marc.id, { role: 'x' as never })).rejects.toBeInstanceOf(ValidationError);
    // El registre de canvis recull l'alta del treballador.
    expect((await database.changeLog.toArray()).filter((c) => c.entity === 'worker')).toHaveLength(1);
  });
});

describe('repositoris de la Fase 5.2 (tractaments, alimentacions, collites i divisions)', () => {
  let current: ReturnType<typeof setup>;
  afterEach(async () => { await current.database.delete(); });
  const init = () => (current = setup());

  it('un tractament i una alimentació només accepten un rusc que existeix i no és a la paperera', async () => {
    const { database, repos } = init();
    await expect(repos.treatments.create(treatmentInput({ hiveId: crypto.randomUUID() }))).rejects.toBeInstanceOf(ValidationError);
    await expect(repos.feedings.create(feedingInput({ hiveId: crypto.randomUUID() }))).rejects.toBeInstanceOf(ValidationError);
    expect(await database.changeLog.count()).toBe(0);
    const hive = await repos.hives.create(hiveInput({ code: 'R-9' }));
    const treatment = await repos.treatments.create(treatmentInput({ hiveId: hive.id }));
    expect((await database.changeLog.toArray()).find((c) => c.entity === 'treatment')).toMatchObject({ operation: 'create', version: 1, entityId: treatment.id });
    await repos.hives.remove(hive.id);
    await expect(repos.treatments.update(treatment.id, { dose: '6 ml' })).rejects.toBeInstanceOf(ValidationError);
  });

  it('una collita pertany a un apiari existent i es pot eliminar i restaurar', async () => {
    const { repos } = init();
    const apiary = await repos.apiaries.create(apiaryInput({ name: 'Nord' }));
    const harvest = await repos.harvests.create(harvestInput({ apiaryId: apiary.id }));
    expect(harvest.version).toBe(1);
    await expect(repos.harvests.create(harvestInput({ apiaryId: crypto.randomUUID() }))).rejects.toBeInstanceOf(ValidationError);
    const removed = await repos.harvests.remove(harvest.id);
    expect(removed.deletedAt).not.toBeNull();
    const restored = await repos.harvests.restore(harvest.id);
    expect(restored.deletedAt).toBeNull();
    expect(restored.version).toBe(3);
  });

  it('una divisió enllaça dos ruscos diferents que existeixin', async () => {
    const { repos } = init();
    const a = await repos.hives.create(hiveInput({ code: 'R-1' }));
    const b = await repos.hives.create(hiveInput({ code: 'R-2' }));
    const division = await repos.reproductions.create(reproductionInput({ sourceHiveId: a.id, destinationHiveId: b.id }));
    expect(division.version).toBe(1);
    await expect(repos.reproductions.create(reproductionInput({ sourceHiveId: a.id, destinationHiveId: a.id }))).rejects.toBeInstanceOf(ValidationError);
    await expect(repos.reproductions.create(reproductionInput({ sourceHiveId: a.id, destinationHiveId: crypto.randomUUID() }))).rejects.toBeInstanceOf(ValidationError);
  });
});

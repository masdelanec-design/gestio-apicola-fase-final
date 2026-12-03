import { afterEach, describe, expect, it } from 'vitest';
import { ValidationError } from '../domain/errors';
import { newUuid } from '../domain/ids';
import { createWorkersService, ACTIVE_WORKER_KEY } from './workersService';
import { createCatalogService } from './catalogService';
import { apiaryInput, hiveInput, newTestDb, setup, workerInput } from '../test/helpers';

describe('workersService (Fase 6)', () => {
  let current: ReturnType<typeof setup>;
  afterEach(async () => { await current.database.delete(); });
  const init = () => {
    current = setup();
    const deviceId = newUuid();
    return {
      database: current.database,
      repos: current.repos,
      service: createWorkersService(current.database, { deviceId, actorId: null }),
      catalog: createCatalogService(current.database, { deviceId, actorId: null }),
    };
  };

  it('crea treballadors, els edita, els envia a la paperera i els restaura', async () => {
    const { database, service } = init();
    const marc = await service.createWorker(workerInput({ name: 'Marc Puig', role: 'manager', phone: '600123456' }));
    expect(marc).toMatchObject({ version: 1, createdBy: null, active: true });
    expect((await database.changeLog.toArray()).filter((c) => c.entity === 'worker')).toHaveLength(1);

    const editat = await service.updateWorker(marc.id, { phone: '606654321' }, marc.version);
    expect(editat.phone).toBe('606654321');
    expect(editat.version).toBe(2);

    await service.removeWorker(marc.id);
    expect((await service.listWorkers({ includeInactive: true }))).toHaveLength(0);
    await service.restoreWorker(marc.id);
    expect((await service.listWorkers({ includeInactive: true }))).toHaveLength(1);
  });

  it('no permet dos treballadors amb el mateix nom (entre no eliminats)', async () => {
    const { service } = init();
    await service.createWorker(workerInput({ name: 'Marc Puig' }));
    await expect(service.createWorker(workerInput({ name: 'marc puig' }))).rejects.toBeInstanceOf(ValidationError);
    // Després d'enviar-lo a la paperera, el nom queda lliure.
    const other = await service.createWorker(workerInput({ name: 'Anna Roca', role: 'field' }));
    await service.removeWorker(other.id);
    await expect(service.createWorker(workerInput({ name: 'Anna Roca', role: 'field' }))).resolves.toBeTruthy();
  });

  it('llista només els treballadors actius, i amb «includeInactive» també els de baixa', async () => {
    const { service } = init();
    await service.createWorker(workerInput({ name: 'Marc Puig' }));
    await service.createWorker(workerInput({ name: 'Anna Roca', role: 'field', active: false }));
    expect((await service.listWorkers()).map((w) => w.name)).toEqual(['Marc Puig']);
    expect((await service.listWorkers({ includeInactive: true })).map((w) => w.name)).toEqual(['Anna Roca', 'Marc Puig']);
  });

  it('l\'usuari actiu es tria i es destria, i firma totes les escriptures dels repositoris', async () => {
    const { database, repos, service } = init();
    expect(await service.activeWorker()).toBeNull();

    const marc = await service.createWorker(workerInput({ name: 'Marc Puig' }));
    await service.setActiveWorker(marc.id);
    expect((await service.activeWorker())?.id).toBe(marc.id);

    // Un servei creat amb l'actor del treballador firma les escriptures amb el seu identificador.
    const firmat = createCatalogService(database, { deviceId: newUuid(), actorId: marc.id });
    const apiary = await firmat.createApiary(apiaryInput({ name: 'Nord' }));
    const hive = await firmat.createHive(hiveInput({ code: 'R-1', apiaryId: apiary.id }));
    expect(apiary.createdBy).toBe(marc.id);
    expect(hive.updatedBy).toBe(marc.id);
    const entrada = (await database.changeLog.where('authorId').equals(marc.id).toArray());
    expect(entrada).toHaveLength(2);

    await service.setActiveWorker(null);
    expect(await service.activeWorker()).toBeNull();
    expect(await database.meta.get(ACTIVE_WORKER_KEY)).toBeUndefined();
    // Els repositoris sense actor segueixen guardant sense autoria.
    const anonymous = await repos.apiaries.create(apiaryInput({ name: 'Sud' }));
    expect(anonymous.createdBy).toBeNull();
  });

  it('no es pot triar com a usuari actiu un treballador inexistent, de la paperera o de baixa', async () => {
    const { service } = init();
    await expect(service.setActiveWorker(newUuid())).rejects.toThrow(/no existeix/);
    const marc = await service.createWorker(workerInput({ name: 'Marc Puig' }));
    await service.removeWorker(marc.id);
    await expect(service.setActiveWorker(marc.id)).rejects.toThrow(/paperera/);
    const restaurat = await service.restoreWorker(marc.id);
    const deBaixa = await service.updateWorker(restaurat.id, { active: false });
    await expect(service.setActiveWorker(deBaixa.id)).rejects.toThrow(/baixa/);
  });

  it('si el perfil de l\'usuari actiu desapareix (p. ex. en restaurar una còpia), no hi ha usuari actiu', async () => {
    const { database, service } = init();
    const marc = await service.createWorker(workerInput({ name: 'Marc Puig' }));
    await service.setActiveWorker(marc.id);
    await database.workers.clear();
    expect(await service.activeWorker()).toBeNull();
  });

  it('la traçabilitat compta i ordena els canvis firmats per un treballador', async () => {
    const { database, service } = init();
    const marc = await service.createWorker(workerInput({ name: 'Marc Puig' }));
    const firmat = createCatalogService(database, { deviceId: newUuid(), actorId: marc.id });
    const apiary = await firmat.createApiary(apiaryInput({ name: 'Nord' }));
    await new Promise((resolve) => setTimeout(resolve, 5));
    await firmat.updateApiary(apiary.id, { notes: 'Nota' });
    await service.createWorker(workerInput({ name: 'Anna Roca', role: 'field' })); // sense autoria: no compta

    const activity = await service.workerActivity(marc.id);
    expect(activity.total).toBe(2);
    expect(activity.entries[0].entry.operation).toBe('update');
    expect(activity.entries[1].entry.operation).toBe('create');
  });
});

describe('workerActivity en una base de dades independent', () => {
  it('l\'activitat d\'un treballador sense canvis és buida', async () => {
    const database = newTestDb();
    const service = createWorkersService(database, { deviceId: newUuid(), actorId: null });
    const marc = await service.createWorker(workerInput());
    const activity = await service.workerActivity(marc.id);
    expect(activity).toEqual({ total: 0, entries: [] });
    await database.delete();
  });
});

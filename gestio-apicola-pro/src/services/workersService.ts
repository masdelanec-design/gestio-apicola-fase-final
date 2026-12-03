import type { ApiariDatabase } from '../data/db';
import { createRepositories } from '../data/repositories';
import type { EditableFields, WriteContext } from '../data/repository';
import type { ChangeLogEntry, ISODateTime, UUID, Worker } from '../domain/types';
import { naturalCompare } from '../domain/text';

/** Clau de `meta` on viu el treballador actiu d'aquest dispositiu (l'usuari actiu). */
export const ACTIVE_WORKER_KEY = 'activeWorkerId';

export interface WorkerActivity {
  /** Nombre total de canvis firmats pel treballador. */
  total: number;
  /** Els últims canvis firmats, del més recent al més antic. */
  entries: Array<{ at: ISODateTime; entry: ChangeLogEntry }>;
}

/**
 * Casos d'ús dels treballadors (Fase 6): perfils, usuari actiu del dispositiu i traçabilitat.
 * La interfície només parla amb aquest servei, mai amb `db`.
 */
export function createWorkersService(database: ApiariDatabase, ctx: WriteContext) {
  const repos = createRepositories(database, ctx);

  const readActiveId = async (): Promise<UUID | null> => {
    const record = await database.meta.get(ACTIVE_WORKER_KEY);
    const value = record?.value;
    return typeof value === 'string' ? value : null;
  };

  return {
    // ----- Consultes -----
    listWorkers(options: { includeInactive?: boolean; includeDeleted?: boolean } = {}): Promise<Worker[]> {
      return (options.includeDeleted
        ? database.workers.toArray()
        : database.workers.filter((w) => !w.deletedAt).toArray()
      ).then((rows) =>
        (options.includeInactive ? rows : rows.filter((w) => w.active))
          .sort((a, b) => naturalCompare(a.name, b.name)),
      );
    },

    getWorker: (id: UUID) => repos.workers.get(id),

    /**
     * L'usuari actiu d'aquest dispositiu: qui firma totes les escriptures.
     * `null` si no se n'ha triat cap (l'app funciona com fins ara, sense autoria) o si el perfil
     * ha desaparegut (p. ex. en restaurar una còpia sense treballadors).
     */
    async activeWorker(): Promise<Worker | null> {
      const id = await readActiveId();
      if (!id) return null;
      const worker = await database.workers.get(id);
      return worker && !worker.deletedAt ? worker : null;
    },

    /** Traçabilitat: els canvis que aquest treballador ha firmat (qui ha fet què i quan). */
    async workerActivity(id: UUID, limit = 5): Promise<WorkerActivity> {
      const rows = await database.changeLog.where('authorId').equals(id).toArray();
      rows.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
      return { total: rows.length, entries: rows.slice(0, limit).map((entry) => ({ at: entry.at, entry })) };
    },

    // ----- Escriptures -----
    createWorker: (input: EditableFields<Worker>) => repos.workers.create(input),
    updateWorker: (id: UUID, patch: Partial<EditableFields<Worker>>, expectedVersion?: number) => repos.workers.update(id, patch, { expectedVersion }),
    removeWorker: (id: UUID, expectedVersion?: number) => repos.workers.remove(id, { expectedVersion }),
    restoreWorker: (id: UUID) => repos.workers.restore(id),

    /**
     * Canvia l'usuari actiu del dispositiu. `null` desmarca l'usuari (escriptures sense autoria).
     * Només es pot triar un treballador que existeixi, no estigui a la paperera i no estigui de baixa.
     */
    async setActiveWorker(id: UUID | null): Promise<void> {
      if (id !== null) {
        const worker = await database.workers.get(id);
        if (!worker || worker.deletedAt) throw new Error('El treballador no existeix o és a la paperera.');
        if (!worker.active) throw new Error('Aquest treballador és de baixa i no es pot triar com a usuari actiu.');
      }
      await database.transaction('rw', database.meta, async () => {
        if (id === null) await database.meta.delete(ACTIVE_WORKER_KEY);
        else await database.meta.put({ key: ACTIVE_WORKER_KEY, value: id });
      });
    },
  };
}

export type WorkersService = ReturnType<typeof createWorkersService>;

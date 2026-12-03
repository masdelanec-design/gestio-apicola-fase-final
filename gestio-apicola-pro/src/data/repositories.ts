import { BlockedError, type FieldError } from '../domain/errors';
import { validateApiary, validateHive, validateQueen, validateTreatment, validateFeeding, validateHarvest, validateReproduction, validateWorker, validatePhoto } from '../domain/validation';
import type { Apiary, Hive, Queen, Treatment, Feeding, Harvest, Reproduction, Worker, Photo } from '../domain/types';
import type { ApiariDatabase } from './db';
import { Repository, type WriteContext } from './repository';

/** Repositoris de l'aplicació, amb les regles que relacionen apiaris i ruscos. */
export function createRepositories(database: ApiariDatabase, ctx: WriteContext) {
  const apiaries = new Repository<Apiary>(
    database,
    {
      entity: 'apiary',
      table: database.apiaries,
      validate: validateApiary,
      trimKeys: ['name', 'manager'],
      extraTables: [database.hives, database.workers],
      checkWrite: async (apiary, batch) => {
        const name = apiary.name.trim();
        const taken = await database.apiaries.where('name').equalsIgnoreCase(name).filter((o) => o.id !== apiary.id && !o.deletedAt).count();
        const duplicated = batch?.some((o) => o !== apiary && o.name.trim().toLowerCase() === name.toLowerCase());
        const errors: FieldError[] = taken > 0 || duplicated ? [{ field: 'name', message: `Ja existeix un apiari anomenat «${name}».` }] : [];
        if (apiary.responsibleWorkerId !== null) {
          const worker = await database.workers.get(apiary.responsibleWorkerId);
          if (!worker || worker.deletedAt) errors.push({ field: 'responsibleWorkerId', message: 'El treballador responsable no existeix o és a la paperera.' });
        }
        return errors;
      },
      checkDelete: async (apiary) => {
        const active = await database.hives.where('apiaryId').equals(apiary.id).filter((h) => !h.deletedAt).count();
        if (active > 0) {
          throw new BlockedError(`L'apiari «${apiary.name}» encara té ${active} ruscos actius. Trasllada'ls o elimina'ls abans.`);
        }
      },
    },
    ctx,
  );

  const hives = new Repository<Hive>(
    database,
    {
      entity: 'hive',
      table: database.hives,
      validate: validateHive,
      trimKeys: ['code', 'origin', 'qrCode'],
      extraTables: [database.apiaries],
      checkWrite: async (hive, batch) => {
        const errors: FieldError[] = [];
        if (hive.apiaryId !== null) {
          const apiary = await database.apiaries.get(hive.apiaryId);
          if (!apiary || apiary.deletedAt) errors.push({ field: 'apiaryId', message: 'L\'apiari no existeix o és a la paperera.' });
        }
        // El codi és l'identificador que es veu al camp: ha de ser únic a tota l'explotació.
        const code = hive.code.trim();
        const taken = await database.hives.where('code').equalsIgnoreCase(code).filter((o) => o.id !== hive.id && !o.deletedAt).count();
        const duplicated = batch?.some((o) => o !== hive && o.code.trim().toLowerCase() === code.toLowerCase());
        if (taken > 0 || duplicated) errors.push({ field: 'code', message: `Ja existeix un rusc amb el codi «${code}».` });
        return errors;
      },
    },
    ctx,
  );


  const queens = new Repository<Queen>(
    database,
    {
      entity: 'queen',
      table: database.queens,
      validate: validateQueen,
      trimKeys: ['identifier', 'origin', 'geneticLine'],
      extraTables: [database.hives, database.queens],
      checkWrite: async (queen) => {
        const errors: FieldError[] = [];
        const hive = await database.hives.get(queen.hiveId);
        if (!hive || hive.deletedAt) errors.push({ field: 'hiveId', message: 'El rusc no existeix o és a la paperera.' });
        if (queen.status === 'active') {
          const active = await database.queens.where('hiveId').equals(queen.hiveId)
            .filter((q) => !q.deletedAt && q.status === 'active' && q.id !== queen.id).count();
          if (active > 0) errors.push({ field: 'status', message: 'Aquest rusc ja té una reina activa. Marca la reina anterior com a substituïda abans d’afegir-ne una altra.' });
        }
        return errors;
      },
    },
    ctx,
  );

  // ---- Fase 5.2: cures de les colònies i collites ----

  /** El tractament pertoca a un rusc que existeix i no és a la paperera. */
  const hiveExists = async (hiveId: string): Promise<boolean> => {
    const hive = await database.hives.get(hiveId);
    return !!hive && !hive.deletedAt;
  };
  const checkHive = async (hiveId: string, field: string): Promise<FieldError[]> =>
    (await hiveExists(hiveId)) ? [] : [{ field, message: 'El rusc no existeix o és a la paperera.' }];

  const treatments = new Repository<Treatment>(
    database,
    {
      entity: 'treatment',
      table: database.treatments,
      validate: validateTreatment,
      trimKeys: ['product', 'dose'],
      extraTables: [database.hives],
      checkWrite: async (treatment) => checkHive(treatment.hiveId, 'hiveId'),
    },
    ctx,
  );

  const feedings = new Repository<Feeding>(
    database,
    {
      entity: 'feeding',
      table: database.feedings,
      validate: validateFeeding,
      extraTables: [database.hives],
      checkWrite: async (feeding) => checkHive(feeding.hiveId, 'hiveId'),
    },
    ctx,
  );

  const harvests = new Repository<Harvest>(
    database,
    {
      entity: 'harvest',
      table: database.harvests,
      validate: validateHarvest,
      extraTables: [database.apiaries],
      checkWrite: async (harvest) => {
        const apiary = await database.apiaries.get(harvest.apiaryId);
        if (!apiary || apiary.deletedAt) return [{ field: 'apiaryId', message: 'L\'apiari no existeix o és a la paperera.' }];
        return [];
      },
    },
    ctx,
  );

  const reproductions = new Repository<Reproduction>(
    database,
    {
      entity: 'reproduction',
      table: database.reproductions,
      validate: validateReproduction,
      trimKeys: ['queenNote'],
      extraTables: [database.hives],
      checkWrite: async (reproduction) => {
        const errors: FieldError[] = [];
        const [source, destination] = await Promise.all([
          database.hives.get(reproduction.sourceHiveId),
          database.hives.get(reproduction.destinationHiveId),
        ]);
        if (!source || source.deletedAt) errors.push({ field: 'sourceHiveId', message: 'El rusc d\'origen no existeix o és a la paperera.' });
        if (!destination || destination.deletedAt) errors.push({ field: 'destinationHiveId', message: 'La destinació no existeix o és a la paperera.' });
        return errors;
      },
    },
    ctx,
  );

  // ---- Fase 6: treballadors i permisos ----

  const workers = new Repository<Worker>(
    database,
    {
      entity: 'worker',
      table: database.workers,
      validate: validateWorker,
      trimKeys: ['name', 'phone'],
      extraTables: [database.workers],
      checkWrite: async (worker, batch) => {
        // Dues persones amb el mateix nom confondrien la traçabilitat: el nom és únic entre els no eliminats.
        const name = worker.name.trim();
        const taken = await database.workers.where('name').equalsIgnoreCase(name).filter((o) => o.id !== worker.id && !o.deletedAt).count();
        const duplicated = batch?.some((o) => o !== worker && o.name.trim().toLowerCase() === name.toLowerCase());
        return taken > 0 || duplicated ? [{ field: 'name', message: `Ja existeix un treballador anomenat «${name}».` }] : [];
      },
    },
    ctx,
  );

  // ---- Fase 8: fotografies ----

  const photos = new Repository<Photo>(
    database,
    {
      entity: 'photo',
      table: database.photos,
      validate: validatePhoto,
      trimKeys: ['notes'],
      extraTables: [database.apiaries, database.hives],
      checkWrite: async (photo) => {
        // La fotografia s'ha d'enllaçar a un apiari o rusc que existeixi i no sigui a la paperera.
        const target = photo.kind === 'hive' ? await database.hives.get(photo.targetId) : await database.apiaries.get(photo.targetId);
        return !target || target.deletedAt
          ? [{ field: 'targetId', message: 'L\'apiari o rusc al qual pertany la fotografia no existeix o és a la paperera.' }]
          : [];
      },
    },
    ctx,
  );

  return { apiaries, hives, queens, treatments, feedings, harvests, reproductions, workers, photos };
}

export type Repositories = ReturnType<typeof createRepositories>;

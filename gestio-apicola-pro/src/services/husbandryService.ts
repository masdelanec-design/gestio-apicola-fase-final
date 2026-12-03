import type { ApiariDatabase } from '../data/db';
import { createRepositories } from '../data/repositories';
import type { EditableFields, WriteContext } from '../data/repository';
import type { ColonyKind, Feeding, Harvest, HarvestProduct, QuantityUnit, Reproduction, Treatment, UUID } from '../domain/types';

/**
 * Casos d'ús de les cures de les colònies i collites (Fase 5.2): tractaments, alimentació,
 * reproducció i collites. La interfície només parla amb aquest servei, mai amb `db`.
 * El servei també és l'únic camí per a les divisions: crea el rusc/nucli de destinació i
 * registra la divisió dins d'UNA sola transacció (o es guarda tot, o no es guarda res).
 */
export function createHusbandryService(database: ApiariDatabase, ctx: WriteContext) {
  const repos = createRepositories(database, ctx);

  /** Ruscos actius d'un apiari: són els destinataris de l'aplicació massiva. */
  const activeHivesOfApiary = async (apiaryId: UUID) => {
    const hives = await database.hives.where('apiaryId').equals(apiaryId).toArray();
    return hives.filter((h) => !h.deletedAt && h.status === 'active');
  };

  return {
    // ----- Tractaments -----
    async listTreatments(hiveId?: UUID): Promise<Treatment[]> {
      const rows = hiveId
        ? await database.treatments.where('hiveId').equals(hiveId).filter((t) => !t.deletedAt).toArray()
        : await repos.treatments.list();
      return rows.sort((a, b) => b.appliedOn.localeCompare(a.appliedOn) || b.createdAt.localeCompare(a.createdAt));
    },

    /** Aplica el mateix tractament a tots els ruscos actius d'un apiari, en una sola transacció. */
    async createTreatmentsForApiary(apiaryId: UUID, treatment: Omit<EditableFields<Treatment>, 'hiveId'>): Promise<Treatment[]> {
      const hives = await activeHivesOfApiary(apiaryId);
      if (hives.length === 0) throw new Error('Aquest apiari no té ruscos actius a tractar.');
      return repos.treatments.createMany(hives.map((h) => ({ ...treatment, hiveId: h.id })));
    },

    createTreatment: (input: EditableFields<Treatment>) => repos.treatments.create(input),
    updateTreatment: (id: UUID, patch: Partial<EditableFields<Treatment>>, expectedVersion?: number) => repos.treatments.update(id, patch, { expectedVersion }),
    removeTreatment: (id: UUID, expectedVersion?: number) => repos.treatments.remove(id, { expectedVersion }),
    restoreTreatment: (id: UUID) => repos.treatments.restore(id),

    // ----- Alimentació -----
    async listFeedings(hiveId?: UUID): Promise<Feeding[]> {
      const rows = hiveId
        ? await database.feedings.where('hiveId').equals(hiveId).filter((f) => !f.deletedAt).toArray()
        : await repos.feedings.list();
      return rows.sort((a, b) => b.fedOn.localeCompare(a.fedOn) || b.createdAt.localeCompare(a.createdAt));
    },

    /** Alimenta tots els ruscos actius d'un apiari amb el mateix producte, en una sola transacció. */
    async createFeedingsForApiary(apiaryId: UUID, feeding: Omit<EditableFields<Feeding>, 'hiveId'>): Promise<Feeding[]> {
      const hives = await activeHivesOfApiary(apiaryId);
      if (hives.length === 0) throw new Error('Aquest apiari no té ruscos actius per alimentar.');
      return repos.feedings.createMany(hives.map((h) => ({ ...feeding, hiveId: h.id })));
    },

    createFeeding: (input: EditableFields<Feeding>) => repos.feedings.create(input),
    updateFeeding: (id: UUID, patch: Partial<EditableFields<Feeding>>, expectedVersion?: number) => repos.feedings.update(id, patch, { expectedVersion }),
    removeFeeding: (id: UUID, expectedVersion?: number) => repos.feedings.remove(id, { expectedVersion }),
    restoreFeeding: (id: UUID) => repos.feedings.restore(id),

    // ----- Collites -----
    async listHarvests(apiaryId?: UUID): Promise<Harvest[]> {
      const rows = apiaryId
        ? await database.harvests.where('apiaryId').equals(apiaryId).filter((h) => !h.deletedAt).toArray()
        : await repos.harvests.list();
      return rows.sort((a, b) => b.harvestedOn.localeCompare(a.harvestedOn) || b.createdAt.localeCompare(a.createdAt));
    },

    /** Total collit per producte i unitat (només registres no eliminats). */
    async harvestTotals(apiaryId?: UUID): Promise<Array<{ product: HarvestProduct; unit: QuantityUnit; quantity: number }>> {
      const rows = await this.listHarvests(apiaryId);
      const totals = new Map<string, { product: HarvestProduct; unit: QuantityUnit; quantity: number }>();
      for (const h of rows) {
        const key = `${h.product}|${h.unit}`;
        const current = totals.get(key) ?? { product: h.product, unit: h.unit, quantity: 0 };
        current.quantity += h.quantity;
        totals.set(key, current);
      }
      return [...totals.values()].sort((a, b) => a.product.localeCompare(b.product) || b.quantity - a.quantity);
    },

    createHarvest: (input: EditableFields<Harvest>) => repos.harvests.create(input),
    updateHarvest: (id: UUID, patch: Partial<EditableFields<Harvest>>, expectedVersion?: number) => repos.harvests.update(id, patch, { expectedVersion }),
    removeHarvest: (id: UUID, expectedVersion?: number) => repos.harvests.remove(id, { expectedVersion }),
    restoreHarvest: (id: UUID) => repos.harvests.restore(id),

    // ----- Reproducció -----
    /** Divisions en les què un rusc participa, com a origen o com a destinació. */
    async listReproductions(hiveId?: UUID): Promise<Reproduction[]> {
      const rows = hiveId
        ? await database.reproductions.filter((r) => !r.deletedAt && (r.sourceHiveId === hiveId || r.destinationHiveId === hiveId)).toArray()
        : await repos.reproductions.list();
      return rows.sort((a, b) => b.performedOn.localeCompare(a.performedOn) || b.createdAt.localeCompare(a.createdAt));
    },

    createReproduction: (input: EditableFields<Reproduction>) => repos.reproductions.create(input),
    updateReproduction: (id: UUID, patch: Partial<EditableFields<Reproduction>>, expectedVersion?: number) => repos.reproductions.update(id, patch, { expectedVersion }),
    removeReproduction: (id: UUID, expectedVersion?: number) => repos.reproductions.remove(id, { expectedVersion }),
    restoreReproduction: (id: UUID) => repos.reproductions.restore(id),

    /**
     * Registra una divisió: si cal, crea el rusc/nucli de destinació i tot seguit l'esdeveniment.
     * Tot dins d'UNA transacció: si la divisió no es pot registrar, tampoc es crea el rusc nou.
     */
    async registerDivision(input: {
      sourceHiveId: UUID;
      performedOn: string;
      broodFrames: number;
      queenNote: string;
      notes: string;
      destination:
        | { mode: 'existing'; hiveId: UUID }
        | { mode: 'new'; code: string; kind: ColonyKind; apiaryId: UUID | null };
    }): Promise<{ destinationHiveId: UUID; reproduction: Reproduction }> {
      return database.transaction('rw', [database.hives, database.apiaries, database.reproductions, database.changeLog], async () => {
        const source = await database.hives.get(input.sourceHiveId);
        const origin = source ? `Divisió del rusc ${source.code}` : 'Divisió';
        const destinationHiveId = input.destination.mode === 'new'
          ? (await repos.hives.create({
            code: input.destination.code, apiaryId: input.destination.apiaryId, kind: input.destination.kind,
            strength: 'weak', status: 'active', origin,
            registeredOn: input.performedOn, qrCode: null, notes: '',
          })).id
          : input.destination.hiveId;
        const reproduction = await repos.reproductions.create({
          sourceHiveId: input.sourceHiveId,
          destinationHiveId,
          performedOn: input.performedOn,
          broodFrames: input.broodFrames,
          queenNote: input.queenNote,
          notes: input.notes,
        });
        return { destinationHiveId, reproduction };
      });
    },

    // ----- Nuclis -----
    /** Nuclis actius de l'explotació (colònies petites que poden créixer com a ruscos). */
    async listNuclei(): Promise<Array<{ id: UUID; code: string; apiaryId: UUID | null; version: number }>> {
      const rows = await database.hives.where('kind').equals('nucleus').filter((h) => !h.deletedAt && h.status === 'active').toArray();
      return rows.map(({ id, code, apiaryId, version }) => ({ id, code, apiaryId, version }));
    },

    /** Un nucli que ha crescut passa a ser un rusc: conserva identificador i historial. */
    promoteNucleus: (id: UUID, expectedVersion: number) => repos.hives.update(id, { kind: 'hive' }, { expectedVersion }),
  };
}

export type HusbandryService = ReturnType<typeof createHusbandryService>;

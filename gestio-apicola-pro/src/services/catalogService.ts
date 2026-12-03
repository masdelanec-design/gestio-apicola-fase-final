import Dexie from 'dexie';
import type { ApiariDatabase } from '../data/db';
import { createRepositories } from '../data/repositories';
import type { EditableFields, WriteContext } from '../data/repository';
import { buildActivity, buildHistory, type ActivityDetail, type ActivityItem, type HistoryItem, QUEEN_STATUS_LABELS, FEEDING_KIND_LABELS, TREATMENT_TARGET_LABELS, TREATMENT_METHOD_LABELS } from '../domain/history';
import { fold, naturalCompare } from '../domain/text';
import { QUEEN_COLOR_LABELS, normalizeQueenColor, withQueenColor } from '../domain/types';
import type { Apiary, ChangeLogEntry, EntityName, Feeding, Harvest, Hive, Queen, Reproduction, Treatment, UUID, Worker } from '../domain/types';

export interface ApiarySummary { apiary: Apiary; hives: number; nuclei: number }
/**
 * Darreres actuacions d'un apiari (v0.12.0). Els tractaments i les alimentacions són de rusc: s'atribueixen a
 * l'apiari on és ara el rusc (el model no guarda l'historial dels trasllats). `hives` compta els ruscos que van
 * rebre el mateix tractament o alimentació aquell dia (p. ex. quan s'aplica a tot l'apiari).
 */
/**
 * Divisions d'un rusc o nucli (v0.12.0), per al llistat de ruscos: les fetes a partir d'ell (origen) i la
 * darrera de la qual ha rebut quadres (destí: nucli format per divisió o rusc reforçat).
 */
export interface HiveDivisions {
  asSource: { count: number; lastOn: string; lastDestinationCode: string | null } | null;
  asDestination: { performedOn: string; sourceCode: string | null } | null;
}
export interface ApiaryLatest {
  treatment: { product: string; target: Treatment['target']; appliedOn: string; hives: number } | null;
  feeding: { kind: Feeding['kind']; fedOn: string; amount: number; unit: Feeding['unit']; hives: number } | null;
  /** Darrera revisió general de l'apiari (visita). */
  inspection: { inspectedAt: string; workPerformed: string } | null;
}
export interface HiveRow { hive: Hive; apiaryName: string | null }
export interface QueenRow { queen: Queen; hiveCode: string | null }
export interface TreatmentRow { treatment: Treatment; hiveCode: string | null }
export interface FeedingRow { feeding: Feeding; hiveCode: string | null }
export interface HarvestRow { harvest: Harvest; apiaryName: string | null }
export interface ReproductionRow { reproduction: Reproduction; sourceCode: string | null; destinationCode: string | null }
export interface SearchResults { apiaries: Apiary[]; hives: HiveRow[]; queens: QueenRow[]; treatments: TreatmentRow[]; feedings: FeedingRow[]; workers: Worker[] }

export const SEARCH_LIMIT = 100;

/**
 * Casos d'ús d'apiaris i ruscos: consultes, escriptures (sempre a través dels repositoris), cerca global i historial.
 * La interfície només parla amb aquest servei.
 */
export function createCatalogService(database: ApiariDatabase, ctx: WriteContext) {
  const repos = createRepositories(database, ctx);

  const activeApiaries = async (): Promise<Apiary[]> =>
    (await repos.apiaries.list()).sort((a, b) => naturalCompare(a.name, b.name));

  const withApiaryNames = async (hives: Hive[]): Promise<HiveRow[]> => {
    const names = new Map((await repos.apiaries.list({ includeDeleted: true })).map((a) => [a.id, a.name]));
    return hives
      .map((hive) => ({ hive, apiaryName: hive.apiaryId ? names.get(hive.apiaryId) ?? null : null }))
      .sort((a, b) => naturalCompare(a.hive.code, b.hive.code));
  };

  const historyNames = async () => {
    const [apiaries, hives, queens, workers] = await Promise.all([
      repos.apiaries.list({ includeDeleted: true }),
      repos.hives.list({ includeDeleted: true }),
      repos.queens.list({ includeDeleted: true }),
      repos.workers.list({ includeDeleted: true }),
    ]);
    const apiaryName = new Map(apiaries.map((a) => [a.id, a.name]));
    const hiveCode = new Map(hives.map((h) => [h.id, h.code]));
    const queenName = new Map(queens.map((q) => [q.id, q.identifier || '(sense marcatge)']));
    const workerName = new Map(workers.map((w) => [w.id, w.name]));
    return {
      apiary: (id: UUID) => apiaryName.get(id) ?? '(desconegut)',
      hive: (id: UUID) => hiveCode.get(id) ?? '(desconegut)',
      queen: (id: UUID) => queenName.get(id) ?? '(desconeguda)',
      worker: (id: UUID) => workerName.get(id) ?? '(desconegut)',
    };
  };

  const entriesOf = (entity: 'apiary' | 'hive', id: UUID): Promise<ChangeLogEntry[]> =>
    database.changeLog.where('[entity+entityId]').equals([entity, id]).toArray();

  /** Entrades del registre de canvis d'un conjunt de registres de la mateixa entitat. */
  const entriesOfMany = async (entity: EntityName, ids: UUID[]): Promise<ChangeLogEntry[]> => {
    if (ids.length === 0) return [];
    const keys = ids.map((entityId) => [entity, entityId] as [string, string]);
    keys.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0));
    return database.changeLog.where('[entity+entityId]').anyOf(keys).toArray();
  };

  /**
   * Historial complet d'un rusc: els seus propis canvis i els esdeveniments de les seues reines,
   * tractaments, alimentacions, divisions i fotografies.
   */
  const hiveHistoryOf = async (id: UUID): Promise<HistoryItem[]> => {
    const [own, queenIds, treatmentIds, feedingIds, reproductionIds, photoIds] = await Promise.all([
      entriesOf('hive', id),
      database.queens.where('hiveId').equals(id).primaryKeys(),
      database.treatments.where('hiveId').equals(id).primaryKeys(),
      database.feedings.where('hiveId').equals(id).primaryKeys(),
      database.reproductions.filter((r) => r.sourceHiveId === id || r.destinationHiveId === id).primaryKeys(),
      database.photos.where('targetId').equals(id).primaryKeys(),
    ]);
    const related = await Promise.all([
      entriesOfMany('queen', queenIds),
      entriesOfMany('treatment', treatmentIds),
      entriesOfMany('feeding', feedingIds),
      entriesOfMany('reproduction', reproductionIds),
      entriesOfMany('photo', photoIds),
    ]);
    return buildHistory([...own, ...related.flat()], await historyNames());
  };

  return {
    // ----- Consultes -----
    getApiary: (id: UUID) => repos.apiaries.get(id),
    getHive: (id: UUID) => repos.hives.get(id),
    getQueen: async (id: UUID) => { const q = await repos.queens.get(id); return q ? withQueenColor(q) : q; },
    listActiveApiaries: activeApiaries,

    async listQueens(hiveId?: UUID): Promise<Queen[]> {
      const rows = hiveId
        ? await database.queens.where('hiveId').equals(hiveId).filter((q) => !q.deletedAt).toArray()
        : await repos.queens.list();
      return rows.map(withQueenColor).sort((a, b) => b.introducedOn.localeCompare(a.introducedOn) || b.createdAt.localeCompare(a.createdAt));
    },

    /** Reina activa (no esborrada) d'un rusc o nucli, si n'hi ha; `null` si no en té. */
    async getActiveQueen(hiveId: UUID): Promise<Queen | null> {
      const queen = await database.queens
        .where('hiveId').equals(hiveId)
        .filter((q) => !q.deletedAt && q.status === 'active')
        .first();
      return queen ? withQueenColor(queen) : null;
    },

    /** Mapa rusc/nucli → reina activa, per mostrar el color de la reina als llistats sense consultes per fila. */
    async activeQueensByHive(): Promise<Map<UUID, Queen>> {
      const queens = await database.queens.filter((q) => !q.deletedAt && q.status === 'active').toArray();
      return new Map(queens.map((q) => [q.hiveId, withQueenColor(q)]));
    },

    /**
     * Darrer tractament, darrera alimentació i darrera visita (revisió) de cada apiari, per al llistat i la fitxa.
     * Només llegeix: no crea ni modifica cap registre. Exclou els registres i els ruscos de la paperera.
     */
    async latestActivityByApiary(): Promise<Map<UUID, ApiaryLatest>> {
      const [hives, treatments, feedings, inspections] = await Promise.all([
        database.hives.filter((h) => !h.deletedAt && !!h.apiaryId).toArray(),
        database.treatments.filter((t) => !t.deletedAt).toArray(),
        database.feedings.filter((f) => !f.deletedAt).toArray(),
        database.inspections.filter((i) => !i.deletedAt && !!i.apiaryId).toArray(),
      ]);
      const apiaryOfHive = new Map(hives.map((h) => [h.id, h.apiaryId as UUID]));
      const result = new Map<UUID, ApiaryLatest>();
      const entry = (apiaryId: UUID) => {
        let e = result.get(apiaryId);
        if (!e) { e = { treatment: null, feeding: null, inspection: null }; result.set(apiaryId, e); }
        return e;
      };
      /** El més recent per data de realització i, a igualtat de dia, per la creació del registre. */
      const newest = <T extends { createdAt: string }>(rows: T[], day: (r: T) => string) =>
        rows.reduce<T | null>((best, r) => (!best || day(r) > day(best) || (day(r) === day(best) && r.createdAt > best.createdAt) ? r : best), null);
      const byApiary = <T extends { hiveId: UUID }>(rows: T[]) => {
        const map = new Map<UUID, T[]>();
        for (const r of rows) {
          const apiaryId = apiaryOfHive.get(r.hiveId);
          if (apiaryId) map.set(apiaryId, [...(map.get(apiaryId) ?? []), r]);
        }
        return map;
      };
      for (const [apiaryId, rows] of byApiary(treatments)) {
        const t = newest(rows, (r) => r.appliedOn)!;
        const same = new Set(rows.filter((r) => r.appliedOn === t.appliedOn && r.product === t.product).map((r) => r.hiveId));
        entry(apiaryId).treatment = { product: t.product, target: t.target, appliedOn: t.appliedOn, hives: same.size };
      }
      for (const [apiaryId, rows] of byApiary(feedings)) {
        const f = newest(rows, (r) => r.fedOn)!;
        const same = new Set(rows.filter((r) => r.fedOn === f.fedOn && r.kind === f.kind).map((r) => r.hiveId));
        entry(apiaryId).feeding = { kind: f.kind, fedOn: f.fedOn, amount: f.amount, unit: f.unit, hives: same.size };
      }
      for (const i of inspections) {
        const e = entry(i.apiaryId as UUID);
        if (!e.inspection || i.inspectedAt > e.inspection.inspectedAt) e.inspection = { inspectedAt: i.inspectedAt, workPerformed: i.workPerformed };
      }
      return result;
    },

    /** Divisions de cada rusc o nucli (només lectura; exclou les divisions a la paperera). */
    async divisionsByHive(): Promise<Map<UUID, HiveDivisions>> {
      const [reproductions, hives] = await Promise.all([
        database.reproductions.filter((r) => !r.deletedAt).toArray(),
        database.hives.toArray(),
      ]);
      const codeOf = new Map(hives.map((h) => [h.id, h.code]));
      const sorted = reproductions.sort((a, b) => b.performedOn.localeCompare(a.performedOn) || b.createdAt.localeCompare(a.createdAt));
      const result = new Map<UUID, HiveDivisions>();
      const entry = (hiveId: UUID) => {
        let e = result.get(hiveId);
        if (!e) { e = { asSource: null, asDestination: null }; result.set(hiveId, e); }
        return e;
      };
      // Ordenades de més recent a més antiga: la primera que es troba és la darrera.
      for (const r of sorted) {
        const source = entry(r.sourceHiveId);
        if (source.asSource) source.asSource.count += 1;
        else source.asSource = { count: 1, lastOn: r.performedOn, lastDestinationCode: codeOf.get(r.destinationHiveId) ?? null };
        const destination = entry(r.destinationHiveId);
        if (!destination.asDestination) destination.asDestination = { performedOn: r.performedOn, sourceCode: codeOf.get(r.sourceHiveId) ?? null };
      }
      return result;
    },

    async listApiaries(): Promise<ApiarySummary[]> {
      const [apiaries, hives] = await Promise.all([activeApiaries(), repos.hives.list()]);
      const counts = new Map<UUID, { hives: number; nuclei: number }>();
      for (const h of hives) {
        if (h.status !== 'active' || !h.apiaryId) continue;
        const c = counts.get(h.apiaryId) ?? { hives: 0, nuclei: 0 };
        if (h.kind === 'nucleus') c.nuclei += 1; else c.hives += 1;
        counts.set(h.apiaryId, c);
      }
      return apiaries.map((apiary) => ({ apiary, ...(counts.get(apiary.id) ?? { hives: 0, nuclei: 0 }) }));
    },

    async listHives(): Promise<HiveRow[]> {
      return withApiaryNames(await repos.hives.list());
    },

    async listTrash(): Promise<{
      apiaries: Apiary[];
      hives: HiveRow[];
      queens: QueenRow[];
      treatments: TreatmentRow[];
      feedings: FeedingRow[];
      harvests: HarvestRow[];
      reproductions: ReproductionRow[];
      workers: Worker[];
    }> {
      const [apiaries, hives, queens, treatments, feedings, harvests, reproductions, workers] = await Promise.all([
        database.apiaries.filter((a) => !!a.deletedAt).toArray(),
        database.hives.filter((h) => !!h.deletedAt).toArray(),
        database.queens.filter((q) => !!q.deletedAt).toArray(),
        database.treatments.filter((t) => !!t.deletedAt).toArray(),
        database.feedings.filter((f) => !!f.deletedAt).toArray(),
        database.harvests.filter((h) => !!h.deletedAt).toArray(),
        database.reproductions.filter((r) => !!r.deletedAt).toArray(),
        database.workers.filter((w) => !!w.deletedAt).toArray(),
      ]);
      const hiveCodes = new Map((await repos.hives.list({ includeDeleted: true })).map((h) => [h.id, h.code]));
      const apiaryNames = new Map((await repos.apiaries.list({ includeDeleted: true })).map((a) => [a.id, a.name]));
      return {
        apiaries: apiaries.sort((a, b) => naturalCompare(a.name, b.name)),
        hives: await withApiaryNames(hives),
        queens: queens
          .map((queen) => ({ queen, hiveCode: hiveCodes.get(queen.hiveId) ?? null }))
          .sort((a, b) => b.queen.introducedOn.localeCompare(a.queen.introducedOn)),
        treatments: treatments
          .map((treatment) => ({ treatment, hiveCode: hiveCodes.get(treatment.hiveId) ?? null }))
          .sort((a, b) => b.treatment.appliedOn.localeCompare(a.treatment.appliedOn)),
        feedings: feedings
          .map((feeding) => ({ feeding, hiveCode: hiveCodes.get(feeding.hiveId) ?? null }))
          .sort((a, b) => b.feeding.fedOn.localeCompare(a.feeding.fedOn)),
        harvests: harvests
          .map((harvest) => ({ harvest, apiaryName: apiaryNames.get(harvest.apiaryId) ?? null }))
          .sort((a, b) => b.harvest.harvestedOn.localeCompare(a.harvest.harvestedOn)),
        reproductions: reproductions
          .map((reproduction) => ({
            reproduction,
            sourceCode: hiveCodes.get(reproduction.sourceHiveId) ?? null,
            destinationCode: hiveCodes.get(reproduction.destinationHiveId) ?? null,
          }))
          .sort((a, b) => b.reproduction.performedOn.localeCompare(a.reproduction.performedOn)),
        workers: workers.sort((a, b) => naturalCompare(a.name, b.name)),
      };
    },

    /** Cerca global: tots els mots han d'aparèixer (sense mirar accents ni majúscules) en algun camp del registre. */
    async search(query: string): Promise<SearchResults> {
      const tokens = fold(query).split(/\s+/).filter(Boolean);
      if (tokens.length === 0) return { apiaries: [], hives: [], queens: [], treatments: [], feedings: [], workers: [] };
      const matches = (text: string) => tokens.every((t) => text.includes(t));
      const [apiaries, hives, queens, treatments, feedings, workers] = await Promise.all([
        activeApiaries(),
        this.listHives(),
        repos.queens.list(),
        repos.treatments.list(),
        repos.feedings.list(),
        this.listWorkers({ includeInactive: true }),
      ]);
      const hiveCode = new Map(hives.map(({ hive }) => [hive.id, hive.code]));
      const rowOf = <T extends { hiveId: UUID }>(record: T): { record: T; hiveCode: string | null } => ({
        record, hiveCode: hiveCode.get(record.hiveId) ?? null,
      });
      return {
        apiaries: apiaries.filter((a) => matches(fold(`${a.name} ${a.manager} ${a.notes}`))).slice(0, SEARCH_LIMIT),
        hives: hives
          .filter(({ hive, apiaryName }) => matches(fold(`${hive.code} ${hive.origin} ${hive.qrCode ?? ''} ${hive.notes} ${apiaryName ?? ''}`)))
          .slice(0, SEARCH_LIMIT),
        queens: queens
          .map((queen) => rowOf(queen))
          .filter(({ record, hiveCode }) => matches(fold(`${record.identifier} ${record.origin} ${record.geneticLine} ${record.notes} ${hiveCode ?? ''}`)))
          .slice(0, SEARCH_LIMIT)
          .map(({ record, hiveCode }) => ({ queen: record, hiveCode })),
        treatments: treatments
          .map((treatment) => rowOf(treatment))
          .filter(({ record, hiveCode }) => matches(fold(`${record.product} ${record.dose} ${record.notes} ${hiveCode ?? ''} ${TREATMENT_TARGET_LABELS[record.target] ?? ''} ${TREATMENT_METHOD_LABELS[record.method] ?? ''}`)))
          .slice(0, SEARCH_LIMIT)
          .map(({ record, hiveCode }) => ({ treatment: record, hiveCode })),
        feedings: feedings
          .map((feeding) => rowOf(feeding))
          .filter(({ record, hiveCode }) => matches(fold(`${FEEDING_KIND_LABELS[record.kind] ?? ''} ${record.notes} ${hiveCode ?? ''} ${record.amount} ${record.unit}`)))
          .slice(0, SEARCH_LIMIT)
          .map(({ record, hiveCode }) => ({ feeding: record, hiveCode })),
        workers: workers
          .filter((worker) => matches(fold(`${worker.name} ${worker.phone} ${worker.notes}`)))
          .slice(0, SEARCH_LIMIT),
      };
    },

    /**
     * Historial complet d'un rusc: els seus propis canvis i els esdeveniments de les seues reines,
     * tractaments, alimentacions, divisions i fotografies.
     */
    hiveHistory: (id: UUID): Promise<HistoryItem[]> => hiveHistoryOf(id),

    /**
     * Línia temporal d'activitat de la fitxa del rusc (v0.12.0): el mateix historial del rusc, sense afegir
     * ni inventar cap esdeveniment, amb la data de realització i un resum de cada alta. Les revisions i
     * incidències generals d'apiari no hi apareixen: pertanyen a l'apiari, no a cap rusc concret.
     */
    async hiveActivity(id: UUID): Promise<ActivityItem[]> {
      const items = await hiveHistoryOf(id);
      const idsOf = (entity: EntityName) => [...new Set(items.filter((i) => i.entity === entity && i.operation === 'create').map((i) => i.entityId))];
      const [hives, queens, treatments, feedings, reproductions, photos] = await Promise.all([
        database.hives.bulkGet(idsOf('hive')),
        database.queens.bulkGet(idsOf('queen')),
        database.treatments.bulkGet(idsOf('treatment')),
        database.feedings.bulkGet(idsOf('feeding')),
        database.reproductions.bulkGet(idsOf('reproduction')),
        database.photos.bulkGet(idsOf('photo')),
      ]);
      const details = new Map<string, ActivityDetail>();
      const put = (entity: EntityName, recordId: UUID, performedOn: string | null, parts: (string | null | undefined | false)[]) =>
        details.set(`${entity}:${recordId}`, { performedOn, detail: parts.filter((p): p is string => !!p && p.trim() !== '').join(' · ') });
      for (const h of hives) if (h) put('hive', h.id, h.registeredOn || null, [h.origin]);
      for (const q of queens) if (q) put('queen', q.id, q.introducedOn || null, [
        q.identifier ? `Marcatge ${q.identifier}` : 'Sense marcatge',
        normalizeQueenColor(q.color) !== 'none' ? `Color ${QUEEN_COLOR_LABELS[normalizeQueenColor(q.color)].toLowerCase()}` : null,
        `Estat: ${QUEEN_STATUS_LABELS[q.status] ?? q.status}`,
      ]);
      for (const t of treatments) if (t) put('treatment', t.id, t.appliedOn || null, [
        t.product, TREATMENT_TARGET_LABELS[t.target], t.dose,
        t.completedOn ? `Finalitzat el ${t.completedOn}` : null,
      ]);
      for (const f of feedings) if (f) put('feeding', f.id, f.fedOn || null, [
        FEEDING_KIND_LABELS[f.kind], `${f.amount} ${f.unit}`, f.notes,
      ]);
      for (const r of reproductions) if (r) put('reproduction', r.id, r.performedOn || null, [
        r.sourceHiveId === id ? 'Divisió d\'aquest rusc' : 'Formació a partir d\'una divisió',
        `${r.broodFrames} quadres de cria`, r.queenNote,
      ]);
      for (const ph of photos) if (ph) put('photo', ph.id, ph.capturedOn || null, [ph.notes]);
      return buildActivity(items, details);
    },

    /** Activitat d'un apiari: els seus propis canvis, els dels ruscos que hi han passat i les seves fotografies. */
    async apiaryHistory(id: UUID): Promise<HistoryItem[]> {
      const [own, hiveEntries, photoEntries] = await Promise.all([
        entriesOf('apiary', id),
        database.changeLog.where('[entity+entityId]').between(['hive', Dexie.minKey], ['hive', Dexie.maxKey]).toArray(),
        entriesOfMany('photo', [id]),
      ]);
      return buildHistory([...own, ...hiveEntries, ...photoEntries], await historyNames()).filter((item) => item.apiaryIds.includes(id));
    },

    /** Rusc pel valor del seu codi QR (lectura amb la càmera, Fase 8). */
    async findHiveByQrCode(code: string): Promise<Hive | null> {
      const trimmed = code.trim();
      if (!trimmed) return null;
      const hive = await database.hives.where('qrCode').equals(trimmed).filter((h) => !h.deletedAt).first();
      return hive ?? null;
    },

    // Treballadors (Fase 6): consultes per a llistats i la paperera; l'alta i l'edició, al mòdul «Treballadors».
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
    restoreWorker: (id: UUID) => repos.workers.restore(id),

    // ----- Escriptures -----
    createApiary: (input: EditableFields<Apiary>) => repos.apiaries.create(input),
    updateApiary: (id: UUID, patch: Partial<EditableFields<Apiary>>, expectedVersion?: number) => repos.apiaries.update(id, patch, { expectedVersion }),
    removeApiary: (id: UUID, expectedVersion?: number) => repos.apiaries.remove(id, { expectedVersion }),
    restoreApiary: (id: UUID) => repos.apiaries.restore(id),

    createHive: (input: EditableFields<Hive>) => repos.hives.create(input),
    createHives: (inputs: EditableFields<Hive>[]) => repos.hives.createMany(inputs),
    updateHive: (id: UUID, patch: Partial<EditableFields<Hive>>, expectedVersion?: number) => repos.hives.update(id, patch, { expectedVersion }),
    /** El rusc conserva identificador i historial: només canvia `apiaryId`. */
    moveHive: (id: UUID, apiaryId: UUID | null, expectedVersion?: number) => repos.hives.update(id, { apiaryId }, { expectedVersion }),
    removeHive: (id: UUID, expectedVersion?: number) => repos.hives.remove(id, { expectedVersion }),
    restoreHive: (id: UUID) => repos.hives.restore(id),

    createQueen: (input: EditableFields<Queen>) => repos.queens.create(input),
    updateQueen: (id: UUID, patch: Partial<EditableFields<Queen>>, expectedVersion?: number) => repos.queens.update(id, patch, { expectedVersion }),
    removeQueen: (id: UUID, expectedVersion?: number) => repos.queens.remove(id, { expectedVersion }),
    restoreQueen: (id: UUID) => repos.queens.restore(id),

    // Restauracions des de la paperera per als registres de la Fase 5.2 (l'eliminació es fa des del seu mòdul).
    restoreTreatment: (id: UUID) => repos.treatments.restore(id),
    restoreFeeding: (id: UUID) => repos.feedings.restore(id),
    restoreHarvest: (id: UUID) => repos.harvests.restore(id),
    restoreReproduction: (id: UUID) => repos.reproductions.restore(id),
  };
}

export type CatalogService = ReturnType<typeof createCatalogService>;

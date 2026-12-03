import { BackupError } from '../domain/errors';
import { newUuid, nowIso } from '../domain/ids';
import type { ISODateTime, PhotoDto, Snapshot, UUID } from '../domain/types';
import { dtoToPhoto, photoToDto } from '../domain/photos';
import { upgradeApiaryToV3, upgradeHiveToV3 } from '../domain/upgrades';
import { validateApiary, validateHive, validateQueen, validateTreatment, validateFeeding, validateHarvest, validateReproduction, validateWorker, validatePhoto } from '../domain/validation';
import { isZip, makeZip, readZip } from '../platform/zip';
import type { ApiariDatabase } from './db';
import { logOperation } from './operationLog';

/**
 * Còpia de seguretat completa de les dades en un fitxer ZIP amb la còpia JSON i la seva suma
 * de verificació SHA-256 (des de la Fase 7 es comprimeix; abans era un JSON en clar, que encara
 * s'accepta en importar). Des de la Fase 8 hi van les fotografies: el Blob comprimit de cada
 * fotografia es serialitza com a base64 dins del JSON (amb la resta de camps iguals).
 * La taula `meta` NO s'inclou: la identitat del dispositiu és del dispositiu, no de les dades.
 */
export const BACKUP_FORMAT = 'gestio-apicola-backup';
export const BACKUP_FORMAT_VERSION = 1;
export const BACKUP_TABLES = ['apiaries', 'hives', 'changeLog', 'inspections', 'incidents', 'queens', 'treatments', 'feedings', 'harvests', 'reproductions', 'workers', 'photos'] as const;
export const MAX_SNAPSHOTS = 3;

export type BackupTable = (typeof BACKUP_TABLES)[number];
export type BackupData = Record<BackupTable, unknown[]>;
export type DataCounts = Record<BackupTable, number>;

export interface BackupFile {
  format: typeof BACKUP_FORMAT;
  formatVersion: number;
  schemaVersion: number;
  appVersion: string;
  createdAt: ISODateTime;
  deviceId: UUID;
  counts: DataCounts;
  checksum: { algorithm: 'SHA-256'; value: string };
  data: BackupData;
}

export interface BackupInfo {
  deviceId: UUID;
  appVersion: string;
  schemaVersion: number;
  createdAt?: ISODateTime;
}

type Rec = Record<string, unknown>;
const isRecord = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v);

export async function sha256Hex(text: string): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) throw new BackupError('Aquest context no permet calcular la suma de verificació (cal https o localhost).');
  const digest = await subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export const countsOf = (data: Record<string, unknown[]>): DataCounts => ({
  apiaries: data.apiaries?.length ?? 0,
  hives: data.hives?.length ?? 0,
  changeLog: data.changeLog?.length ?? 0,
  inspections: data.inspections?.length ?? 0,
  incidents: data.incidents?.length ?? 0,
  queens: data.queens?.length ?? 0,
  treatments: data.treatments?.length ?? 0,
  feedings: data.feedings?.length ?? 0,
  harvests: data.harvests?.length ?? 0,
  reproductions: data.reproductions?.length ?? 0,
  workers: data.workers?.length ?? 0,
  photos: data.photos?.length ?? 0,
});

const hasRecords = (counts: DataCounts): boolean => BACKUP_TABLES.some((t) => counts[t] > 0);

/** Lectura sense transacció pròpia: s'usa dins d'una transacció ja oberta. Les fotos es serialitzen (base64). */
async function readTables(database: ApiariDatabase): Promise<BackupData> {
  return {
    apiaries: await database.apiaries.toArray(),
    hives: await database.hives.toArray(),
    changeLog: await database.changeLog.toArray(),
    inspections: await database.inspections.toArray(),
    incidents: await database.incidents.toArray(),
    queens: await database.queens.toArray(),
    treatments: await database.treatments.toArray(),
    feedings: await database.feedings.toArray(),
    harvests: await database.harvests.toArray(),
    reproductions: await database.reproductions.toArray(),
    workers: await database.workers.toArray(),
    photos: await Promise.all((await database.photos.toArray()).map(photoToDto)),
  };
}

/** Lectura consistent: totes les taules es llegeixen d'una sola transacció (en array, perquè hi ha més de set taules). */
export function readData(database: ApiariDatabase): Promise<BackupData> {
  return database.transaction('r', [database.apiaries, database.hives, database.changeLog, database.inspections, database.incidents, database.queens, database.treatments, database.feedings, database.harvests, database.reproductions, database.workers, database.photos], () => readTables(database));
}

export async function makeBackupFile(data: BackupData, info: BackupInfo): Promise<BackupFile> {
  return {
    format: BACKUP_FORMAT,
    formatVersion: BACKUP_FORMAT_VERSION,
    schemaVersion: info.schemaVersion,
    appVersion: info.appVersion,
    createdAt: info.createdAt ?? nowIso(),
    deviceId: info.deviceId,
    counts: countsOf(data),
    checksum: { algorithm: 'SHA-256', value: await sha256Hex(JSON.stringify(data)) },
    data,
  };
}

export async function createBackup(database: ApiariDatabase, info: Omit<BackupInfo, 'schemaVersion'>): Promise<BackupFile> {
  const data = await readData(database);
  const backup = await makeBackupFile(data, { ...info, schemaVersion: database.verno });
  await logOperation(database, 'backup_created', 'Còpia de seguretat creada.', { counts: backup.counts });
  return backup;
}

const MAX_PROBLEMS = 20;

function validateData(data: BackupData): string[] {
  const problems: string[] = [];
  const add = (message: string) => { problems.push(message); };
  const apiaryIds = new Set<string>();

  for (const r of data.apiaries) {
    const id = isRecord(r) ? String(r.id) : '?';
    if (apiaryIds.has(id)) add(`Apiari duplicat (${id}).`);
    apiaryIds.add(id);
    for (const e of validateApiary(r)) add(`Apiari ${id}: ${e.message}`);
  }
  const workerIds = new Set<string>();
  for (const r of data.workers) {
    const id = isRecord(r) ? String(r.id) : '?';
    if (workerIds.has(id)) add(`Treballador duplicat (${id}).`);
    workerIds.add(id);
    for (const e of validateWorker(r)) add(`Treballador ${id}: ${e.message}`);
  }
  for (const r of data.apiaries) {
    if (isRecord(r) && typeof r.responsibleWorkerId === 'string' && !workerIds.has(r.responsibleWorkerId)) {
      add(`Apiari ${String(r.id)}: el treballador responsable no és a la còpia.`);
    }
  }
  const hiveIds = new Set<string>();
  for (const r of data.hives) {
    const id = isRecord(r) ? String(r.id) : '?';
    if (hiveIds.has(id)) add(`Rusc duplicat (${id}).`);
    hiveIds.add(id);
    for (const e of validateHive(r)) add(`Rusc ${id}: ${e.message}`);
    if (isRecord(r) && typeof r.apiaryId === 'string' && !apiaryIds.has(r.apiaryId)) add(`Rusc ${id}: l'apiari ${r.apiaryId} no és a la còpia.`);
  }
  const queenIds = new Set<string>();
  const activeQueens = new Set<string>();
  for (const r of data.queens) {
    const id = isRecord(r) ? String(r.id) : '?';
    if (queenIds.has(id)) add(`Reina duplicada (${id}).`);
    queenIds.add(id);
    for (const e of validateQueen(r)) add(`Reina ${id}: ${e.message}`);
    if (isRecord(r)) {
      if (!hiveIds.has(String(r.hiveId))) add(`Reina ${id}: el rusc associat no és a la còpia.`);
      if (r.status === 'active' && !r.deletedAt) {
        const hiveId = String(r.hiveId);
        if (activeQueens.has(hiveId)) add(`El rusc ${hiveId} té més d'una reina activa.`);
        activeQueens.add(hiveId);
      }
    }
  }
  for (const r of data.treatments) {
    const id = isRecord(r) ? String(r.id) : '?';
    for (const e of validateTreatment(r)) add(`Tractament ${id}: ${e.message}`);
    if (isRecord(r) && !hiveIds.has(String(r.hiveId))) add(`Tractament ${id}: el rusc associat no és a la còpia.`);
  }
  for (const r of data.feedings) {
    const id = isRecord(r) ? String(r.id) : '?';
    for (const e of validateFeeding(r)) add(`Alimentació ${id}: ${e.message}`);
    if (isRecord(r) && !hiveIds.has(String(r.hiveId))) add(`Alimentació ${id}: el rusc associat no és a la còpia.`);
  }
  for (const r of data.harvests) {
    const id = isRecord(r) ? String(r.id) : '?';
    for (const e of validateHarvest(r)) add(`Collita ${id}: ${e.message}`);
    if (isRecord(r) && !apiaryIds.has(String(r.apiaryId))) add(`Collita ${id}: l'apiari associat no és a la còpia.`);
  }
  for (const r of data.reproductions) {
    const id = isRecord(r) ? String(r.id) : '?';
    for (const e of validateReproduction(r)) add(`Divisió ${id}: ${e.message}`);
    if (isRecord(r)) {
      if (!hiveIds.has(String(r.sourceHiveId))) add(`Divisió ${id}: el rusc d'origen no és a la còpia.`);
      if (!hiveIds.has(String(r.destinationHiveId))) add(`Divisió ${id}: la destinació no és a la còpia.`);
    }
  }
  // ---- Fase 8: fotografies ----
  for (const r of data.photos) {
    const id = isRecord(r) ? String(r.id) : '?';
    for (const e of validatePhoto(r)) add(`Fotografia ${id}: ${e.message}`);
    if (isRecord(r)) {
      const present = r.kind === 'hive' ? hiveIds.has(String(r.targetId)) : apiaryIds.has(String(r.targetId));
      if (!present) add(`Fotografia ${id}: l'apiari o rusc al qual pertany no és a la còpia.`);
    }
  }
  for (const r of data.changeLog) {
    const ok = isRecord(r) && typeof r.id === 'string' && typeof r.entityId === 'string' &&
      ['apiary', 'hive', 'queen', 'treatment', 'feeding', 'harvest', 'reproduction', 'worker', 'photo'].includes(r.entity as string) &&
      ['create', 'update', 'delete', 'restore'].includes(r.operation as string) &&
      Number.isInteger(r.version);
    if (!ok) add(`Entrada del registre de canvis no vàlida (${isRecord(r) ? String(r.id) : '?'}).`);
  }
  return problems.length > MAX_PROBLEMS
    ? [...problems.slice(0, MAX_PROBLEMS), `… i ${problems.length - MAX_PROBLEMS} problemes més.`]
    : problems;
}

/** Valida el fitxer abans de tocar res: format, versions, suma de verificació i cada registre. */
export async function parseBackup(text: string, currentSchema: number): Promise<BackupFile> {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new BackupError('El fitxer no és una còpia de seguretat vàlida (no és JSON).');
  }
  if (!isRecord(raw) || raw.format !== BACKUP_FORMAT) throw new BackupError('El fitxer no és una còpia de Gestió Apícola Pro.');
  if (typeof raw.formatVersion !== 'number' || raw.formatVersion > BACKUP_FORMAT_VERSION) {
    throw new BackupError('La còpia s\'ha creat amb una versió més nova de l\'aplicació. Actualitza l\'aplicació per llegir-la.');
  }
  if (typeof raw.schemaVersion !== 'number' || raw.schemaVersion > currentSchema) {
    throw new BackupError('La còpia pertany a una versió més nova de la base de dades. Actualitza l\'aplicació per llegir-la.');
  }
  const { data, checksum } = raw;
  if (!isRecord(data) || !isRecord(checksum) || (['apiaries', 'hives', 'changeLog'] as const).some((t) => !Array.isArray(data[t]))) {
    throw new BackupError('La còpia està incompleta: falten dades o la suma de verificació.');
  }
  if (checksum.value !== (await sha256Hex(JSON.stringify(data)))) {
    throw new BackupError('La còpia està malmesa o s\'ha modificat: la suma de verificació no coincideix.');
  }
  // Còpies anteriors a l'esquema 4 no inclouen revisions ni incidències.
  if (!Array.isArray(data.inspections)) data.inspections = [];
  if (!Array.isArray(data.incidents)) data.incidents = [];
  if (!Array.isArray(data.queens)) data.queens = [];
  // Còpies anteriors a l'esquema 7 no inclouen tractaments, alimentacions, collites ni divisions.
  if (!Array.isArray(data.treatments)) data.treatments = [];
  if (!Array.isArray(data.feedings)) data.feedings = [];
  if (!Array.isArray(data.harvests)) data.harvests = [];
  if (!Array.isArray(data.reproductions)) data.reproductions = [];
  // Còpies anteriors a l'esquema 8 no inclouen treballadors ni l'enllaç de responsable de l'apiari.
  if (!Array.isArray(data.workers)) data.workers = [];
  if (raw.schemaVersion < 8) {
    for (const r of data.apiaries as unknown[]) if (isRecord(r) && r.responsibleWorkerId === undefined) r.responsibleWorkerId = null;
  }
  // Còpies anteriors a l'esquema 9 (Fase 8) no inclouen fotografies: s'importen amb la taula buida.
  if (!Array.isArray(data.photos)) data.photos = [];
  // Còpies d'esquemes anteriors: s'actualitzen amb les mateixes regles que la migració (després de verificar la suma).
  if (raw.schemaVersion < 3) {
    for (const r of data.apiaries as unknown[]) if (isRecord(r)) upgradeApiaryToV3(r);
    for (const r of data.hives as unknown[]) if (isRecord(r)) upgradeHiveToV3(r);
  }
  // Còpies v4: les revisions/incidències encara estaven vinculades als ruscos.
  // En importar-les a v5, es converteixen en registres generals de l'apiari corresponent.
  if (raw.schemaVersion < 5) {
    const hiveById = new Map<string, Rec>((data.hives as unknown[]).filter(isRecord).map((h) => [String(h.id), h] as [string, Rec]));
    for (const r of data.inspections as unknown[]) if (isRecord(r) && !('apiaryId' in r)) {
      const hive = hiveById.get(String(r.hiveId));
      r.apiaryId = typeof hive?.apiaryId === 'string' ? hive.apiaryId : null;
      const strength: Record<string, string> = { strong: 'Forta', medium: 'Mitjana', weak: 'Fluixa', under_review: 'En revisió' };
      const brood: Record<string, string> = { good: 'Bona', patchy: 'Discontínua', poor: 'Escassa', none: 'Sense cria', not_checked: 'No comprovada' };
      const reserve: Record<string, string> = { '0': 'absents', '1': 'baixes', '2': 'mitjanes', '3': 'abundants' };
      const details = `Dades de la revisió antiga del rusc ${String(hive?.code ?? r.hiveId)}: força ${strength[String(r.strength)] ?? String(r.strength ?? '—')}; cria ${brood[String(r.broodStatus)] ?? String(r.broodStatus ?? '—')}; ous ${String(r.eggsPresent ?? 'no comprovats')}; reina vista ${String(r.queenSeen ?? 'no comprovada')}; reserves de mel ${reserve[String(r.honeyStores)] ?? '—'} i pol·len ${reserve[String(r.pollenStores)] ?? '—'}. ${r.broodScratch ? 'Es va fer comprovació de cria ratllada.' : ''}`;
      r.workPerformed = '';
      r.observations = [String(r.notes ?? ''), details].filter(Boolean).join('\n\n');
      for (const key of ['hiveId', 'strength', 'broodStatus', 'eggsPresent', 'queenSeen', 'honeyStores', 'pollenStores', 'broodScratch', 'notes']) delete r[key];
    }
    for (const r of data.incidents as unknown[]) if (isRecord(r) && !('apiaryId' in r)) {
      const hive = hiveById.get(String(r.hiveId));
      r.apiaryId = typeof hive?.apiaryId === 'string' ? hive.apiaryId : null;
      const oldType = String(r.type ?? '');
      if (oldType === 'disease') r.type = 'sanitary';
      if (['mortality', 'queenless'].includes(oldType)) {
        r.type = 'other';
        r.description = `${String(r.description ?? '')}\n\nTipus del registre antic de rusc: ${oldType}.`;
      }
      r.description = `${String(r.description ?? '')}${hive ? `\n\nRegistre antic associat al rusc ${String(hive.code)}.` : `\n\nRegistre antic associat a l'identificador de rusc ${String(r.hiveId)}.`}`;
      delete r.hiveId;
    }
  }
  const problems = validateData(data as unknown as BackupData);
  if (problems.length > 0) throw new BackupError('La còpia conté registres no vàlids. No s\'ha restaurat res.', problems);
  return { ...(raw as unknown as BackupFile), counts: countsOf(data as Record<string, unknown[]>) };
}

/**
 * Substitueix totes les dades per les de la còpia, en una sola transacció: si res falla, no canvia res.
 * Abans guarda una còpia automàtica de l'estat actual (les últimes `MAX_SNAPSHOTS`).
 */
export async function restoreBackup(database: ApiariDatabase, backup: BackupFile): Promise<void> {
  try {
    await database.transaction(
      'rw',
      [database.apiaries, database.hives, database.changeLog, database.inspections, database.incidents, database.queens, database.treatments, database.feedings, database.harvests, database.reproductions, database.workers, database.photos, database.operationLog, database.snapshots],
      async () => {
        const before = await readTables(database);
        const beforeCounts = countsOf(before);
        if (hasRecords(beforeCounts)) {
          await database.snapshots.add({ id: newUuid(), createdAt: nowIso(), reason: 'before_restore', counts: beforeCounts, data: before });
          const keys = await database.snapshots.orderBy('createdAt').primaryKeys();
          if (keys.length > MAX_SNAPSHOTS) await database.snapshots.bulkDelete(keys.slice(0, keys.length - MAX_SNAPSHOTS));
        }
        for (const name of BACKUP_TABLES) {
          await database.table(name).clear();
          // Les fotografies viatgen com a base64: es reconverteixen a Blob abans de desar-les.
          const rows = name === 'photos'
            ? await Promise.all((backup.data.photos as unknown[]).map((dto) => dtoToPhoto(dto as unknown as PhotoDto)))
            : backup.data[name];
          await database.table(name).bulkAdd(rows);
        }
        await database.operationLog.add({
          id: newUuid(),
          at: nowIso(),
          type: 'backup_restored',
          summary: 'Còpia de seguretat restaurada.',
          details: { backupCreatedAt: backup.createdAt, backupDeviceId: backup.deviceId, counts: countsOf(backup.data) },
        });
      },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await logOperation(database, 'backup_restore_failed', 'La restauració ha fallat; les dades no s\'han modificat.', { message }).catch(() => undefined);
    throw new BackupError('No s\'ha pogut restaurar la còpia. Les dades actuals no s\'han modificat.', [message]);
  }
}

export type SnapshotSummary = Pick<Snapshot, 'id' | 'createdAt' | 'reason' | 'counts'>;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

/** Nom de l'entrada del ZIP on viu la còpia JSON. */
export const BACKUP_ZIP_ENTRY = 'copia.json';

/** Empaqueta una còpia com a fitxer ZIP (compressió DEFLATE quan el context la ofereix). */
export async function packBackupZip(backup: BackupFile): Promise<Uint8Array> {
  return makeZip([{ name: BACKUP_ZIP_ENTRY, data: encoder.encode(JSON.stringify(backup)) }]);
}

/** Llegeix una còpia des de bytes: un ZIP de la Fase 7 o el JSON en clar de sempre. */
export async function parseBackupBytes(bytes: Uint8Array, currentSchema: number): Promise<BackupFile> {
  if (!isZip(bytes)) return parseBackup(decoder.decode(bytes), currentSchema);
  const entry = (await readZip(bytes)).find((e) => e.name.endsWith('.json'));
  if (!entry) throw new BackupError('El ZIP de la còpia no conté les dades (manca l\'entrada JSON).');
  return parseBackup(decoder.decode(entry.data), currentSchema);
}

export async function listSnapshots(database: ApiariDatabase): Promise<SnapshotSummary[]> {
  const all = await database.snapshots.orderBy('createdAt').reverse().toArray();
  return all.map(({ id, createdAt, reason, counts }) => ({ id, createdAt, reason, counts }));
}

export async function snapshotAsBackup(database: ApiariDatabase, id: UUID, info: Omit<BackupInfo, 'schemaVersion' | 'createdAt'>): Promise<BackupFile> {
  const snapshot = await database.snapshots.get(id);
  if (!snapshot) throw new BackupError('No s\'ha trobat la còpia automàtica.');
  const data = {
    ...snapshot.data,
    inspections: snapshot.data.inspections ?? [],
    incidents: snapshot.data.incidents ?? [],
    queens: snapshot.data.queens ?? [],
    treatments: snapshot.data.treatments ?? [],
    feedings: snapshot.data.feedings ?? [],
    harvests: snapshot.data.harvests ?? [],
    reproductions: snapshot.data.reproductions ?? [],
    workers: snapshot.data.workers ?? [],
    photos: snapshot.data.photos ?? [],
  } as unknown as BackupData;
  return makeBackupFile(data, { ...info, schemaVersion: database.verno, createdAt: snapshot.createdAt });
}

/**
 * Intercanvi de dades entre dispositius (Fase 7), en un fitxer ZIP:
 * - «Complet»: tot l'estat del dispositiu (el mateix contingut que una còpia de seguretat).
 * - «Incremental»: només els registres canviats des de l'últim intercanvi exportat des d'aquí.
 *
 * Importar (combinar) mai no substitueix ni esborra: per cada registre guanya la versió més nova
 * (es comparen versions, no rellotges), i el registre de canvis es fusiona sense repetir entrades.
 * El ZIP porta un manifest llegible (què és, quin dispositiu, quan) i el contingut pot anar xifrat
 * amb contrasenya (AES-GCM): sense la contrasenya no es pot llegir, però el manifest sí.
 */
import { BackupError } from '../domain/errors';
import type { FieldError } from '../domain/errors';
import type { ChangeLogEntry, ISODateTime, PhotoDto, UUID } from '../domain/types';
import { dtoToPhoto, photoToDto } from '../domain/photos';
import { validateApiary, validateFeeding, validateHarvest, validateHive, validateQueen, validateReproduction, validateTreatment, validateWorker, validatePhoto } from '../domain/validation';
import {
  BACKUP_FORMAT, BACKUP_TABLES, countsOf, makeBackupFile, parseBackup, readData, sha256Hex,
  type BackupData, type BackupFile, type BackupInfo, type BackupTable, type DataCounts,
} from './backup';
import { decryptBytes, encryptBytes } from '../platform/encryption';
import { isZip, makeZip, readZip } from '../platform/zip';
import { logOperation } from './operationLog';
import type { ApiariDatabase } from './db';

export const EXCHANGE_FORMAT = 'gestio-apicola-exchange';
export const EXCHANGE_FORMAT_VERSION = 1;
export const MANIFEST_ENTRY = 'manifest.json';
export const PLAIN_PAYLOAD_ENTRY = 'payload.json';
export const ENCRYPTED_PAYLOAD_ENTRY = 'payload.bin';
/** Clau de `meta`: marca (màxim `updatedAt`/`at` inclòs) de l'últim intercanvi exportat des d'aquí. */
export const LAST_EXCHANGE_KEY = 'lastExchangeAt';

export const EXCHANGE_KINDS = ['full', 'incremental'] as const;
export type ExchangeKind = (typeof EXCHANGE_KINDS)[number];

/** Taules de registres (sense el registre de canvis, que es fusiona a part). */
export const RECORD_TABLES: readonly BackupTable[] = BACKUP_TABLES.filter((t) => t !== 'changeLog');

const VALIDATORS: Partial<Record<BackupTable, (value: unknown) => FieldError[]>> = {
  apiaries: validateApiary,
  hives: validateHive,
  queens: validateQueen,
  treatments: validateTreatment,
  feedings: validateFeeding,
  harvests: validateHarvest,
  reproductions: validateReproduction,
  workers: validateWorker,
  photos: validatePhoto,
};

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export interface ExchangeManifest {
  format: typeof EXCHANGE_FORMAT;
  formatVersion: number;
  kind: ExchangeKind;
  /** Fitxer incremental: canvis des d'aquesta marca del dispositiu que l'ha creat. */
  since: ISODateTime | null;
  encrypted: boolean;
  createdAt: ISODateTime;
  /** Dispositiu que ha creat el fitxer. */
  deviceId: UUID;
  appVersion: string;
  schemaVersion: number;
  /** Registres inclosos; `changeLog` compta les entrades del registre de canvis. */
  counts: DataCounts;
  checksum: { algorithm: 'SHA-256'; value: string };
}

export interface ExchangeFile {
  filename: string;
  bytes: Uint8Array;
  manifest: ExchangeManifest;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

// ---------- Marca de l'últim intercanvi ----------

export async function getLastExchangeAt(database: ApiariDatabase): Promise<ISODateTime | null> {
  const record = await database.meta.get(LAST_EXCHANGE_KEY);
  const value = record?.value;
  return typeof value === 'string' ? value : null;
}

/** La marca del contingut exportat: el canvi més recent que hi ha inclòs (mai «ara», per no saltar-se res). */
function contentStamp(data: BackupData): ISODateTime | null {
  let max: ISODateTime | null = null;
  for (const table of RECORD_TABLES) {
    for (const record of data[table] as Array<Record<string, unknown>>) {
      if (isRecord(record) && typeof record.updatedAt === 'string' && (!max || record.updatedAt > max)) max = record.updatedAt;
    }
  }
  for (const entry of data.changeLog as Array<Record<string, unknown>>) {
    if (isRecord(entry) && typeof entry.at === 'string' && (!max || entry.at > max)) max = entry.at;
  }
  return max;
}

async function setLastExchangeAt(database: ApiariDatabase, value: ISODateTime): Promise<void> {
  await database.meta.put({ key: LAST_EXCHANGE_KEY, value });
}

/** Registres canviats des de la marca: totes les escriptures pugen `updatedAt`; el registre de canvis, `at`. Les fotos es serialitzen (base64). */
async function readChangesSince(database: ApiariDatabase, since: ISODateTime): Promise<BackupData> {
  const read = async (): Promise<BackupData> => database.transaction('r', [database.apiaries, database.hives, database.changeLog, database.inspections, database.incidents, database.queens, database.treatments, database.feedings, database.harvests, database.reproductions, database.workers, database.photos], async () => ({
    apiaries: await database.apiaries.where('updatedAt').aboveOrEqual(since).toArray(),
    hives: await database.hives.where('updatedAt').aboveOrEqual(since).toArray(),
    changeLog: await database.changeLog.where('at').aboveOrEqual(since).toArray(),
    inspections: await database.inspections.where('updatedAt').aboveOrEqual(since).toArray(),
    incidents: await database.incidents.where('updatedAt').aboveOrEqual(since).toArray(),
    queens: await database.queens.where('updatedAt').aboveOrEqual(since).toArray(),
    treatments: await database.treatments.where('updatedAt').aboveOrEqual(since).toArray(),
    feedings: await database.feedings.where('updatedAt').aboveOrEqual(since).toArray(),
    harvests: await database.harvests.where('updatedAt').aboveOrEqual(since).toArray(),
    reproductions: await database.reproductions.where('updatedAt').aboveOrEqual(since).toArray(),
    workers: await database.workers.where('updatedAt').aboveOrEqual(since).toArray(),
    photos: await Promise.all((await database.photos.where('updatedAt').aboveOrEqual(since).toArray()).map(photoToDto)),
  }));
  return read();
}

// ---------- Crear el fitxer ----------

async function packExchangeFile(data: BackupData, info: Omit<BackupInfo, 'schemaVersion'>, kind: ExchangeKind, since: ISODateTime | null, database: ApiariDatabase, password?: string): Promise<ExchangeFile> {
  const backup = await makeBackupFile(data, { ...info, schemaVersion: database.verno });
  const payloadText = JSON.stringify(backup);
  const manifest: ExchangeManifest = {
    format: EXCHANGE_FORMAT,
    formatVersion: EXCHANGE_FORMAT_VERSION,
    kind,
    since,
    encrypted: Boolean(password),
    createdAt: backup.createdAt,
    deviceId: info.deviceId,
    appVersion: info.appVersion,
    schemaVersion: database.verno,
    counts: backup.counts,
    checksum: { algorithm: 'SHA-256', value: backup.checksum.value },
  };
  const entries = password
    ? [
      { name: MANIFEST_ENTRY, data: encoder.encode(JSON.stringify(manifest)) },
      { name: ENCRYPTED_PAYLOAD_ENTRY, data: await encryptBytes(encoder.encode(payloadText), password), compress: false },
    ]
    : [
      { name: MANIFEST_ENTRY, data: encoder.encode(JSON.stringify(manifest)) },
      { name: PLAIN_PAYLOAD_ENTRY, data: encoder.encode(payloadText) },
    ];
  const bytes = await makeZip(entries);
  const stamp = backup.createdAt.slice(0, 16).replace(/[:T]/g, '-');
  return { filename: `gestio-apicola-intercanvi-${kind === 'full' ? 'complet' : 'canvis'}-${stamp}.zip`, bytes, manifest };
}

/**
 * Crea el fitxer d'intercanvi. El complet inclou tot; l'incremental, només el canviat des de
 * l'últim intercanvi exportat des d'aquest dispositiu. Després d'exportar, la marca s'avança
 * al canvi més recent inclòs (mai més enllà), per no saltar-se cap escriptura futura.
 */
export async function buildExchange(
  database: ApiariDatabase,
  info: Omit<BackupInfo, 'schemaVersion'>,
  kind: ExchangeKind,
  options: { password?: string } = {},
): Promise<ExchangeFile> {
  const since = await getLastExchangeAt(database);
  const data = kind === 'full' ? await readData(database) : await readChangesSince(database, since ?? '');
  const file = await packExchangeFile(data, info, kind, since, database, options.password);
  const stamp = contentStamp(data);
  if (stamp) await setLastExchangeAt(database, stamp);
  await logOperation(database, 'exchange_exported', kind === 'full'
    ? 'Fitxer d\'intercanvi complet creat.'
    : 'Fitxer d\'intercanvi incremental creat.', {
    kind, counts: file.manifest.counts, since, until: stamp, encrypted: Boolean(options.password),
  });
  return file;
}

// ---------- Llegir el fitxer ----------

function parseManifest(bytes: Uint8Array): ExchangeManifest {
  let raw: unknown;
  try {
    raw = JSON.parse(decoder.decode(bytes));
  } catch {
    throw new BackupError('El manifest del fitxer d\'intercanvi no és vàlid.');
  }
  if (!isRecord(raw) || raw.format !== EXCHANGE_FORMAT) throw new BackupError('El ZIP no és un fitxer d\'intercanvi de Gestió Apícola Pro.');
  if (typeof raw.formatVersion !== 'number' || raw.formatVersion > EXCHANGE_FORMAT_VERSION) {
    throw new BackupError('El fitxer d\'intercanvi s\'ha creat amb una versió més nova de l\'aplicació. Actualitza l\'aplicació per llegir-lo.');
  }
  if (!EXCHANGE_KINDS.includes(raw.kind as ExchangeKind)) throw new BackupError('El manifest del fitxer d\'intercanvi no és vàlid (tipus desconegut).');
  if (typeof raw.deviceId !== 'string' || typeof raw.createdAt !== 'string') throw new BackupError('El manifest del fitxer d\'intercanvi no és vàlid.');
  return raw as unknown as ExchangeManifest;
}

/** Validació per registres d'una càrrega incremental (sense referències creuades: es comproven en combinar). */
function validateRecords(data: BackupData): string[] {
  const problems: string[] = [];
  const seen = new Map<BackupTable, Set<string>>();
  for (const table of BACKUP_TABLES) seen.set(table, new Set());
  const addId = (table: BackupTable, id: string): void => {
    const ids = seen.get(table) as Set<string>;
    if (ids.has(id)) problems.push(`Registre duplicat a la càrrega (${table} ${id}).`);
    ids.add(id);
  };
  for (const table of RECORD_TABLES) {
    const validate = VALIDATORS[table];
    for (const record of data[table] as unknown[]) {
      const id = isRecord(record) && typeof record.id === 'string' ? record.id : '?';
      addId(table, id);
      if (validate) for (const error of validate(record)) problems.push(`${table} ${id}: ${error.message}`);
      if (!isRecord(record) || typeof record.id !== 'string' || !Number.isInteger(record.version)) {
        problems.push(`${table} ${id}: registre sense identificador o versió.`);
      }
    }
  }
  for (const entry of data.changeLog as unknown[]) {
    const ok = isRecord(entry) && typeof entry.id === 'string' && typeof entry.entityId === 'string' &&
      ['apiary', 'hive', 'queen', 'treatment', 'feeding', 'harvest', 'reproduction', 'worker', 'photo'].includes(entry.entity as string) &&
      ['create', 'update', 'delete', 'restore'].includes(entry.operation as string) &&
      Number.isInteger(entry.version);
    if (!ok) problems.push(`Entrada del registre de canvis no vàlida (${isRecord(entry) ? String(entry.id) : '?'}).`);
    else addId('changeLog', entry.id as string);
  }
  return problems.length > 20 ? [...problems.slice(0, 20), `… i ${problems.length - 20} problemes més.`] : problems;
}

/** Càrrega d'una càrrega incremental: sobrant, suma i validació per registres (les referències, en combinar). */
async function parseIncrementalPayload(text: string, currentSchema: number): Promise<BackupFile> {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new BackupError('El contingut del fitxer d\'intercanvi no és vàlid (no és JSON).');
  }
  if (!isRecord(raw) || raw.format !== BACKUP_FORMAT) throw new BackupError('El contingut del fitxer d\'intercanvi no és una càrrega de Gestió Apícola Pro.');
  if (typeof raw.schemaVersion !== 'number' || raw.schemaVersion > currentSchema) {
    throw new BackupError('El fitxer d\'intercanvi pertany a una versió més nova de la base de dades. Actualitza l\'aplicació per llegir-lo.');
  }
  const { data, checksum } = raw;
  if (!isRecord(data) || !isRecord(checksum)) throw new BackupError('El fitxer d\'intercanvi està incomplet: falten dades o la suma de verificació.');
  const filled = {} as BackupData;
  for (const table of BACKUP_TABLES) filled[table] = Array.isArray(data[table]) ? data[table] as unknown[] : [];
  if (checksum.value !== (await sha256Hex(JSON.stringify(filled)))) {
    throw new BackupError('El fitxer d\'intercanvi està malmès o s\'ha modificat: la suma de verificació no coincideix.');
  }
  const problems = validateRecords(filled);
  if (problems.length > 0) throw new BackupError('El fitxer d\'intercanvi conté registres no vàlids. No s\'ha combinat res.', problems);
  return { ...(raw as unknown as BackupFile), data: filled, counts: countsOf(filled as Record<string, unknown[]>) };
}

async function payloadTextOf(entries: readonly { name: string; data: Uint8Array }[], manifest: ExchangeManifest, password: string | undefined): Promise<string> {
  const name = manifest.encrypted ? ENCRYPTED_PAYLOAD_ENTRY : PLAIN_PAYLOAD_ENTRY;
  const entry = entries.find((e) => e.name === name);
  if (!entry) throw new BackupError('El fitxer d\'intercanvi està incomplet (manca el contingut).');
  if (!manifest.encrypted) return decoder.decode(entry.data);
  if (!password) throw new BackupError('Cal la contrasenya per llegir aquest fitxer.');
  return decoder.decode(await decryptBytes(entry.data, password));
}

/** Llegeix un fitxer d'intercanvi: manifest + contingut (desxifrat amb la contrasenya si cal). */
export async function loadExchangeFile(bytes: Uint8Array, currentSchema: number, password?: string): Promise<{ manifest: ExchangeManifest; backup: BackupFile }> {
  const entries = await readZip(bytes);
  const manifestEntry = entries.find((e) => e.name === MANIFEST_ENTRY);
  if (!manifestEntry) throw new BackupError('El ZIP no és un fitxer d\'intercanvi de Gestió Apícola Pro (manca el manifest).');
  const manifest = parseManifest(manifestEntry.data);
  const text = await payloadTextOf(entries, manifest, password);
  const backup = manifest.kind === 'full'
    ? await parseBackup(text, currentSchema)
    : await parseIncrementalPayload(text, currentSchema);
  if (JSON.stringify(manifest.counts) !== JSON.stringify(backup.counts)) {
    throw new BackupError('El manifest del fitxer no coincideix amb el contingut.');
  }
  return { manifest, backup };
}

/** Mira què és un fitxer sense tocar cap dada: intercanvi (manifest, i contingut si no és xifrat) o còpia de seguretat. */
export async function inspectExchangeFile(bytes: Uint8Array, currentSchema: number): Promise<ExchangeInspection> {
  if (isZip(bytes)) {
    const entries = await readZip(bytes);
    const manifestEntry = entries.find((e) => e.name === MANIFEST_ENTRY);
    if (manifestEntry) {
      const manifest = parseManifest(manifestEntry.data);
      if (manifest.encrypted) return { type: 'exchange', manifest, needsPassword: true };
      const text = await payloadTextOf(entries, manifest, undefined);
      const backup = manifest.kind === 'full' ? await parseBackup(text, currentSchema) : await parseIncrementalPayload(text, currentSchema);
      return { type: 'exchange', manifest, needsPassword: false, backup };
    }
    const jsonEntry = entries.find((e) => e.name.endsWith('.json'));
    if (!jsonEntry) throw new BackupError('El ZIP no és ni un intercanvi ni una còpia de seguretat de Gestió Apícola Pro.');
    return { type: 'backup', backup: await parseBackup(decoder.decode(jsonEntry.data), currentSchema) };
  }
  // JSON en clar: una còpia de seguretat antiga (o creada amb «Còpies de seguretat»).
  return { type: 'backup', backup: await parseBackup(decoder.decode(bytes), currentSchema) };
}

export type ExchangeInspection =
  | { type: 'exchange'; manifest: ExchangeManifest; needsPassword: boolean; backup?: BackupFile }
  | { type: 'backup'; backup: BackupFile };

// ---------- Combinar amb aquest dispositiu ----------

export interface MergeReport {
  /** Registres aplicats (nous al dispositiu o amb versió més nova que la local). */
  applied: DataCounts;
  /** Registres rebutjats perquè la versió local és més nova. */
  keptLocal: DataCounts;
  /** Registres idèntics als locals (mateixa versió i contingut): res a fer. */
  unchanged: DataCounts;
  /** Mateixa versió però contingut diferent (edició divergent): es conserva el local i s'avisa. */
  conflicts: Array<{ table: BackupTable; id: UUID; version: number }>;
  /** Entrades noves afegides al registre de canvis. */
  changesAdded: number;
}

const zeroCounts = (): DataCounts => countsOf({} as Record<string, unknown[]>);

/** Referències creuades del contingut entrant contra el dispositiu (unió de locals i entrants). */
async function validateReferences(database: ApiariDatabase, data: BackupData): Promise<string[]> {
  const problems: string[] = [];
  const localIds = new Map<BackupTable, Set<string>>();
  for (const table of BACKUP_TABLES) {
    const keys = await database.table(table).toCollection().primaryKeys();
    localIds.set(table, new Set(keys.map(String)));
  }
  for (const table of RECORD_TABLES) {
    for (const record of data[table] as Array<Record<string, unknown>>) {
      if (!isRecord(record)) continue;
      localIds.get(table)?.add(String(record.id));
    }
  }
  const exists = (table: BackupTable, id: unknown): boolean => typeof id === 'string' && (localIds.get(table) as Set<string>).has(id);
  const add = (message: string): void => { if (problems.length < 20) problems.push(message); };

  for (const hive of data.hives as Array<Record<string, unknown>>) {
    if (isRecord(hive) && typeof hive.apiaryId === 'string' && !exists('apiaries', hive.apiaryId)) {
      add(`Rusc ${String(hive.id)}: l'apiari ${hive.apiaryId} no és ni al dispositiu ni al fitxer.`);
    }
  }
  for (const apiary of data.apiaries as Array<Record<string, unknown>>) {
    if (isRecord(apiary) && typeof apiary.responsibleWorkerId === 'string' && !exists('workers', apiary.responsibleWorkerId)) {
      add(`Apiari ${String(apiary.id)}: el treballador responsable no és ni al dispositiu ni al fitxer.`);
    }
  }
  for (const queen of data.queens as Array<Record<string, unknown>>) {
    if (isRecord(queen) && !exists('hives', queen.hiveId)) add(`Reina ${String(queen.id)}: el rusc associat no és ni al dispositiu ni al fitxer.`);
  }
  for (const treatment of data.treatments as Array<Record<string, unknown>>) {
    if (isRecord(treatment) && !exists('hives', treatment.hiveId)) add(`Tractament ${String(treatment.id)}: el rusc associat no és ni al dispositiu ni al fitxer.`);
  }
  for (const feeding of data.feedings as Array<Record<string, unknown>>) {
    if (isRecord(feeding) && !exists('hives', feeding.hiveId)) add(`Alimentació ${String(feeding.id)}: el rusc associat no és ni al dispositiu ni al fitxer.`);
  }
  for (const harvest of data.harvests as Array<Record<string, unknown>>) {
    if (isRecord(harvest) && !exists('apiaries', harvest.apiaryId)) add(`Collita ${String(harvest.id)}: l'apiari associat no és ni al dispositiu ni al fitxer.`);
  }
  for (const reproduction of data.reproductions as Array<Record<string, unknown>>) {
    if (isRecord(reproduction)) {
      if (!exists('hives', reproduction.sourceHiveId)) add(`Divisió ${String(reproduction.id)}: el rusc d'origen no és ni al dispositiu ni al fitxer.`);
      if (!exists('hives', reproduction.destinationHiveId)) add(`Divisió ${String(reproduction.id)}: la destinació no és ni al dispositiu ni al fitxer.`);
    }
  }
  for (const table of ['inspections', 'incidents'] as const) {
    for (const record of data[table] as Array<Record<string, unknown>>) {
      if (isRecord(record) && typeof record.apiaryId === 'string' && !exists('apiaries', record.apiaryId)) {
        add(`Registre de ${table === 'inspections' ? 'revisió' : 'incidència'} ${String(record.id)}: l'apiari associat no és ni al dispositiu ni al fitxer.`);
      }
    }
  }
  // ---- Fase 8: fotografies ----
  for (const photo of data.photos as Array<Record<string, unknown>>) {
    if (!isRecord(photo)) continue;
    const table = photo.kind === 'hive' ? 'hives' : 'apiaries';
    if (!exists(table, photo.targetId)) {
      add(`Fotografia ${String(photo.id)}: l'apiari o rusc al qual pertany no és ni al dispositiu ni al fitxer.`);
    }
  }
  return problems;
}

/** La imatge d'una fotografia no es pot comparar amb JSON (és un Blob): es comparen tots els altres camps. */
const PHOTO_COMPARE_FIELDS = ['id', 'createdAt', 'updatedAt', 'createdBy', 'updatedBy', 'originDeviceId', 'version', 'deletedAt', 'kind', 'targetId', 'mimeType', 'width', 'height', 'sizeBytes', 'capturedOn', 'notes'] as const;
const photosEquivalent = (a: Record<string, unknown>, b: Record<string, unknown>): boolean =>
  PHOTO_COMPARE_FIELDS.every((field) => JSON.stringify(a[field]) === JSON.stringify(b[field]));

/**
 * Combina el contingut d'un fitxer amb aquest dispositiu, en una sola transacció: si alguna cosa
 * falla, no canvia res. Per cada registre guanya la versió més alta; les entrades del registre de
 * canvis s'afegeixen sense repetir-se. Les escriptures que venen d'altres dispositius conserven
 * l'autoria i l'origen originals. Les fotografies entrants (base64) es reconverteixen a Blob en
 * desar-les; la comparació d'igualtat ignora la imatge i mira la resta de camps (mides incloses).
 */
export async function mergeIntoDatabase(database: ApiariDatabase, backup: BackupFile): Promise<MergeReport> {
  const report: MergeReport = { applied: zeroCounts(), keptLocal: zeroCounts(), unchanged: zeroCounts(), conflicts: [], changesAdded: 0 };
  try {
    await database.transaction(
      'rw',
      [database.apiaries, database.hives, database.changeLog, database.inspections, database.incidents, database.queens, database.treatments, database.feedings, database.harvests, database.reproductions, database.workers, database.photos, database.operationLog],
      async () => {
        const problems = validateRecords(backup.data);
        if (problems.length > 0) throw new BackupError('El fitxer conté registres no vàlids. No s\'ha combinat res.', problems);
        const referenceProblems = await validateReferences(database, backup.data);
        if (referenceProblems.length > 0) {
          throw new BackupError('El fitxer fa referència a registres que no hi són. No s\'ha combinat res.', referenceProblems);
        }

        for (const table of RECORD_TABLES) {
          // Les fotografies entrants viatgen serialitzades (base64): es reconverteixen a Blob per desar-les.
          const incomingRows: Array<Record<string, unknown>> = table === 'photos'
            ? (await Promise.all((backup.data.photos as unknown[]).map((dto) => dtoToPhoto(dto as unknown as PhotoDto)))) as unknown as Array<Record<string, unknown>>
            : backup.data[table] as Array<Record<string, unknown>>;
          for (const record of incomingRows) {
            const local = await database.table(table).get(record.id as UUID);
            if (!local) {
              await database.table(table).put(record);
              report.applied[table] += 1;
            } else {
              const incoming = record as unknown as { version: number };
              const current = local as unknown as { version: number };
              if (incoming.version > current.version) {
                await database.table(table).put(record);
                report.applied[table] += 1;
              } else if (incoming.version < current.version) {
                report.keptLocal[table] += 1;
              } else if (table === 'photos'
                ? photosEquivalent(record, local as unknown as Record<string, unknown>)
                : JSON.stringify(record) === JSON.stringify(local)) {
                report.unchanged[table] += 1;
              } else {
                report.conflicts.push({ table, id: record.id as UUID, version: incoming.version });
              }
            }
          }
        }

        const entries = backup.data.changeLog as Array<Record<string, unknown>>;
        if (entries.length > 0) {
          const ids = entries.map((entry) => entry.id as UUID);
          const existing = await database.changeLog.bulkGet(ids);
          const known = new Set(existing.filter((entry): entry is NonNullable<typeof entry> => Boolean(entry)).map((entry) => entry.id));
          const fresh = entries.filter((entry) => !known.has(entry.id as string)) as unknown as ChangeLogEntry[];
          if (fresh.length > 0) await database.changeLog.bulkAdd(fresh);
          report.changesAdded = fresh.length;
        }

        await logOperation(database, 'exchange_imported', 'Dades d\'un altre dispositiu combinades.', {
          sourceDeviceId: backup.deviceId,
          applied: report.applied,
          keptLocal: report.keptLocal,
          unchanged: report.unchanged,
          conflicts: report.conflicts.length,
          changesAdded: report.changesAdded,
        });
      },
    );
    return report;
  } catch (error) {
    if (error instanceof BackupError) {
      await logOperation(database, 'exchange_import_failed', 'La combinació de l\'intercanvi ha estat rebutjada; no s\'ha canviat res.', { message: error.message, details: error.details }).catch(() => undefined);
      throw error;
    }
    const message = error instanceof Error ? error.message : String(error);
    await logOperation(database, 'exchange_import_failed', 'La combinació de l\'intercanvi ha fallat; no s\'ha canviat res.', { message }).catch(() => undefined);
    throw new BackupError('No s\'ha pogut combinar l\'intercanvi. Les dades actuals no s\'han modificat.', [message]);
  }
}

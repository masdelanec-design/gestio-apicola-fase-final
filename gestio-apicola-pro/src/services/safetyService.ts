import {
  createBackup, listSnapshots as listSnapshotSummaries, packBackupZip, parseBackup, parseBackupBytes, restoreBackup, snapshotAsBackup,
  type BackupFile, type DataCounts, type SnapshotSummary,
} from '../data/backup';
import { db, type ApiariDatabase } from '../data/db';
import { checkIntegrity, type IntegrityReport } from '../data/integrity';
import type { OperationLogEntry, UUID } from '../domain/types';

export type { BackupFile, DataCounts, IntegrityReport, SnapshotSummary };

/** Casos d'ús de seguretat de dades. La interfície només parla amb aquest servei, mai amb `db`. */

export interface RestorePreview {
  backup: BackupFile;
  /** Recomptes actuals, per mostrar què se substituirà. */
  current: DataCounts;
}

export async function getDataCounts(database: ApiariDatabase = db): Promise<DataCounts> {
  const [apiaries, hives, changeLog, inspections, incidents, queens, treatments, feedings, harvests, reproductions, workers, photos] = await Promise.all([
    database.apiaries.count(),
    database.hives.count(),
    database.changeLog.count(),
    database.inspections.count(),
    database.incidents.count(),
    database.queens.count(),
    database.treatments.count(),
    database.feedings.count(),
    database.harvests.count(),
    database.reproductions.count(),
    database.workers.count(),
    database.photos.count(),
  ]);
  return { apiaries, hives, changeLog, inspections, incidents, queens, treatments, feedings, harvests, reproductions, workers, photos };
}

/** Còpia de seguretat com a fitxer ZIP (Fase 7): la còpia JSON comprimida dins del ZIP. */
export async function exportBackup(deviceId: UUID, database: ApiariDatabase = db) {
  const backup = await createBackup(database, { deviceId, appVersion: __APP_VERSION__ });
  const stamp = backup.createdAt.slice(0, 16).replace(/[:T]/g, '-');
  const bytes = await packBackupZip(backup);
  return { filename: `gestio-apicola-${stamp}.zip`, bytes, backup };
}

/** Valida el fitxer (ZIP o JSON en clar) sense modificar res i diu què es restauraria. */
export async function previewBackupBytes(bytes: Uint8Array, database: ApiariDatabase = db): Promise<RestorePreview> {
  await database.open();
  return { backup: await parseBackupBytes(bytes, database.verno), current: await getDataCounts(database) };
}

/** Valida el texte d'una còpia (JSON en clar, per compatibilitat i proves). */
export async function previewBackup(text: string, database: ApiariDatabase = db): Promise<RestorePreview> {
  await database.open();
  return { backup: await parseBackup(text, database.verno), current: await getDataCounts(database) };
}

export async function previewSnapshot(id: UUID, deviceId: UUID, database: ApiariDatabase = db): Promise<RestorePreview> {
  const backup = await snapshotAsBackup(database, id, { deviceId, appVersion: __APP_VERSION__ });
  return { backup, current: await getDataCounts(database) };
}

export const applyBackup = (backup: BackupFile, database: ApiariDatabase = db): Promise<void> => restoreBackup(database, backup);
export const listSnapshots = (database: ApiariDatabase = db): Promise<SnapshotSummary[]> => listSnapshotSummaries(database);
export const runIntegrityCheck = (database: ApiariDatabase = db): Promise<IntegrityReport> => checkIntegrity(database);

export function listOperations(limit = 10, database: ApiariDatabase = db): Promise<OperationLogEntry[]> {
  return database.operationLog.orderBy('at').reverse().limit(limit).toArray();
}

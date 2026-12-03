import { inspectExchangeFile, loadExchangeFile, mergeIntoDatabase, buildExchange, getLastExchangeAt,
  type ExchangeFile, type ExchangeInspection, type ExchangeKind, type ExchangeManifest, type MergeReport,
} from '../data/exchange';
import type { BackupFile } from '../data/backup';
import { db, type ApiariDatabase } from '../data/db';
import type { ISODateTime, UUID } from '../domain/types';

export type { ExchangeFile, ExchangeInspection, ExchangeKind, ExchangeManifest, MergeReport };

/**
 * Casos d'ús de l'intercanvi entre dispositius (Fase 7). La interfície només parla amb aquest servei.
 * Combinar mai no substitueix: per cada registre guanya la versió més nova, i no s'esborra res.
 */

/** Marca de l'últim intercanvi exportat des d'aquest dispositiu (l'hora del canvi més recent inclòs). */
export async function lastExchangeAt(database: ApiariDatabase = db): Promise<ISODateTime | null> {
  return getLastExchangeAt(database);
}

/** Crea el fitxer d'intercanvi (complet o incremental), amb contrasenya opcional que el xifra. */
export async function createExchangeFile(kind: ExchangeKind, deviceId: UUID, password?: string, database: ApiariDatabase = db): Promise<ExchangeFile> {
  return buildExchange(database, { deviceId, appVersion: __APP_VERSION__ }, kind, { password });
}

/** Mira un fitxer rebut (intercanvi o còpia) sense tocar cap dada. */
export async function inspectFile(bytes: Uint8Array, database: ApiariDatabase = db): Promise<ExchangeInspection> {
  await database.open();
  return inspectExchangeFile(bytes, database.verno);
}

/** Llegeix un fitxer d'intercanvi que necessita contrasenya (la que l'ha xifrat). */
export async function loadFile(bytes: Uint8Array, password: string | undefined, database: ApiariDatabase = db): Promise<{ manifest: ExchangeManifest | null; backup: BackupFile }> {
  await database.open();
  const inspection = await inspectExchangeFile(bytes, database.verno);
  if (inspection.type === 'backup') return { manifest: null, backup: inspection.backup };
  if (!inspection.needsPassword) return { manifest: inspection.manifest, backup: inspection.backup as BackupFile };
  const { manifest, backup } = await loadExchangeFile(bytes, database.verno, password);
  return { manifest, backup };
}

/** Combina el contingut d'un fitxer amb aquest dispositiu i en retorna l'informe. */
export async function applyExchange(backup: BackupFile, database: ApiariDatabase = db): Promise<MergeReport> {
  return mergeIntoDatabase(database, backup);
}

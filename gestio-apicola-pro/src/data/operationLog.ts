import { newUuid, nowIso } from '../domain/ids';
import type { OperationType } from '../domain/types';
import type { ApiariDatabase } from './db';

export function logOperation(
  database: ApiariDatabase,
  type: OperationType,
  summary: string,
  details: Record<string, unknown> | null = null,
): Promise<string> {
  return database.operationLog.add({ id: newUuid(), at: nowIso(), type, summary, details });
}

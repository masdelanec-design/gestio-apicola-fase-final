import { db, type ApiariDatabase } from '../data/db';
import { summarizeColonies, type ColonySummary } from '../domain/colony';
import type { UUID } from '../domain/types';

export interface DashboardStats extends ColonySummary {
  apiaries: number;
}

/** Resum de l'explotació; amb `apiaryId` només compta aquell apiari. */
export async function getDashboardStats(database: ApiariDatabase = db, apiaryId: UUID | null = null): Promise<DashboardStats> {
  const [apiaries, hives] = await Promise.all([
    apiaryId ? Promise.resolve(1) : database.apiaries.filter((a) => !a.deletedAt).count(),
    apiaryId ? database.hives.where('apiaryId').equals(apiaryId).toArray() : database.hives.toArray(),
  ]);
  return { apiaries, ...summarizeColonies(hives) };
}

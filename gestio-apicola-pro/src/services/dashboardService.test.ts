import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ApiariDatabase } from '../data/db';
import { getDashboardStats } from './dashboardService';
import { makeApiary, makeHive } from '../test/factories';

describe('getDashboardStats', () => {
  let database: ApiariDatabase;
  beforeEach(() => { database = new ApiariDatabase(`test-${crypto.randomUUID()}`); });
  afterEach(async () => { await database.delete(); });

  it('retorna zeros amb la base de dades buida', async () => {
    const stats = await getDashboardStats(database);
    expect(stats.apiaries).toBe(0);
    expect(stats.hives).toBe(0);
    expect(stats.nuclei).toBe(0);
  });

  it('llegeix dades persistides i exclou els registres esborrats', async () => {
    await database.apiaries.bulkAdd([makeApiary(), makeApiary({ deletedAt: '2026-01-01T00:00:00.000Z' })]);
    await database.hives.bulkAdd([
      makeHive({ strength: 'strong' }),
      makeHive({ kind: 'nucleus', strength: 'weak' }),
      makeHive({ deletedAt: '2026-01-01T00:00:00.000Z' }),
    ]);
    const stats = await getDashboardStats(database);
    expect(stats).toMatchObject({ apiaries: 1, hives: 1, nuclei: 1 });
    expect(stats.byStrength.strong).toBe(1);
    expect(stats.byStrength.weak).toBe(1);
  });
});

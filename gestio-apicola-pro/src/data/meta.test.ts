import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ApiariDatabase } from './db';
import { ensureDeviceIdentity } from './meta';

describe('ensureDeviceIdentity', () => {
  let database: ApiariDatabase;
  beforeEach(() => { database = new ApiariDatabase(`test-${crypto.randomUUID()}`); });
  afterEach(async () => { await database.delete(); });

  it('crea la identitat una sola vegada i la conserva en tornar a obrir la base de dades', async () => {
    const first = await ensureDeviceIdentity(database);
    database.close();
    await database.open();
    const second = await ensureDeviceIdentity(database);
    expect(second).toEqual(first);
  });

  it('no duplica identificadors amb crides simultànies', async () => {
    const results = await Promise.all([1, 2, 3, 4, 5].map(() => ensureDeviceIdentity(database)));
    expect(new Set(results.map((r) => r.deviceId)).size).toBe(1);
  });
});

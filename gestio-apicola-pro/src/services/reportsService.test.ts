import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ApiariDatabase } from '../data/db';
import { makeApiary, makeFeeding, makeHarvest, makeHive, makeTreatment } from '../test/factories';
import { buildReportData, type ReportFilters } from './reportsService';

const all: ReportFilters = { from: '', to: '', apiaryId: '', workerId: '', activity: 'all' };
describe('buildReportData', () => {
 let database: ApiariDatabase;
 beforeEach(() => { database = new ApiariDatabase(`reports-${crypto.randomUUID()}`); });
 afterEach(async () => { await database.delete(); });
 it('calcula inventari, activitat i producció excloent registres eliminats', async () => {
  const apiary = makeApiary(); const hive = makeHive({ apiaryId: apiary.id, strength: 'strong' });
  await database.apiaries.add(apiary); await database.hives.add(hive);
  await database.treatments.add(makeTreatment({ hiveId: hive.id }));
  await database.feedings.add(makeFeeding({ hiveId: hive.id, amount: 2, unit: 'l' }));
  await database.harvests.add(makeHarvest({ apiaryId: apiary.id, quantity: 18, unit: 'kg' }));
  await database.harvests.add(makeHarvest({ apiaryId: apiary.id, deletedAt: '2026-07-01T00:00:00.000Z' }));
  const report = await buildReportData(database, all);
  expect(report.totals).toMatchObject({ apiaries: 1, activeHives: 1, treatments: 1, feedingEvents: 1, feedingByUnit: [{ unit: 'l', quantity: 2 }], harvestEvents: 1 });
  expect(report.strength.strong).toBe(1);
  expect(report.harvests).toEqual([{ product: 'honey', unit: 'kg', quantity: 18 }]);
 });
 it('aplica filtres de dates, apiari i activitat', async () => {
  const a = makeApiary(); const b = makeApiary(); const hive = makeHive({ apiaryId: a.id });
  await database.apiaries.bulkAdd([a,b]); await database.hives.add(hive);
  await database.treatments.add(makeTreatment({ hiveId: hive.id, appliedOn: '2026-11-20' }));
  await database.feedings.add(makeFeeding({ hiveId: hive.id, fedOn: '2026-10-10' }));
  const report = await buildReportData(database, { ...all, from: '2026-11-01', apiaryId: a.id, activity: 'treatment' });
  expect(report.rows).toHaveLength(1);
  expect(report.rows[0].activity).toBe('Tractament');
  expect(report.totals.treatments).toBe(1);
  expect(report.totals.feedingEvents).toBe(0);
 });
});

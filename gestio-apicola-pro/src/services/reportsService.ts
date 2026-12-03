import type { ApiariDatabase } from '../data/db';
import type { Harvest, UUID } from '../domain/types';

export type ReportActivity = 'all' | 'inspection' | 'incident' | 'treatment' | 'feeding' | 'harvest' | 'reproduction';
export interface ReportFilters { from: string; to: string; apiaryId: UUID | ''; workerId: UUID | ''; activity: ReportActivity }
export interface ReportRow { date: string; activity: string; apiary: string; detail: string; quantity: number | null; unit: string; worker: string; sourceId: string }
export interface ReportData {
  rows: ReportRow[];
  totals: { apiaries: number; activeHives: number; activeNuclei: number; deadColonies: number; soldColonies: number; inspections: number; openIncidents: number; resolvedIncidents: number; totalIncidents: number; treatments: number; feedingEvents: number; feedingByUnit: Array<{ unit: string; quantity: number }>; harvestEvents: number; reproductions: number };
  strength: Record<string, number>;
  harvests: Array<{ product: string; unit: string; quantity: number }>;
  harvestsByApiary: Array<{ apiary: string; product: string; unit: string; quantity: number }>;
  harvestsByYear: Array<{ year: string; product: string; unit: string; quantity: number }>;
  incidents: Array<{ type: string; count: number }>;
  monthly: Array<{ month: string; inspections: number; incidents: number; harvestKg: number }>;
}
const live = <T extends { deletedAt: string | null }>(rows: T[]) => rows.filter((r) => !r.deletedAt);
const inRange = (date: string, f: ReportFilters) => (!f.from || date.slice(0, 10) >= f.from) && (!f.to || date.slice(0, 10) <= f.to);
const labels: Record<string, string> = { inspection: 'Revisió', incident: 'Incidència', treatment: 'Tractament', feeding: 'Alimentació', harvest: 'Collita', reproduction: 'Divisió' };

/** Informes derivats exclusivament de registres vius. No escriu ni modifica cap dada. */
export async function buildReportData(database: ApiariDatabase, filters: ReportFilters): Promise<ReportData> {
  const [apiaries0, hives0, inspections0, incidents0, treatments0, feedings0, harvests0, reproductions0, workers0] = await Promise.all([
    database.apiaries.toArray(), database.hives.toArray(), database.inspections.toArray(), database.incidents.toArray(), database.treatments.toArray(), database.feedings.toArray(), database.harvests.toArray(), database.reproductions.toArray(), database.workers.toArray(),
  ]);
  const apiaries = live(apiaries0), hives = live(hives0), inspections = live(inspections0), incidents = live(incidents0), treatments = live(treatments0), feedings = live(feedings0), harvests = live(harvests0), reproductions = live(reproductions0), workers = live(workers0);
  const apiaryById = new Map(apiaries.map((a) => [a.id, a.name]));
  const hiveById = new Map(hives0.map((h) => [h.id, h]));
  const workerById = new Map(workers.map((w) => [w.id, w.name]));
  const apiaryMatches = (id: string | null | undefined) => !filters.apiaryId || id === filters.apiaryId;
  const workerMatches = (id: string | null | undefined) => !filters.workerId || id === filters.workerId;
  const rows: ReportRow[] = [];
  const add = (r: ReportRow, workerId: string | null) => { if (inRange(r.date, filters) && workerMatches(workerId) && (filters.activity === 'all' || filters.activity === r.sourceId.split(':')[0])) rows.push(r); };
  for (const x of inspections) if (apiaryMatches(x.apiaryId)) add({ date: x.inspectedAt, activity: labels.inspection, apiary: apiaryById.get(x.apiaryId ?? '') ?? 'Sense apiari', detail: [x.workPerformed, x.observations].filter(Boolean).join(' — ') || 'Revisió', quantity: null, unit: '', worker: workerById.get(x.createdBy ?? '') ?? '—', sourceId: `inspection:${x.id}` }, x.createdBy);
  for (const x of incidents) if (apiaryMatches(x.apiaryId)) add({ date: x.occurredAt, activity: labels.incident, apiary: apiaryById.get(x.apiaryId ?? '') ?? 'Sense apiari', detail: `${x.title} · ${x.type} · ${x.severity} · ${x.status}`, quantity: null, unit: '', worker: workerById.get(x.createdBy ?? '') ?? '—', sourceId: `incident:${x.id}` }, x.createdBy);
  // Tractaments/alimentacions no guarden apiari històric: s'usa només l'adscripció actual del rusc.
  for (const x of treatments) { const hive = hiveById.get(x.hiveId); if (apiaryMatches(hive?.apiaryId)) add({ date: x.appliedOn, activity: labels.treatment, apiary: apiaryById.get(hive?.apiaryId ?? '') ?? 'Sense apiari (actual)', detail: `${x.product} · ${x.target} · ${x.dose}`, quantity: null, unit: '', worker: workerById.get(x.createdBy ?? '') ?? '—', sourceId: `treatment:${x.id}` }, x.createdBy); }
  for (const x of feedings) { const hive = hiveById.get(x.hiveId); if (apiaryMatches(hive?.apiaryId)) add({ date: x.fedOn, activity: labels.feeding, apiary: apiaryById.get(hive?.apiaryId ?? '') ?? 'Sense apiari (actual)', detail: `${x.kind} · rusc ${hive?.code ?? x.hiveId}`, quantity: x.amount, unit: x.unit, worker: workerById.get(x.createdBy ?? '') ?? '—', sourceId: `feeding:${x.id}` }, x.createdBy); }
  for (const x of harvests) if (apiaryMatches(x.apiaryId)) add({ date: x.harvestedOn, activity: labels.harvest, apiary: apiaryById.get(x.apiaryId) ?? 'Apiari eliminat', detail: x.product, quantity: x.quantity, unit: x.unit, worker: workerById.get(x.createdBy ?? '') ?? '—', sourceId: `harvest:${x.id}` }, x.createdBy);
  for (const x of reproductions) { const hive = hiveById.get(x.sourceHiveId); if (apiaryMatches(hive?.apiaryId)) add({ date: x.performedOn, activity: labels.reproduction, apiary: apiaryById.get(hive?.apiaryId ?? '') ?? 'Sense apiari', detail: `Divisió ${hive?.code ?? x.sourceHiveId} → ${hiveById.get(x.destinationHiveId)?.code ?? x.destinationHiveId} · ${x.broodFrames} quadres`, quantity: x.broodFrames, unit: 'quadres', worker: workerById.get(x.createdBy ?? '') ?? '—', sourceId: `reproduction:${x.id}` }, x.createdBy); }
  rows.sort((a, b) => b.date.localeCompare(a.date));
  const hivesFiltered = hives.filter((h) => apiaryMatches(h.apiaryId));
  const selectedRows = rows;
  const count = (type: string) => selectedRows.filter((r) => r.sourceId.startsWith(`${type}:`)).length;
  const selectedHarvests = harvests.filter((x) => apiaryMatches(x.apiaryId) && inRange(x.harvestedOn, filters) && workerMatches(x.createdBy) && (filters.activity === 'all' || filters.activity === 'harvest'));
  const sumHarvests = (items: Harvest[]) => { const m = new Map<string, number>(); for (const x of items) { const k = `${x.product}|${x.unit}`; m.set(k, (m.get(k) ?? 0) + x.quantity); } return [...m].map(([k, quantity]) => { const [product, unit] = k.split('|'); return { product, unit, quantity }; }); };
  const selectedIncidents = incidents.filter((x) => apiaryMatches(x.apiaryId) && inRange(x.occurredAt, filters) && workerMatches(x.createdBy) && (filters.activity === 'all' || filters.activity === 'incident'));
  const monthlyMap = new Map<string, { month: string; inspections: number; incidents: number; harvestKg: number }>();
  const month = (d: string) => d.slice(0, 7);
  for (const x of inspections.filter((x) => apiaryMatches(x.apiaryId) && inRange(x.inspectedAt, filters) && workerMatches(x.createdBy) && (filters.activity === 'all' || filters.activity === 'inspection'))) { const k = month(x.inspectedAt); const v = monthlyMap.get(k) ?? { month: k, inspections: 0, incidents: 0, harvestKg: 0 }; v.inspections++; monthlyMap.set(k, v); }
  for (const x of selectedIncidents) { const k = month(x.occurredAt); const v = monthlyMap.get(k) ?? { month: k, inspections: 0, incidents: 0, harvestKg: 0 }; v.incidents++; monthlyMap.set(k, v); }
  for (const x of selectedHarvests) { const k = month(x.harvestedOn); const v = monthlyMap.get(k) ?? { month: k, inspections: 0, incidents: 0, harvestKg: 0 }; if (x.product === 'honey' && x.unit === 'kg') v.harvestKg += x.quantity; monthlyMap.set(k, v); }
  const harvestsByApiary = [...selectedHarvests.reduce((m, h) => { const key = `${h.apiaryId}|${h.product}|${h.unit}`; m.set(key, (m.get(key) ?? 0) + h.quantity); return m; }, new Map<string, number>())].map(([key, quantity]) => { const [apiaryId, product, unit] = key.split('|'); return { apiary: apiaryById.get(apiaryId) ?? 'Apiari eliminat', product, unit, quantity }; });
  const harvestsByYear = [...selectedHarvests.reduce((m, h) => { const key = `${h.harvestedOn.slice(0,4)}|${h.product}|${h.unit}`; m.set(key, (m.get(key) ?? 0) + h.quantity); return m; }, new Map<string, number>())].map(([key, quantity]) => { const [year, product, unit] = key.split('|'); return { year, product, unit, quantity }; }).sort((a,b) => a.year.localeCompare(b.year));
  const feedingByUnit = [...selectedRows.filter((r) => r.sourceId.startsWith('feeding:')).reduce((m, r) => m.set(r.unit, (m.get(r.unit) ?? 0) + (r.quantity ?? 0)), new Map<string, number>())].map(([unit, quantity]) => ({ unit, quantity }));
  const strength = { strong: 0, medium: 0, weak: 0, under_review: 0 };
  for (const h of hivesFiltered.filter((h) => h.status === 'active')) strength[h.strength]++;
  return { rows, totals: { apiaries: apiaries.filter((a) => !filters.apiaryId || a.id === filters.apiaryId).length, activeHives: hivesFiltered.filter((h) => h.status === 'active' && h.kind === 'hive').length, activeNuclei: hivesFiltered.filter((h) => h.status === 'active' && h.kind === 'nucleus').length, deadColonies: hivesFiltered.filter((h) => h.status === 'dead').length, soldColonies: hivesFiltered.filter((h) => h.status === 'sold').length, inspections: count('inspection'), openIncidents: selectedIncidents.filter((x) => x.status !== 'resolved').length, resolvedIncidents: selectedIncidents.filter((x) => x.status === 'resolved').length, totalIncidents: selectedIncidents.length, treatments: count('treatment'), feedingEvents: count('feeding'), feedingByUnit, harvestEvents: count('harvest'), reproductions: count('reproduction') }, strength, harvests: sumHarvests(selectedHarvests), harvestsByApiary, harvestsByYear, incidents: [...selectedIncidents.reduce((m, x) => m.set(x.type, (m.get(x.type) ?? 0) + 1), new Map<string, number>())].map(([type, count]) => ({ type, count })).sort((a, b) => b.count - a.count), monthly: [...monthlyMap.values()].sort((a, b) => a.month.localeCompare(b.month)) };
}

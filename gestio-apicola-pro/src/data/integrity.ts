import { validateApiary, validateHive, validateQueen, validateTreatment, validateFeeding, validateHarvest, validateReproduction, validateWorker, validatePhoto } from '../domain/validation';
import { PHOTO_KIND_LABELS } from '../domain/photos';
import { nowIso } from '../domain/ids';
import type { EntityName, ISODateTime, UUID } from '../domain/types';
import type { ApiariDatabase } from './db';
import { logOperation } from './operationLog';

export interface IntegrityIssue {
  code: 'invalid_record' | 'orphan_hive' | 'duplicate_code' | 'missing_history' | 'stale_history' | 'orphan_field_record';
  entityId: UUID;
  message: string;
}

export interface IntegrityReport {
  checkedAt: ISODateTime;
  checked: {
    apiaries: number; hives: number; changes: number; queens: number;
    treatments: number; feedings: number; harvests: number; reproductions: number; workers: number;
    photos: number;
  };
  issues: IntegrityIssue[];
}

/**
 * Revisa la coherència de les dades. Només informa: mai no modifica res automàticament.
 * Comprova validesa dels registres, ruscos sense apiari i que l'historial de canvis coincideixi amb cada registre.
 */
export async function checkIntegrity(database: ApiariDatabase): Promise<IntegrityReport> {
  const { apiaries, hives, changes, inspections, incidents, queens, treatments, feedings, harvests, reproductions, workers, photos } = await database.transaction('r', [database.apiaries, database.hives, database.changeLog, database.inspections, database.incidents, database.queens, database.treatments, database.feedings, database.harvests, database.reproductions, database.workers, database.photos], async () => ({
    apiaries: await database.apiaries.toArray(),
    hives: await database.hives.toArray(),
    changes: await database.changeLog.toArray(),
    inspections: await database.inspections.toArray(),
    incidents: await database.incidents.toArray(),
    queens: await database.queens.toArray(),
    treatments: await database.treatments.toArray(),
    feedings: await database.feedings.toArray(),
    harvests: await database.harvests.toArray(),
    reproductions: await database.reproductions.toArray(),
    workers: await database.workers.toArray(),
    photos: await database.photos.toArray(),
  }));

  const issues: IntegrityIssue[] = [];
  const apiaryById = new Map(apiaries.map((a) => [a.id, a]));
  const latest = new Map<string, number>();
  for (const c of changes) {
    const key = `${c.entity}:${c.entityId}`;
    latest.set(key, Math.max(latest.get(key) ?? 0, c.version));
  }

  const checkHistory = (entity: EntityName, id: UUID, version: number, label: string) => {
    const last = latest.get(`${entity}:${id}`);
    if (last === undefined) issues.push({ code: 'missing_history', entityId: id, message: `${label}: no té cap entrada al registre de canvis.` });
    else if (last !== version) issues.push({ code: 'stale_history', entityId: id, message: `${label}: la versió ${version} no coincideix amb l'últim canvi registrat (${last}).` });
  };

  for (const a of apiaries) {
    const label = `Apiari «${a.name}»`;
    for (const e of validateApiary(a)) issues.push({ code: 'invalid_record', entityId: a.id, message: `${label}: ${e.message}` });
    checkHistory('apiary', a.id, a.version, label);
  }
  const codeOwners = new Map<string, number>();
  for (const h of hives) if (!h.deletedAt) codeOwners.set(h.code.trim().toLowerCase(), (codeOwners.get(h.code.trim().toLowerCase()) ?? 0) + 1);
  for (const h of hives) {
    const label = `Rusc «${h.code}»`;
    for (const e of validateHive(h)) issues.push({ code: 'invalid_record', entityId: h.id, message: `${label}: ${e.message}` });
    if (!h.deletedAt && h.apiaryId !== null) {
      const apiary = apiaryById.get(h.apiaryId);
      if (!apiary) issues.push({ code: 'orphan_hive', entityId: h.id, message: `${label}: l'apiari assignat no existeix.` });
      else if (apiary.deletedAt) issues.push({ code: 'orphan_hive', entityId: h.id, message: `${label}: l'apiari assignat és a la paperera.` });
    }
    if (!h.deletedAt && (codeOwners.get(h.code.trim().toLowerCase()) ?? 0) > 1) issues.push({ code: 'duplicate_code', entityId: h.id, message: `${label}: el codi està repetit en més d'un rusc.` });
    checkHistory('hive', h.id, h.version, label);
  }

  const hiveIds = new Set(hives.map(h => h.id));
  const activeQueenByHive = new Set<string>();
  for (const queen of queens) {
    for (const e of validateQueen(queen)) issues.push({ code: 'invalid_record', entityId: queen.id, message: `Reina ${queen.id}: ${e.message}` });
    checkHistory('queen', queen.id, queen.version, `Reina ${queen.identifier || queen.id}`);
    if (!hiveIds.has(queen.hiveId)) issues.push({ code: 'orphan_field_record', entityId: queen.id, message: `Reina ${queen.id}: el rusc associat no existeix.` });
    if (!queen.deletedAt && queen.status === 'active') {
      if (activeQueenByHive.has(queen.hiveId)) issues.push({ code: 'invalid_record', entityId: queen.id, message: `El rusc ${queen.hiveId} té més d'una reina activa.` });
      activeQueenByHive.add(queen.hiveId);
    }
  }
  const apiaryIds = new Set(apiaries.map(a => a.id));
  for (const r of inspections) if (r.apiaryId && !apiaryIds.has(r.apiaryId)) issues.push({ code: 'orphan_field_record', entityId: r.id, message: `Revisió ${r.id}: l'apiari associat no existeix.` });
  for (const r of incidents) if (r.apiaryId && !apiaryIds.has(r.apiaryId)) issues.push({ code: 'orphan_field_record', entityId: r.id, message: `Incidència ${r.id}: l'apiari associat no existeix.` });

  // ---- Fase 5.2: cures i collites ----
  for (const t of treatments) {
    for (const e of validateTreatment(t)) issues.push({ code: 'invalid_record', entityId: t.id, message: `Tractament ${t.id}: ${e.message}` });
    checkHistory('treatment', t.id, t.version, `Tractament de ${t.product}`);
    if (!hiveIds.has(t.hiveId)) issues.push({ code: 'orphan_field_record', entityId: t.id, message: `Tractament ${t.id}: el rusc associat no existeix.` });
  }
  for (const f of feedings) {
    for (const e of validateFeeding(f)) issues.push({ code: 'invalid_record', entityId: f.id, message: `Alimentació ${f.id}: ${e.message}` });
    checkHistory('feeding', f.id, f.version, 'Alimentació');
    if (!hiveIds.has(f.hiveId)) issues.push({ code: 'orphan_field_record', entityId: f.id, message: `Alimentació ${f.id}: el rusc associat no existeix.` });
  }
  for (const h of harvests) {
    for (const e of validateHarvest(h)) issues.push({ code: 'invalid_record', entityId: h.id, message: `Collita ${h.id}: ${e.message}` });
    checkHistory('harvest', h.id, h.version, 'Collita');
    if (!apiaryIds.has(h.apiaryId)) issues.push({ code: 'orphan_field_record', entityId: h.id, message: `Collita ${h.id}: l'apiari associat no existeix.` });
  }
  for (const r of reproductions) {
    for (const e of validateReproduction(r)) issues.push({ code: 'invalid_record', entityId: r.id, message: `Divisió ${r.id}: ${e.message}` });
    checkHistory('reproduction', r.id, r.version, 'Divisió');
    if (!hiveIds.has(r.sourceHiveId)) issues.push({ code: 'orphan_field_record', entityId: r.id, message: `Divisió ${r.id}: el rusc d'origen no existeix.` });
    if (!hiveIds.has(r.destinationHiveId)) issues.push({ code: 'orphan_field_record', entityId: r.id, message: `Divisió ${r.id}: la destinació no existeix.` });
  }

  // ---- Fase 6: treballadors i permisos ----
  const workerIds = new Set(workers.map((w) => w.id));
  for (const w of workers) {
    for (const e of validateWorker(w)) issues.push({ code: 'invalid_record', entityId: w.id, message: `Treballador ${w.name || w.id}: ${e.message}` });
    checkHistory('worker', w.id, w.version, `Treballador ${w.name || w.id}`);
  }
  for (const a of apiaries) {
    if (!a.deletedAt && a.responsibleWorkerId !== null && !workerIds.has(a.responsibleWorkerId)) {
      issues.push({ code: 'orphan_field_record', entityId: a.id, message: `Apiari «${a.name}»: el treballador responsable no existeix.` });
    }
  }

  // ---- Fase 8: fotografies ----
  for (const p of photos) {
    for (const e of validatePhoto(p)) issues.push({ code: 'invalid_record', entityId: p.id, message: `Fotografia ${p.id}: ${e.message}` });
    checkHistory('photo', p.id, p.version, `Fotografia de ${p.kind === 'hive' ? 'rusc' : 'apiari'}`);
    const target = p.kind === 'hive' ? hiveIds.has(p.targetId) : apiaryIds.has(p.targetId);
    if (!target) issues.push({ code: 'orphan_field_record', entityId: p.id, message: `${PHOTO_KIND_LABELS[p.kind] ?? 'Fotografia'} ${p.id}: l'apiari o rusc al qual pertany no existeix.` });
  }

  const report: IntegrityReport = {
    checkedAt: nowIso(),
    checked: {
      apiaries: apiaries.length, hives: hives.length, changes: changes.length, queens: queens.length,
      treatments: treatments.length, feedings: feedings.length, harvests: harvests.length, reproductions: reproductions.length,
      workers: workers.length,
      photos: photos.length,
    },
    issues,
  };
  await logOperation(database, 'integrity_check', issues.length === 0 ? 'Comprovació d\'integritat: cap problema.' : `Comprovació d'integritat: ${issues.length} problemes.`, { issues: issues.length });
  return report;
}

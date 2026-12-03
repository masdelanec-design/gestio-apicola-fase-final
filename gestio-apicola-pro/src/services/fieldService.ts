import type { ApiariDatabase } from '../data/db';
import { newUuid, nowIso } from '../domain/ids';
import type { ApiaryInspection, ApiaryIncident, UUID } from '../domain/types';
import type { WriteContext } from '../data/repository';

export type NewInspection = Omit<ApiaryInspection, 'id'|'createdAt'|'updatedAt'|'createdBy'|'updatedBy'|'originDeviceId'|'version'|'deletedAt'>;
export type NewIncident = Omit<ApiaryIncident, 'id'|'createdAt'|'updatedAt'|'createdBy'|'updatedBy'|'originDeviceId'|'version'|'deletedAt'|'statusHistory'>;

const INCIDENT_TYPES = ['weather','fire','flood','theft','vandalism','damage','access','equipment','pest','sanitary','other'];
const INCIDENT_SEVERITIES = ['low','medium','high','critical'];

export function createFieldService(database: ApiariDatabase, context: WriteContext) {
  async function ensureApiary(apiaryId: UUID) {
    const apiary = await database.apiaries.get(apiaryId);
    if (!apiary || apiary.deletedAt) throw new Error('L’apiari no existeix o està a la paperera.');
    return apiary;
  }
  function base<T extends object>(data: T) {
    const now = nowIso();
    return { ...data, id: newUuid(), createdAt: now, updatedAt: now, createdBy: context.actorId,
      updatedBy: context.actorId, originDeviceId: context.deviceId, version: 1, deletedAt: null };
  }
  return {
    async listInspections(apiaryId?: UUID) {
      const rows = apiaryId ? await database.inspections.where('apiaryId').equals(apiaryId).toArray() : await database.inspections.toArray();
      return rows.filter(x => !x.deletedAt).sort((a,b) => b.inspectedAt.localeCompare(a.inspectedAt));
    },
    async addInspection(input: NewInspection) {
      await ensureApiary(input.apiaryId ?? '');
      if (!Number.isFinite(Date.parse(input.inspectedAt)) || Date.parse(input.inspectedAt) > Date.now() + 60_000) throw new Error('La data de revisió no és vàlida o és futura.');
      if (input.workPerformed.length > 5000 || input.observations.length > 5000) throw new Error('El text no pot superar 5.000 caràcters.');
      if (!input.workPerformed.trim() && !input.observations.trim()) throw new Error('Indica les tasques realitzades o alguna observació.');
      if (input.nextVisitOn && (!/^\d{4}-\d{2}-\d{2}$/.test(input.nextVisitOn) || Number.isNaN(Date.parse(input.nextVisitOn)))) throw new Error('La data de pròxima visita no és vàlida.');
      const record = base(input) as ApiaryInspection;
      await database.inspections.add(record);
      return record;
    },
    async updateInspection(id: UUID, patch: Partial<NewInspection>, expectedVersion: number) {
      const current = await database.inspections.get(id);
      if (!current || current.deletedAt) throw new Error('La revisió no existeix.');
      if (current.version !== expectedVersion) throw new Error('La revisió ha canviat en un altre procés. Torna-la a obrir.');
      const next = { ...current, ...patch, updatedAt: nowIso(), updatedBy: context.actorId, version: current.version + 1 };
      if (patch.inspectedAt !== undefined && (!Number.isFinite(Date.parse(next.inspectedAt)) || Date.parse(next.inspectedAt) > Date.now() + 60_000)) throw new Error('La data de revisió no és vàlida o és futura.');
      if (patch.nextVisitOn !== undefined && next.nextVisitOn && (!/^\d{4}-\d{2}-\d{2}$/.test(next.nextVisitOn) || Number.isNaN(Date.parse(next.nextVisitOn)))) throw new Error('La data de pròxima visita no és vàlida.');
      if (!next.workPerformed.trim() && !next.observations.trim()) throw new Error('Indica les tasques realitzades o alguna observació.');
      if (next.workPerformed.length > 5000 || next.observations.length > 5000) throw new Error('El text no pot superar 5.000 caràcters.');
      await database.inspections.put(next); return next;
    },
    async listIncidents(filters: { apiaryId?: UUID; openOnly?: boolean } = {}) {
      let rows = filters.apiaryId ? await database.incidents.where('apiaryId').equals(filters.apiaryId).toArray() : await database.incidents.toArray();
      rows = rows.filter(x => !x.deletedAt && (!filters.openOnly || x.status !== 'resolved'));
      return rows.sort((a,b) => b.occurredAt.localeCompare(a.occurredAt));
    },
    async addIncident(input: NewIncident) {
      await ensureApiary(input.apiaryId ?? '');
      if (!Number.isFinite(Date.parse(input.occurredAt))) throw new Error('La data de la incidència no és vàlida.');
      if (!['weather','fire','flood','theft','vandalism','damage','access','equipment','pest','sanitary','other'].includes(input.type)) throw new Error('El tipus d’incidència no és vàlid.');
      if (!INCIDENT_SEVERITIES.includes(input.severity)) throw new Error('La gravetat no és vàlida.');
      if (!input.title.trim()) throw new Error('El títol de la incidència és obligatori.');
      if (!input.description.trim()) throw new Error('Descriu què ha passat.');
      if (input.title.length > 160 || input.description.length > 5000 || input.actionTaken.length > 5000) throw new Error('El text supera la longitud permesa.');
      const record = base({ ...input, statusHistory: [{ status: input.status, at: nowIso() }] }) as ApiaryIncident;
      await database.incidents.add(record);
      return record;
    },
    async updateIncident(id: UUID, patch: Partial<NewIncident>, expectedVersion: number) {
      const current = await database.incidents.get(id);
      if (!current || current.deletedAt) throw new Error('La incidència no existeix.');
      if (current.version !== expectedVersion) throw new Error('La incidència ha canviat en un altre procés. Torna-la a obrir.');
      const at = nowIso();
      const next = { ...current, ...patch, updatedAt: at, updatedBy: context.actorId, version: current.version + 1, statusHistory: patch.status && patch.status !== current.status ? [...current.statusHistory, { status: patch.status, at }] : current.statusHistory };
      if (patch.occurredAt !== undefined && !Number.isFinite(Date.parse(next.occurredAt))) throw new Error('La data de la incidència no és vàlida.');
      if (patch.type !== undefined && !INCIDENT_TYPES.includes(next.type)) throw new Error('El tipus d’incidència no és vàlid.');
      if (patch.severity !== undefined && !INCIDENT_SEVERITIES.includes(next.severity)) throw new Error('La gravetat no és vàlida.');
      if (patch.title !== undefined && !next.title.trim()) throw new Error('El títol de la incidència és obligatori.');
      if (patch.description !== undefined && !next.description.trim()) throw new Error('Descriu què ha passat.');
      if (next.title.length > 160 || next.description.length > 5000 || next.actionTaken.length > 5000) throw new Error('El text supera la longitud permesa.');
      if (next.status === 'resolved' && !next.resolvedAt) next.resolvedAt = nowIso();
      if (next.status !== 'resolved') next.resolvedAt = null;
      await database.incidents.put(next); return next;
    },
  };
}

import { KIND_LABELS, STATUS_LABELS, STRENGTH_LABELS } from './colony';
import { PHOTO_KIND_LABELS } from './photos';
import { WORKER_ROLE_LABELS, type WorkerRole } from './permissions';
import { QUEEN_COLOR_LABELS, type QueenColor } from './types';
import type { ChangeLogEntry, ChangeOperation, EntityName, ISODateTime, UUID } from './types';

export interface HistoryNames {
  apiary: (id: UUID) => string;
  hive: (id: UUID) => string;
  queen?: (id: UUID) => string;
  worker?: (id: UUID) => string;
}

export interface HistoryItem {
  id: UUID;
  at: ISODateTime;
  entity: EntityName;
  entityId: UUID;
  operation: ChangeOperation;
  /** «Rusc R-12» o «Apiari Nord». */
  subject: string;
  text: string;
  authorId: UUID | null;
  /** Apiaris que hi intervenen (per a l'historial d'un apiari). */
  apiaryIds: UUID[];
}

export const QUEEN_STATUS_LABELS: Record<string, string> = {
  active: 'Activa', superseded: 'Substituïda', lost: 'Perduda', dead: 'Morta',
};

export const FEEDING_KIND_LABELS: Record<string, string> = {
  syrup: 'Síropa', fondant: 'Fondant', pollen_patty: 'Pasta de pol·len', other: 'Altra',
};

export const TREATMENT_TARGET_LABELS: Record<string, string> = {
  varroa: 'Varroa', nosema: 'Nosema', foulbrood: 'Loques', other: 'Altra patologia',
};

export const TREATMENT_METHOD_LABELS: Record<string, string> = {
  vapor: 'Sublimació (vapor)', trickle: 'Degoteig', strip: 'Tires', spray: 'Polsvorització', other: 'Altra via',
};

/** Nom curt de cada entitat, per a llistats d'activitat. */
export const ENTITY_LABELS: Record<EntityName, string> = {
  apiary: 'Apiari', hive: 'Rusc', queen: 'Reina', treatment: 'Tractament', feeding: 'Alimentació',
  harvest: 'Collita', reproduction: 'Divisió', worker: 'Treballador', photo: 'Fotografia',
};

export const OPERATION_LABELS: Record<ChangeOperation, string> = {
  create: 'Creat', update: 'Actualitzat', delete: 'Eliminat', restore: 'Restaurat',
};

const HARVEST_PRODUCT_LABELS: Record<string, string> = {
  honey: 'Mel', wax: 'Cera', pollen: 'Pol·len', propolis: 'Pròpolis', royal_jelly: 'Gelea reial',
};

/** Etiquetes per camp i per entitat: `origin` vol dir «Origen» al rusc i «Procedència» a la reina. */
const FIELD_LABELS: Record<EntityName, Record<string, string>> = {
  apiary: {
    name: 'Nom', latitude: 'Latitud', longitude: 'Longitud', manager: 'Responsable',
    responsibleWorkerId: 'Responsable', registeredOn: 'Data d\'alta', notes: 'Observacions',
  },
  hive: {
    code: 'Codi', kind: 'Tipus', strength: 'Força', status: 'Estat', origin: 'Origen',
    registeredOn: 'Data d\'alta', qrCode: 'Codi QR', apiaryId: 'Apiari', notes: 'Observacions',
  },
  queen: {
    hiveId: 'Rusc', identifier: 'Identificació', introducedOn: 'Data d’introducció', origin: 'Procedència',
    geneticLine: 'Línia genètica', layingQuality: 'Qualitat de posta', color: 'Color', status: 'Estat', notes: 'Observacions',
  },
  treatment: {
    hiveId: 'Rusc', product: 'Producte', target: 'Contra', method: 'Via d’aplicació', dose: 'Dosi',
    appliedOn: 'Data d’aplicació', completedOn: 'Data de finalització', withdrawalDays: 'Dies de retirada',
    notes: 'Observacions',
  },
  feeding: {
    hiveId: 'Rusc', kind: 'Tipus', amount: 'Quantitat', unit: 'Unitat', fedOn: 'Data', notes: 'Observacions',
  },
  harvest: {
    apiaryId: 'Apiari', product: 'Producte', quantity: 'Quantitat', unit: 'Unitat',
    harvestedOn: 'Data de collita', notes: 'Observacions',
  },
  reproduction: {
    sourceHiveId: 'Rusc d’origen', destinationHiveId: 'Destinació', performedOn: 'Data',
    broodFrames: 'Quadres de cria', queenNote: 'Reina', notes: 'Observacions',
  },
  worker: {
    name: 'Nom', phone: 'Telèfon', role: 'Rol', active: 'Estat', notes: 'Observacions',
  },
  photo: {
    kind: 'Tipus', targetId: 'Registre enllaçat', capturedOn: 'Data', notes: 'Observacions',
    mimeType: 'Format', width: 'Amplada', height: 'Alçada', sizeBytes: 'Mida',
  },
};

const truncate = (text: string, max = 40): string => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

function formatValue(field: string, value: unknown, names: HistoryNames, entity: EntityName): string {
  if (value === null || value === undefined || value === '') {
    if (field === 'apiaryId') return 'cap apiari';
    if (field === 'hiveId' || field === 'sourceHiveId' || field === 'destinationHiveId') return 'cap rusc';
    return 'buit';
  }
  if (field === 'apiaryId') return `«${names.apiary(String(value))}»`;
  if (field === 'hiveId' || field === 'sourceHiveId' || field === 'destinationHiveId') return `«${names.hive(String(value))}»`;
  if (field === 'responsibleWorkerId') return `«${names.worker?.(String(value)) ?? String(value)}»`;
  if (field === 'role') return WORKER_ROLE_LABELS[value as WorkerRole] ?? String(value);
  if (field === 'active') return value === true ? 'actiu' : 'de baixa';
  if (field === 'kind') return entity === 'feeding'
    ? FEEDING_KIND_LABELS[value as string] ?? String(value)
    : KIND_LABELS[value as keyof typeof KIND_LABELS] ?? String(value);
  if (field === 'strength') return STRENGTH_LABELS[value as keyof typeof STRENGTH_LABELS] ?? String(value);
  if (field === 'status') return entity === 'queen'
    ? QUEEN_STATUS_LABELS[value as string] ?? String(value)
    : STATUS_LABELS[value as keyof typeof STATUS_LABELS] ?? String(value);
  if (field === 'color') return QUEEN_COLOR_LABELS[value as QueenColor] ?? String(value);
  if (field === 'product') return HARVEST_PRODUCT_LABELS[value as string] ?? String(value);
  if (field === 'kind' && entity === 'photo') return PHOTO_KIND_LABELS[value as string] ?? String(value);
  return typeof value === 'string' ? `«${truncate(value)}»` : String(value);
}

/**
 * Reconstrueix l'historial llegible a partir del registre de canvis. Com que cada canvi només porta els camps
 * nous, es reprodueix la història de cada registre en ordre de versió per saber quin era el valor anterior.
 */
export function buildHistory(entries: readonly ChangeLogEntry[], names: HistoryNames): HistoryItem[] {
  const byRecord = new Map<string, ChangeLogEntry[]>();
  for (const entry of entries) {
    const key = `${entry.entity}:${entry.entityId}`;
    byRecord.set(key, [...(byRecord.get(key) ?? []), entry]);
  }

  const items: HistoryItem[] = [];
  for (const list of byRecord.values()) {
    let state: Record<string, unknown> = {};
    for (const entry of [...list].sort((a, b) => a.version - b.version)) {
      const before = state;
      state = { ...state, ...entry.changes };
      const subject = entry.entity === 'hive' ? `Rusc ${names.hive(entry.entityId)}`
        : entry.entity === 'queen' ? `Reina ${names.queen?.(entry.entityId) ?? entry.entityId}`
        : entry.entity === 'apiary' ? `Apiari ${names.apiary(entry.entityId)}`
        : entry.entity === 'worker' ? `Treballador ${names.worker?.(entry.entityId) ?? entry.entityId}`
        : entry.entity === 'treatment' ? `Tractament del rusc ${typeof state.hiveId === 'string' ? names.hive(state.hiveId) : '—'}`
        : entry.entity === 'feeding' ? `Alimentació del rusc ${typeof state.hiveId === 'string' ? names.hive(state.hiveId) : '—'}`
        : entry.entity === 'harvest' ? `Collita de l’apiari ${typeof state.apiaryId === 'string' ? names.apiary(state.apiaryId) : '—'}`
        : entry.entity === 'photo'
        ? `${PHOTO_KIND_LABELS[state.kind as string] ?? 'Fotografia'} ${state.kind === 'hive' ? `del rusc ${names.hive(String(state.targetId))}` : `de l'apiari ${names.apiary(String(state.targetId))}`}`
        : `Divisió del rusc ${typeof state.sourceHiveId === 'string' ? names.hive(state.sourceHiveId) : '—'}`;
      let text: string;
      if (entry.operation === 'create') {
        text = entry.entity === 'hive' && state.apiaryId ? `Creat a l'apiari ${formatValue('apiaryId', state.apiaryId, names, entry.entity)}` : 'Creat';
      } else if (entry.operation === 'delete') {
        text = 'Enviat a la paperera';
      } else if (entry.operation === 'restore') {
        text = 'Restaurat de la paperera';
      } else {
        text = Object.entries(entry.changes).map(([field, value]) => {
          if (field === 'notes') return 'Observacions modificades';
          if (field === 'apiaryId') return `Traslladat de ${formatValue(field, before[field], names, entry.entity)} a ${formatValue(field, value, names, entry.entity)}`;
          return `${FIELD_LABELS[entry.entity][field] ?? field}: ${formatValue(field, before[field], names, entry.entity)} → ${formatValue(field, value, names, entry.entity)}`;
        }).join('; ');
      }
      const apiaryIds = entry.entity === 'apiary'
        ? [entry.entityId]
        : entry.entity === 'photo'
        ? (state.kind === 'apiary' && typeof state.targetId === 'string' ? [state.targetId] : [])
        : [before.apiaryId, state.apiaryId].filter((id): id is UUID => typeof id === 'string');
      items.push({
        id: entry.id, at: entry.at, entity: entry.entity, entityId: entry.entityId, operation: entry.operation,
        subject, text, authorId: entry.authorId, apiaryIds: [...new Set(apiaryIds)],
      });
    }
  }
  return items.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
}

// ---- v0.12.0: historial d'activitat a la fitxa del rusc ----

/** Dades pròpies del registre d'una activitat: la data en què es va fer i un resum breu. */
export interface ActivityDetail {
  /** Data de realització (AAAA-MM-DD) segons el registre: aplicació, alimentació, introducció… */
  performedOn: string | null;
  /** Resum breu del registre (producte i dosi, quantitat, marcatge i color…). */
  detail: string;
}

/** Element de la línia temporal d'activitat: l'esdeveniment de l'historial amb la data real de l'activitat. */
export interface ActivityItem extends HistoryItem {
  performedOn: string | null;
  detail: string;
}

/**
 * Combina l'historial (registre de canvis) amb les dades dels registres: l'alta d'una activitat porta la seua
 * data de realització i un resum. Ordena de més recent a més antiga per data de realització (o pel dia del
 * canvi, si l'esdeveniment no en té) i, a igualtat de dia, per la marca temporal del registre.
 * No crea ni elimina cap esdeveniment: només afegeix informació als que ja hi ha.
 */
export function buildActivity(items: readonly HistoryItem[], details: ReadonlyMap<string, ActivityDetail>): ActivityItem[] {
  const activity = items.map((item): ActivityItem => {
    const info = item.operation === 'create' ? details.get(`${item.entity}:${item.entityId}`) : undefined;
    return { ...item, performedOn: info?.performedOn ?? null, detail: info?.detail ?? '' };
  });
  const day = (item: ActivityItem) => item.performedOn ?? item.at.slice(0, 10);
  return activity.sort((a, b) => {
    const da = day(a); const dbb = day(b);
    if (da !== dbb) return da < dbb ? 1 : -1;
    return a.at < b.at ? 1 : a.at > b.at ? -1 : 0;
  });
}

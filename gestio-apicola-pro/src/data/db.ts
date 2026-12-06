import Dexie, { type EntityTable } from 'dexie';
import { newUuid, nowIso } from '../domain/ids';
import type { Apiary, ChangeLogEntry, Hive, ApiaryInspection, ApiaryIncident, Queen, Treatment, Feeding, Harvest, Reproduction, Worker, Photo, MetaRecord, OperationLogEntry, Snapshot } from '../domain/types';
import { upgradeApiaryToV3, upgradeHiveToV3 } from '../domain/upgrades';

// Les compilacions embedded normals són de prova i utilitzen una BD separada per no tocar la fase estable.
export const DB_NAME = import.meta.env.VITE_DEMO_MODE === 'true'
  ? 'gestio-apicola-pro-demo-crowdfunding'
  : import.meta.env.VITE_SAFE_TEST_DB === 'true'
    ? 'gestio-apicola-pro-test-v09'
    : 'gestio-apicola-pro';

/**
 * Base de dades local (IndexedDB via Dexie).
 *
 * MIGRACIONS: cada canvi d'esquema afegeix un `this.version(n+1)` nou (mai no es modifica una versió ja publicada)
 * amb la seva funció `upgrade`, que s'executa dins una transacció: si falla, la base de dades queda a la versió anterior.
 * Cada migració deixa una entrada al registre d'operacions.
 */
export class ApiariDatabase extends Dexie {
  meta!: EntityTable<MetaRecord, 'key'>;
  apiaries!: EntityTable<Apiary, 'id'>;
  hives!: EntityTable<Hive, 'id'>;
  changeLog!: EntityTable<ChangeLogEntry, 'id'>;
  operationLog!: EntityTable<OperationLogEntry, 'id'>;
  snapshots!: EntityTable<Snapshot, 'id'>;
  inspections!: EntityTable<ApiaryInspection, 'id'>;
  incidents!: EntityTable<ApiaryIncident, 'id'>;
  queens!: EntityTable<Queen, 'id'>;
  treatments!: EntityTable<Treatment, 'id'>;
  feedings!: EntityTable<Feeding, 'id'>;
  harvests!: EntityTable<Harvest, 'id'>;
  reproductions!: EntityTable<Reproduction, 'id'>;
  workers!: EntityTable<Worker, 'id'>;
  photos!: EntityTable<Photo, 'id'>;

  constructor(name: string = DB_NAME) {
    super(name);

    this.version(1).stores({
      meta: 'key',
      apiaries: 'id, name, updatedAt, deletedAt',
      hives: 'id, apiaryId, kind, strength, updatedAt, deletedAt',
      changeLog: 'id, at, originDeviceId, [entity+entityId]',
    });

    // v2 (Fase 2): número de versió per registre, registre d'operacions i còpies automàtiques.
    this.version(2)
      .stores({
        operationLog: 'id, at, type',
        snapshots: 'id, createdAt',
      })
      .upgrade(async (tx) => {
        for (const table of ['apiaries', 'hives']) {
          await tx.table(table).toCollection().modify((record: { version?: number }) => {
            record.version ??= 1;
          });
        }
        await tx.table('operationLog').add({
          id: newUuid(), at: nowIso(), type: 'migration',
          summary: 'Base de dades actualitzada de la versió 1 a la 2.', details: { from: 1, to: 2 },
        });
      });

    // v3 (Fase 3): fitxes d'apiaris i ruscos (estat, origen, QR, data d'alta, responsable) i índex per codi de rusc.
    this.version(3)
      .stores({
        hives: 'id, apiaryId, code, kind, strength, status, updatedAt, deletedAt',
      })
      .upgrade(async (tx) => {
        await tx.table('apiaries').toCollection().modify(upgradeApiaryToV3);
        await tx.table('hives').toCollection().modify(upgradeHiveToV3);
        await tx.table('operationLog').add({
          id: newUuid(), at: nowIso(), type: 'migration',
          summary: 'Base de dades actualitzada de la versió 2 a la 3.', details: { from: 2, to: 3 },
        });
      });

    // v4 (Fase 4): revisions de camp i incidències amb historial independent i permanent.
    this.version(4).stores({
      inspections: 'id, hiveId, inspectedAt, strength, broodStatus, updatedAt, deletedAt, [hiveId+inspectedAt]',
      incidents: 'id, hiveId, occurredAt, type, severity, status, updatedAt, deletedAt, [hiveId+occurredAt], [status+occurredAt]',
    }).upgrade(async (tx) => {
      await tx.table('operationLog').add({
        id: newUuid(), at: nowIso(), type: 'migration',
        summary: 'Base de dades actualitzada de la versió 3 a la 4 (revisions i incidències).', details: { from: 3, to: 4 },
      });
    });

    // v5: revisions i incidències passen a ser registres generals de l'apiari.
    // Els registres v4 es migren a l'apiari del rusc i les dades específiques es conserven en observacions/descripció.
    this.version(5).stores({
      inspections: 'id, apiaryId, inspectedAt, updatedAt, deletedAt, [apiaryId+inspectedAt]',
      incidents: 'id, apiaryId, occurredAt, type, severity, status, updatedAt, deletedAt, [apiaryId+occurredAt], [status+occurredAt]',
    }).upgrade(async (tx) => {
      const hives = await tx.table('hives').toArray();
      const hiveById = new Map<string, any>(hives.map((h: any) => [h.id, h] as [string, any]));
      const strengthLabels: Record<string, string> = { strong: 'Forta', medium: 'Mitjana', weak: 'Fluixa', under_review: 'En revisió' };
      const broodLabels: Record<string, string> = { good: 'Bona', patchy: 'Discontínua', poor: 'Escassa', none: 'Sense cria', not_checked: 'No comprovada' };
      const reserveLabels: Record<string, string> = { '0': 'absents', '1': 'baixes', '2': 'mitjanes', '3': 'abundants' };
      const yesNoLabels: Record<string, string> = { true: 'sí', false: 'no' };
      await tx.table('inspections').toCollection().modify((r: any) => {
        const hive: any = hiveById.get(r.hiveId);
        r.apiaryId = hive?.apiaryId ?? null;
        const details = [
          `Força de la colònia: ${strengthLabels[r.strength as string] ?? r.strength ?? '—'}.`,
          `Cria: ${broodLabels[r.broodStatus as string] ?? r.broodStatus ?? '—'}.`,
          `Ous: ${yesNoLabels[String(r.eggsPresent)] ?? 'no comprovat'}; reina vista: ${yesNoLabels[String(r.queenSeen)] ?? 'no comprovada'}.`,
          `Reserves de mel: ${reserveLabels[r.honeyStores as string] ?? '—'}; pol·len: ${reserveLabels[r.pollenStores as string] ?? '—'}.`,
          r.broodScratch ? 'Es va fer comprovació de cria ratllada.' : '',
        ].filter(Boolean).join(' ');
        r.workPerformed = '';
        r.observations = [r.notes, `Dades de la revisió antiga del rusc ${hive?.code ?? r.hiveId}: ${details}`].filter(Boolean).join('\n\n');
        delete r.hiveId; delete r.strength; delete r.broodStatus; delete r.eggsPresent; delete r.queenSeen;
        delete r.honeyStores; delete r.pollenStores; delete r.broodScratch; delete r.notes;
      });
      await tx.table('incidents').toCollection().modify((r: any) => {
        const hive: any = hiveById.get(r.hiveId);
        r.apiaryId = hive?.apiaryId ?? null;
        const oldType = r.type;
        if (oldType === 'disease') r.type = 'sanitary';
        if (['mortality','queenless'].includes(oldType)) r.type = 'other';
        if (['mortality','queenless','disease'].includes(oldType)) {
          r.description = `${r.description}\n\nTipus del registre antic de rusc: ${oldType}.`;
        }
        r.description = `${r.description}${hive ? `\n\nRegistre antic associat al rusc ${hive.code}.` : `\n\nRegistre antic associat a l'identificador de rusc ${r.hiveId}.`}`;
        delete r.hiveId;
      });
      await tx.table('operationLog').add({
        id: newUuid(), at: nowIso(), type: 'migration',
        summary: 'Revisions i incidències convertides a registres generals d’apiari (v5).', details: { from: 4, to: 5 },
      });
    });

    // v6 (Fase 5.1): historial de reines vinculat als ruscos.
    this.version(6).stores({
      queens: 'id, hiveId, introducedOn, status, updatedAt, deletedAt, [hiveId+introducedOn], [hiveId+status]',
    }).upgrade(async (tx) => {
      await tx.table('operationLog').add({
        id: newUuid(), at: nowIso(), type: 'migration',
        summary: 'Base de dades actualitzada a v6 (gestió de reines).', details: { from: 5, to: 6 },
      });
    });

    // v7 (Fase 5.2): tractaments, alimentacions, collites i divisions de reproducció.
    this.version(7).stores({
      treatments: 'id, hiveId, appliedOn, target, updatedAt, deletedAt, [hiveId+appliedOn]',
      feedings: 'id, hiveId, fedOn, kind, updatedAt, deletedAt, [hiveId+fedOn]',
      harvests: 'id, apiaryId, harvestedOn, product, updatedAt, deletedAt, [apiaryId+harvestedOn]',
      reproductions: 'id, sourceHiveId, destinationHiveId, performedOn, updatedAt, deletedAt, [sourceHiveId+performedOn], [destinationHiveId+performedOn]',
    }).upgrade(async (tx) => {
      await tx.table('operationLog').add({
        id: newUuid(), at: nowIso(), type: 'migration',
        summary: 'Base de dades actualitzada a v7 (tractaments, alimentació, reproducció i collites).', details: { from: 6, to: 7 },
      });
    });

    // v8 (Fase 6): treballadors i permisos; l'apiari enllaça el seu treballador responsable
    // i el registre de canvis s'indexa per autor (traçabilitat de qui firma cada canvi).
    this.version(8).stores({
      workers: 'id, name, role, active, updatedAt, deletedAt',
      changeLog: 'id, at, originDeviceId, authorId, [entity+entityId]',
    }).upgrade(async (tx) => {
      await tx.table('apiaries').toCollection().modify((apiary: { responsibleWorkerId?: unknown }) => {
        apiary.responsibleWorkerId ??= null;
      });
      await tx.table('operationLog').add({
        id: newUuid(), at: nowIso(), type: 'migration',
        summary: 'Base de dades actualitzada a v8 (treballadors i permisos).', details: { from: 7, to: 8 },
      });
    });

    // v9 (Fase 8): fotografies com a Blob comprimit en taula pròpia, enllaçades a apiaris o ruscos.
    // La taula comença buida (cap dada anterior no es toca) i s'indexa per objecte enllaçat i data.
    this.version(9).stores({
      photos: 'id, kind, targetId, capturedOn, updatedAt, deletedAt, [kind+targetId], [targetId+capturedOn]',
    }).upgrade(async (tx) => {
      await tx.table('operationLog').add({
        id: newUuid(), at: nowIso(), type: 'migration',
        summary: 'Base de dades actualitzada a v9 (fotografies).', details: { from: 8, to: 9 },
      });
    });
  }
}

export const db = new ApiariDatabase();

import { db } from '../data/db';
import { newUuid, nowIso } from '../domain/ids';
import type {
  Apiary, ApiaryInspection, ApiaryIncident, Feeding, Harvest, Hive, Queen,
  Reproduction, Treatment, Worker,
} from '../domain/types';
import { ACTIVE_WORKER_KEY } from '../services/workersService';

const DEMO_DEVICE = 'demo-crowdfunding-device';

function base() {
  const now = nowIso();
  return {
    id: newUuid(), createdAt: now, updatedAt: now, createdBy: null,
    updatedBy: null, originDeviceId: DEMO_DEVICE, version: 1, deletedAt: null,
  };
}

/**
 * Dades completament fictícies per a la demo audiovisual.
 * Només s'executa amb VITE_DEMO_MODE=true i en una base IndexedDB exclusiva.
 * Mai importa, modifica ni esborra dades de l'usuari.
 */
export async function seedCrowdfundingDemo(): Promise<void> {
  await db.open();
  const existing = await db.apiaries.count();
  if (existing > 0) return;

  const workerId = newUuid();
  const worker: Worker = {
    ...base(), id: workerId, name: 'Laia Ferrer · DEMO', phone: '',
    role: 'owner', active: true, notes: 'Perfil fictici per a demostració',
  };

  const apiaries: Apiary[] = [
    { ...base(), name: 'Serra d’Argent · DEMO', latitude: 41.92, longitude: 0.52, manager: 'Laia Ferrer · DEMO', responsibleWorkerId: workerId, registeredOn: '2024-03-15', notes: 'Ubicació i dades fictícies per a demostració audiovisual.' },
    { ...base(), name: 'Vall de la Mel · DEMO', latitude: 41.78, longitude: 0.68, manager: 'Laia Ferrer · DEMO', responsibleWorkerId: workerId, registeredOn: '2023-02-10', notes: 'Ubicació i dades fictícies per a demostració audiovisual.' },
    { ...base(), name: 'Pinar del Vent · DEMO', latitude: 41.66, longitude: 0.41, manager: 'Laia Ferrer · DEMO', responsibleWorkerId: workerId, registeredOn: '2025-01-20', notes: 'Ubicació i dades fictícies per a demostració audiovisual.' },
  ];
  const strength: Hive['strength'][] = ['strong', 'strong', 'medium', 'weak', 'medium', 'strong', 'under_review', 'medium', 'strong', 'medium', 'weak', 'strong'];
  const hives: Hive[] = Array.from({ length: 12 }, (_, index) => ({
    ...base(), code: `DEMO-${String(index + 1).padStart(3, '0')}`,
    apiaryId: apiaries[Math.floor(index / 4)].id,
    kind: index === 3 || index === 7 ? 'nucleus' : 'hive',
    strength: strength[index], status: 'active', origin: 'Criada per a la demo',
    registeredOn: '2024-04-01', qrCode: null, notes: 'Registre fictici · no correspon a cap explotació real',
  }));

  const queens: Queen[] = hives.map((hive, index) => ({
    ...base(), hiveId: hive.id, identifier: `REINA-DEMO-${String(index + 1).padStart(2, '0')}`,
    introducedOn: '2025-04-12', origin: 'Criada per a la demo', geneticLine: 'Línia demostrativa',
    layingQuality: index % 4 === 0 ? 'excellent' : 'good',
    color: (['blue', 'yellow', 'red', 'green', 'white'] as const)[index % 5],
    status: 'active', notes: 'Reina fictícia per a demostració',
  }));

  const inspections: ApiaryInspection[] = apiaries.map((apiary, index) => ({
    ...base(), apiaryId: apiary.id, inspectedAt: new Date(`2026-11-${String(18 + index).padStart(2, '0')}T09:00:00Z`).toISOString(),
    workPerformed: 'Revisió general de l’apiari, comprovació d’accessos i estat de les colònies.',
    observations: 'Dades fictícies de demostració. Colònies amb activitat regular.',
    nextVisitOn: `2026-12-${String(12 + index).padStart(2, '0')}`,
  }));

  const incidents: ApiaryIncident[] = [{
    ...base(), apiaryId: apiaries[1].id, occurredAt: '2026-11-25T10:30:00.000Z',
    type: 'weather', severity: 'medium', status: 'in_progress',
    statusHistory: [{ status: 'open', at: '2026-11-25T10:30:00.000Z' }, { status: 'in_progress', at: '2026-11-26T08:00:00.000Z' }],
    title: 'Accés afectat per pluges · DEMO',
    description: 'Incidència fictícia: revisar el camí d’accés després de les pluges.',
    actionTaken: 'Inspecció de l’accés programada.', resolvedAt: null,
  }];

  const treatments: Treatment[] = hives.slice(0, 3).map((hive, index) => ({
    ...base(), hiveId: hive.id, product: 'Tractament demostratiu',
    target: 'varroa', method: 'strip', dose: 'Segons fitxa del producte (dada fictícia)',
    appliedOn: `2026-10-${String(10 + index).padStart(2, '0')}`, completedOn: null,
    withdrawalDays: 0, notes: 'Registre fictici; no és una recomanació veterinària.',
  }));
  const feedings: Feeding[] = hives.slice(0, 4).map((hive, index) => ({
    ...base(), hiveId: hive.id, kind: index % 2 ? 'fondant' : 'syrup',
    amount: index % 2 ? 1 : 2.5, unit: index % 2 ? 'kg' : 'l',
    fedOn: `2026-11-${String(20 + index).padStart(2, '0')}`,
    notes: 'Quantitat fictícia per a la demostració.',
  }));
  const harvests: Harvest[] = apiaries.map((apiary, index) => ({
    ...base(), apiaryId: apiary.id, product: 'honey',
    quantity: 86 + index * 37, unit: 'kg',
    harvestedOn: `2026-07-${String(10 + index).padStart(2, '0')}`,
    notes: 'Producció fictícia per a demostració audiovisual.',
  }));
  const reproductions: Reproduction[] = [{
    ...base(), sourceHiveId: hives[0].id, destinationHiveId: hives[3].id,
    performedOn: '2026-05-14', broodFrames: 3,
    queenNote: 'Reina de demostració', notes: 'Divisió fictícia per mostrar la traçabilitat.',
  }];

  await db.transaction('rw', [
    db.meta, db.workers, db.apiaries, db.hives, db.queens, db.inspections,
    db.incidents, db.treatments, db.feedings, db.harvests, db.reproductions,
  ], async () => {
      // Recheck inside the transaction so repeated startup cannot duplicate the sample records.
      if (await db.apiaries.count() > 0) return;
      await db.workers.add(worker);
      await db.apiaries.bulkAdd(apiaries);
      await db.hives.bulkAdd(hives);
      await db.queens.bulkAdd(queens);
      await db.inspections.bulkAdd(inspections);
      await db.incidents.bulkAdd(incidents);
      await db.treatments.bulkAdd(treatments);
      await db.feedings.bulkAdd(feedings);
      await db.harvests.bulkAdd(harvests);
      await db.reproductions.bulkAdd(reproductions);
      await db.meta.put({ key: ACTIVE_WORKER_KEY, value: workerId });
      await db.meta.put({ key: 'demoDataset', value: 'crowdfunding-v1-fictional' });
    },
  );
}

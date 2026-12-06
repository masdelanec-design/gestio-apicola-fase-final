import { db } from './db';
import { newUuid, nowIso } from '../domain/ids';
import { makeApiary, makeHive, makeQueen, makeTreatment, makeFeeding, makeHarvest, makeWorker } from '../test/factories';
import type { ApiaryInspection, ApiaryIncident } from '../domain/types';

const base = () => ({
  id: newUuid(), createdAt: nowIso(), updatedAt: nowIso(), createdBy: null, updatedBy: null,
  originDeviceId: 'crowdfunding-demo', version: 1, deletedAt: null,
});

/** Dades fictícies, carregades només en la base de dades aïllada del mode demo. */
export async function seedCrowdfundingDemo(): Promise<void> {
  if (import.meta.env.MODE !== 'demo') return;
  await db.open();
  if (await db.meta.get('crowdfundingDemoSeeded')) return;

  const workers = [
    makeWorker({ id: 'd0000000-0000-4000-8000-000000000001', name: 'Júlia Ferrer', role: 'owner', phone: '', notes: 'Perfil fictici de demostració.' }),
    makeWorker({ id: 'd0000000-0000-4000-8000-000000000002', name: 'Pau Beltran', role: 'field_worker', phone: '', notes: 'Perfil fictici de demostració.' }),
  ];
  const apiaries = [
    makeApiary({ id: 'a0000000-0000-4000-8000-000000000001', name: 'Serra d’Irta', latitude: 40.37, longitude: 0.27, manager: 'Júlia Ferrer', responsibleWorkerId: workers[0].id, registeredOn: '2024-02-14', notes: 'Apiari de demostració. Dades completament fictícies.' }),
    makeApiary({ id: 'a0000000-0000-4000-8000-000000000002', name: 'Barranc de la Vall', latitude: 40.43, longitude: 0.18, manager: 'Pau Beltran', responsibleWorkerId: workers[1].id, registeredOn: '2023-03-08', notes: 'Apiari de demostració. Dades completament fictícies.' }),
    makeApiary({ id: 'a0000000-0000-4000-8000-000000000003', name: 'Pla de les Oliveres', latitude: 40.31, longitude: 0.12, manager: 'Júlia Ferrer', responsibleWorkerId: workers[0].id, registeredOn: '2025-01-20', notes: 'Apiari de demostració. Dades completament fictícies.' }),
  ];
  const strengths = ['strong','strong','medium','medium','weak','under_review','strong','medium','strong','weak','medium','strong'] as const;
  const hives = strengths.map((strength, i) => makeHive({
    id: `b0000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`,
    code: `IR-${String(i + 1).padStart(3, '0')}`,
    apiaryId: apiaries[i < 5 ? 0 : i < 9 ? 1 : 2].id,
    kind: i === 4 || i === 9 ? 'nucleus' : 'hive',
    strength,
    status: 'active',
    origin: 'Divisió pròpia',
    registeredOn: '2024-03-15',
    notes: 'Registre fictici per a la demostració audiovisual.',
  }));
  const queens = hives.filter((h, i) => i % 2 === 0).map((h, i) => makeQueen({
    id: `c0000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`,
    hiveId: h.id, identifier: `RE-${String(i + 1).padStart(3, '0')}`,
    introducedOn: '2026-03-10', origin: 'Cria pròpia', geneticLine: 'Línia local',
    layingQuality: 'good', color: (['white','yellow','red','green','blue'] as const)[i % 5],
    status: 'active', notes: 'Reina fictícia de demostració.',
  }));
  const inspections: ApiaryInspection[] = apiaries.map((a, i) => ({
    ...base(), apiaryId: a.id, inspectedAt: `2026-11-${String(18 + i).padStart(2,'0')}T09:00:00.000Z`,
    workPerformed: 'Revisió general, comprovació d’accessos i estat de l’entorn.',
    observations: 'Activitat regular. Es recomana seguiment de les colònies més fluixes.',
    nextVisitOn: '2026-12-12',
  }));
  const incidents: ApiaryIncident[] = [{
    ...base(), apiaryId: apiaries[1].id, occurredAt: '2026-11-24T08:30:00.000Z',
    type: 'weather', severity: 'medium', status: 'in_progress',
    statusHistory: [{ status: 'open', at: '2026-11-24T08:30:00.000Z' }, { status: 'in_progress', at: '2026-11-24T10:00:00.000Z' }],
    title: 'Danys lleus després del temporal', description: 'S’ha detectat una incidència fictícia a l’accés de l’apiari.',
    actionTaken: 'Senyalització provisional i revisió programada.', resolvedAt: null,
  }];
  const treatments = hives.slice(0, 4).map((h, i) => makeTreatment({
    id: `e0000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`,
    hiveId: h.id, product: 'Tractament de demostració', target: 'varroa', method: 'strip',
    dose: 'Segons fitxa del producte', appliedOn: '2026-10-15', completedOn: '2026-11-15',
    withdrawalDays: 0, notes: 'Dada fictícia: no és una recomanació veterinària.',
  }));
  const feedings = hives.slice(0, 5).map((h, i) => makeFeeding({
    id: `f0000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`,
    hiveId: h.id, kind: i % 2 ? 'fondant' : 'syrup', amount: i % 2 ? 1 : 2,
    unit: i % 2 ? 'kg' : 'l', fedOn: '2026-11-20', notes: 'Registre fictici de demostració.',
  }));
  const harvests = apiaries.map((a, i) => makeHarvest({
    id: `90000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`,
    apiaryId: a.id, product: 'honey', quantity: 42 + i * 17, unit: 'kg',
    harvestedOn: '2026-06-20', notes: 'Producció fictícia de demostració.',
  }));

  await db.transaction('rw', db.meta, db.apiaries, db.hives, db.queens, db.workers, db.inspections, db.incidents, db.treatments, db.feedings, db.harvests, async () => {
    await Promise.all([
      db.apiaries.bulkPut(apiaries), db.hives.bulkPut(hives), db.queens.bulkPut(queens),
      db.workers.bulkPut(workers), db.inspections.bulkPut(inspections), db.incidents.bulkPut(incidents),
      db.treatments.bulkPut(treatments), db.feedings.bulkPut(feedings), db.harvests.bulkPut(harvests),
      db.meta.put({ key: 'activeWorkerId', value: workers[0].id }),
      db.meta.put({ key: 'crowdfundingDemoSeeded', value: true }),
    ]);
  });
}

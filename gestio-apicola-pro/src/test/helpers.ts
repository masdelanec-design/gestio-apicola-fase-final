import { ApiariDatabase } from '../data/db';
import { createRepositories } from '../data/repositories';
import type { EditableFields } from '../data/repository';
import { newUuid } from '../domain/ids';
import type { Apiary, Feeding, Harvest, Hive, Photo, Queen, Reproduction, Treatment, Worker } from '../domain/types';

export function newTestDb(): ApiariDatabase {
  return new ApiariDatabase(`test-${crypto.randomUUID()}`);
}

export function setup() {
  const database = newTestDb();
  const repos = createRepositories(database, { deviceId: newUuid(), actorId: null });
  return { database, repos };
}

export const apiaryInput = (over: Partial<EditableFields<Apiary>> = {}): EditableFields<Apiary> => ({
  name: 'Nord', latitude: null, longitude: null, manager: '', responsibleWorkerId: null, registeredOn: '2026-01-01', notes: '', ...over,
});

export const hiveInput = (over: Partial<EditableFields<Hive>> = {}): EditableFields<Hive> => ({
  code: 'R-1', apiaryId: null, kind: 'hive', strength: 'medium', status: 'active', origin: '',
  registeredOn: '2026-01-01', qrCode: null, notes: '', ...over,
});

export const queenInput = (over: Partial<EditableFields<Queen>> = {}): EditableFields<Queen> => ({
  hiveId: '', identifier: '', introducedOn: '2026-04-10', origin: 'Cria pròpia', geneticLine: 'Buckfast',
  layingQuality: 'good', status: 'active', notes: '', ...over, color: over.color ?? 'none',
});

export const treatmentInput = (over: Partial<EditableFields<Treatment>> = {}): EditableFields<Treatment> => ({
  hiveId: '', product: 'Àcid oxàlic', target: 'varroa', method: 'trickle', dose: '5 ml per colònia',
  appliedOn: '2026-11-20', completedOn: null, withdrawalDays: 0, notes: '', ...over,
});

export const feedingInput = (over: Partial<EditableFields<Feeding>> = {}): EditableFields<Feeding> => ({
  hiveId: '', kind: 'syrup', amount: 1.5, unit: 'l', fedOn: '2026-11-20', notes: '', ...over,
});

export const harvestInput = (over: Partial<EditableFields<Harvest>> = {}): EditableFields<Harvest> => ({
  apiaryId: '', product: 'honey', quantity: 25, unit: 'kg', harvestedOn: '2026-06-15', notes: '', ...over,
});

export const reproductionInput = (over: Partial<EditableFields<Reproduction>> = {}): EditableFields<Reproduction> => ({
  sourceHiveId: '', destinationHiveId: '', performedOn: '2026-04-15', broodFrames: 3,
  queenNote: 'Cel·la madura', notes: '', ...over,
});

export const workerInput = (over: Partial<EditableFields<Worker>> = {}): EditableFields<Worker> => ({
  name: 'Marc Puig', phone: '', role: 'owner', active: true, notes: '', ...over,
});

export const photoInput = (over: Partial<EditableFields<Photo>> = {}): EditableFields<Photo> => ({
  kind: 'hive', targetId: '', mimeType: 'image/jpeg', width: 640, height: 480, sizeBytes: 3,
  capturedOn: '2026-11-01', notes: '',
  blob: new Blob([new Uint8Array([1, 2, 3])], { type: 'image/jpeg' }), ...over,
});

/** Dades d'exemple creades pels repositoris (com ho farà l'aplicació). Només per a proves. */
export async function seed(repos: ReturnType<typeof createRepositories>) {
  const apiary = await repos.apiaries.create(apiaryInput({ name: 'Apiari Nord', latitude: 41.39, longitude: 2.17 }));
  const hive = await repos.hives.create(hiveInput({ apiaryId: apiary.id, strength: 'strong' }));
  await repos.hives.update(hive.id, { strength: 'weak' });
  return { apiary, hive };
}

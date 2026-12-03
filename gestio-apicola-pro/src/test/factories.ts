import type { Apiary, Feeding, Harvest, Hive, Photo, Queen, Reproduction, Treatment, Worker } from '../domain/types';
import { newUuid, nowIso } from '../domain/ids';

const base = () => ({
  id: newUuid(),
  createdAt: nowIso(),
  updatedAt: nowIso(),
  createdBy: null,
  updatedBy: null,
  originDeviceId: 'test-device',
  version: 1,
  deletedAt: null,
});

export const makeApiary = (over: Partial<Apiary> = {}): Apiary => ({
  ...base(), name: 'Apiari de prova', latitude: null, longitude: null, manager: '', responsibleWorkerId: null, registeredOn: '2026-01-01', notes: '', ...over,
});

export const makeHive = (over: Partial<Hive> = {}): Hive => ({
  ...base(), code: 'R-1', apiaryId: null, kind: 'hive', strength: 'medium', status: 'active', origin: '', registeredOn: '2026-01-01', qrCode: null, notes: '', ...over,
});

export const makeTreatment = (over: Partial<Treatment> = {}): Treatment => ({
  ...base(), hiveId: newUuid(), product: 'Àcid oxàlic', target: 'varroa', method: 'trickle', dose: '5 ml',
  appliedOn: '2026-11-20', completedOn: null, withdrawalDays: 0, notes: '', ...over,
});

export const makeFeeding = (over: Partial<Feeding> = {}): Feeding => ({
  ...base(), hiveId: newUuid(), kind: 'syrup', amount: 1.5, unit: 'l', fedOn: '2026-11-20', notes: '', ...over,
});

export const makeHarvest = (over: Partial<Harvest> = {}): Harvest => ({
  ...base(), apiaryId: newUuid(), product: 'honey', quantity: 25, unit: 'kg', harvestedOn: '2026-06-15', notes: '', ...over,
});

export const makeReproduction = (over: Partial<Reproduction> = {}): Reproduction => ({
  ...base(), sourceHiveId: newUuid(), destinationHiveId: newUuid(), performedOn: '2026-04-15',
  broodFrames: 3, queenNote: '', notes: '', ...over,
});

export const makeQueen = (over: Partial<Queen> = {}): Queen => ({
  ...base(), hiveId: newUuid(), identifier: '', introducedOn: '2026-04-10', origin: '', geneticLine: '',
  layingQuality: 'not_assessed', color: 'none', status: 'active', notes: '', ...over,
});

export const makeWorker = (over: Partial<Worker> = {}): Worker => ({
  ...base(), name: 'Marc Puig', phone: '', role: 'owner', active: true, notes: '', ...over,
});

export const makePhoto = (over: Partial<Photo> = {}): Photo => ({
  ...base(), kind: 'apiary', targetId: newUuid(), mimeType: 'image/jpeg', width: 1600, height: 1200,
  sizeBytes: 3, capturedOn: '2026-11-01', notes: '',
  blob: new Blob([new Uint8Array([1, 2, 3])], { type: 'image/jpeg' }), ...over,
});

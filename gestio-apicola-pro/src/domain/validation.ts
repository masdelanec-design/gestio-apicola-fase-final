import type { FieldError } from './errors';
import { hasValidPayload } from './photos';
import { WORKER_ROLES, type WorkerRole } from './permissions';
import { QUEEN_COLORS } from './types';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KINDS = ['hive', 'nucleus'];
const STRENGTHS = ['strong', 'medium', 'weak', 'under_review'];
const STATUSES = ['active', 'dead', 'sold'];

type Rec = Record<string, unknown>;
const isRecord = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v);
const isIso = (v: unknown): boolean => typeof v === 'string' && !Number.isNaN(Date.parse(v));
const isDay = (v: unknown): boolean =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v;
const isInRange = (v: unknown, min: number, max: number): boolean =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;

function validateBase(r: Rec): FieldError[] {
  const errors: FieldError[] = [];
  if (typeof r.id !== 'string' || !UUID_RE.test(r.id)) errors.push({ field: 'id', message: 'Identificador no vàlid.' });
  if (!isIso(r.createdAt)) errors.push({ field: 'createdAt', message: 'Data de creació no vàlida.' });
  if (!isIso(r.updatedAt)) errors.push({ field: 'updatedAt', message: 'Data de modificació no vàlida.' });
  if (typeof r.originDeviceId !== 'string' || !r.originDeviceId) errors.push({ field: 'originDeviceId', message: 'Falta el dispositiu d\'origen.' });
  if (!Number.isInteger(r.version) || (r.version as number) < 1) errors.push({ field: 'version', message: 'Versió del registre no vàlida.' });
  if (r.deletedAt !== null && !isIso(r.deletedAt)) errors.push({ field: 'deletedAt', message: 'Data d\'eliminació no vàlida.' });
  return errors;
}

export function validateApiary(value: unknown): FieldError[] {
  if (!isRecord(value)) return [{ field: '', message: 'El registre no és un objecte.' }];
  const errors = validateBase(value);
  const name = typeof value.name === 'string' ? value.name.trim() : '';
  if (!name) errors.push({ field: 'name', message: 'El nom de l\'apiari és obligatori.' });
  else if (name.length > 120) errors.push({ field: 'name', message: 'El nom de l\'apiari és massa llarg (màxim 120 caràcters).' });
  const { latitude, longitude } = value;
  if ((latitude === null) !== (longitude === null)) {
    errors.push({ field: 'latitude', message: 'Cal indicar latitud i longitud, o cap de les dues.' });
  } else if (latitude !== null) {
    if (!isInRange(latitude, -90, 90)) errors.push({ field: 'latitude', message: 'La latitud ha d\'estar entre -90 i 90.' });
    if (!isInRange(longitude, -180, 180)) errors.push({ field: 'longitude', message: 'La longitud ha d\'estar entre -180 i 180.' });
  }
  if (typeof value.notes !== 'string' || value.notes.length > 5000) errors.push({ field: 'notes', message: 'Les observacions no són vàlides (màxim 5.000 caràcters).' });
  if (typeof value.manager !== 'string' || value.manager.length > 120) errors.push({ field: 'manager', message: 'El responsable no és vàlid (màxim 120 caràcters).' });
  if (value.responsibleWorkerId !== null && (typeof value.responsibleWorkerId !== 'string' || !UUID_RE.test(value.responsibleWorkerId))) {
    errors.push({ field: 'responsibleWorkerId', message: 'El treballador responsable no és vàlid.' });
  }
  if (!isDay(value.registeredOn)) errors.push({ field: 'registeredOn', message: 'La data d\'alta no és vàlida.' });
  return errors;
}

export function validateHive(value: unknown): FieldError[] {
  if (!isRecord(value)) return [{ field: '', message: 'El registre no és un objecte.' }];
  const errors = validateBase(value);
  const code = typeof value.code === 'string' ? value.code.trim() : '';
  if (!code) errors.push({ field: 'code', message: 'El codi del rusc és obligatori.' });
  else if (code.length > 40) errors.push({ field: 'code', message: 'El codi del rusc és massa llarg (màxim 40 caràcters).' });
  if (value.apiaryId !== null && (typeof value.apiaryId !== 'string' || !UUID_RE.test(value.apiaryId))) errors.push({ field: 'apiaryId', message: 'L\'apiari no és vàlid.' });
  if (!KINDS.includes(value.kind as string)) errors.push({ field: 'kind', message: 'El tipus ha de ser rusc o nucli.' });
  if (!STRENGTHS.includes(value.strength as string)) errors.push({ field: 'strength', message: 'La força de la colònia no és vàlida.' });
  if (typeof value.notes !== 'string' || value.notes.length > 5000) errors.push({ field: 'notes', message: 'Les observacions no són vàlides (màxim 5.000 caràcters).' });
  if (!STATUSES.includes(value.status as string)) errors.push({ field: 'status', message: 'L\'estat de la colònia no és vàlid.' });
  if (typeof value.origin !== 'string' || value.origin.length > 200) errors.push({ field: 'origin', message: 'L\'origen no és vàlid (màxim 200 caràcters).' });
  if (value.qrCode !== null && (typeof value.qrCode !== 'string' || !value.qrCode.trim() || value.qrCode.length > 200)) errors.push({ field: 'qrCode', message: 'El codi QR no és vàlid.' });
  if (!isDay(value.registeredOn)) errors.push({ field: 'registeredOn', message: 'La data d\'alta no és vàlida.' });
  return errors;
}


const QUEEN_STATUSES = ['active', 'superseded', 'lost', 'dead'];
const QUEEN_QUALITY = ['not_assessed', 'excellent', 'good', 'poor'];

export function validateQueen(value: unknown): FieldError[] {
  if (!isRecord(value)) return [{ field: '', message: 'El registre de reina no és un objecte.' }];
  const errors = validateBase(value);
  if (typeof value.hiveId !== 'string' || !UUID_RE.test(value.hiveId)) errors.push({ field: 'hiveId', message: 'Cal seleccionar un rusc vàlid.' });
  if (typeof value.identifier !== 'string' || value.identifier.trim().length > 80) errors.push({ field: 'identifier', message: 'La identificació no és vàlida (màxim 80 caràcters).' });
  if (!isDay(value.introducedOn)) errors.push({ field: 'introducedOn', message: 'La data d’introducció no és vàlida.' });
  if (typeof value.origin !== 'string' || value.origin.length > 200) errors.push({ field: 'origin', message: 'L’origen no és vàlid (màxim 200 caràcters).' });
  if (typeof value.geneticLine !== 'string' || value.geneticLine.length > 120) errors.push({ field: 'geneticLine', message: 'La línia genètica no és vàlida (màxim 120 caràcters).' });
  if (!QUEEN_QUALITY.includes(value.layingQuality as string)) errors.push({ field: 'layingQuality', message: 'La qualitat de posta no és vàlida.' });
  if (!QUEEN_STATUSES.includes(value.status as string)) errors.push({ field: 'status', message: 'L’estat de la reina no és vàlid.' });
  // El color és opcional en dades antigues (es tracten com a `none`); si hi és, ha de ser un valor conegut.
  if (value.color !== undefined && value.color !== null && value.color !== '' && !(QUEEN_COLORS as readonly string[]).includes(value.color as string)) {
    errors.push({ field: 'color', message: 'El color de la reina no és vàlid.' });
  }
  if (typeof value.notes !== 'string' || value.notes.length > 5000) errors.push({ field: 'notes', message: 'Les observacions no són vàlides (màxim 5.000 caràcters).' });
  return errors;
}


const TREATMENT_TARGETS = ['varroa', 'nosema', 'foulbrood', 'other'];
const TREATMENT_METHODS = ['vapor', 'trickle', 'strip', 'spray', 'other'];
const FEEDING_KINDS = ['syrup', 'fondant', 'pollen_patty', 'other'];
const HARVEST_PRODUCTS = ['honey', 'wax', 'pollen', 'propolis', 'royal_jelly'];
const QUANTITY_UNITS = ['kg', 'l'];

export function validateTreatment(value: unknown): FieldError[] {
  if (!isRecord(value)) return [{ field: '', message: 'El registre de tractament no és un objecte.' }];
  const errors = validateBase(value);
  const product = typeof value.product === 'string' ? value.product.trim() : '';
  if (!product) errors.push({ field: 'product', message: 'Cal indicar el producte aplicat (p. ex. àcid oxàlic).' });
  else if (product.length > 120) errors.push({ field: 'product', message: 'El nom del producte és massa llarg (màxim 120 caràcters).' });
  if (typeof value.hiveId !== 'string' || !UUID_RE.test(value.hiveId)) errors.push({ field: 'hiveId', message: 'Cal seleccionar un rusc vàlid.' });
  if (!TREATMENT_TARGETS.includes(value.target as string)) errors.push({ field: 'target', message: 'Cal indicar contra què s\'aplica el tractament.' });
  if (!TREATMENT_METHODS.includes(value.method as string)) errors.push({ field: 'method', message: 'La via d\'aplicació no és vàlida.' });
  if (typeof value.dose !== 'string' || value.dose.length > 80) errors.push({ field: 'dose', message: 'La dosi no és vàlida (màxim 80 caràcters).' });
  if (!isDay(value.appliedOn)) errors.push({ field: 'appliedOn', message: 'La data d\'aplicació no és vàlida.' });
  if (value.completedOn !== null && !isDay(value.completedOn)) errors.push({ field: 'completedOn', message: 'La data de finalització no és vàlida.' });
  if (isDay(value.appliedOn) && isDay(value.completedOn) && String(value.completedOn) < String(value.appliedOn)) {
    errors.push({ field: 'completedOn', message: 'La data de finalització no pot ser anterior a la d\'aplicació.' });
  }
  if (value.withdrawalDays !== null && !isInRange(value.withdrawalDays, 0, 365)) errors.push({ field: 'withdrawalDays', message: 'Els dies de retirada han d\'estar entre 0 i 365.' });
  if (typeof value.notes !== 'string' || value.notes.length > 5000) errors.push({ field: 'notes', message: 'Les observacions no són vàlides (màxim 5.000 caràcters).' });
  return errors;
}

export function validateFeeding(value: unknown): FieldError[] {
  if (!isRecord(value)) return [{ field: '', message: 'El registre d\'alimentació no és un objecte.' }];
  const errors = validateBase(value);
  if (typeof value.hiveId !== 'string' || !UUID_RE.test(value.hiveId)) errors.push({ field: 'hiveId', message: 'Cal seleccionar un rusc vàlid.' });
  if (!FEEDING_KINDS.includes(value.kind as string)) errors.push({ field: 'kind', message: 'El tipus d\'alimentació no és vàlida.' });
  if (!isInRange(value.amount, 0.01, 100000)) errors.push({ field: 'amount', message: 'La quantitat ha de ser un número major que zero.' });
  if (!QUANTITY_UNITS.includes(value.unit as string)) errors.push({ field: 'unit', message: 'La unitat no és vàlida (kg o l).' });
  if (!isDay(value.fedOn)) errors.push({ field: 'fedOn', message: 'La data de l\'alimentació no és vàlida.' });
  if (typeof value.notes !== 'string' || value.notes.length > 5000) errors.push({ field: 'notes', message: 'Les observacions no són vàlides (màxim 5.000 caràcters).' });
  return errors;
}

export function validateHarvest(value: unknown): FieldError[] {
  if (!isRecord(value)) return [{ field: '', message: 'El registre de collita no és un objecte.' }];
  const errors = validateBase(value);
  if (typeof value.apiaryId !== 'string' || !UUID_RE.test(value.apiaryId)) errors.push({ field: 'apiaryId', message: 'Cal seleccionar un apiari vàlid.' });
  if (!HARVEST_PRODUCTS.includes(value.product as string)) errors.push({ field: 'product', message: 'El producte collit no és vàlid.' });
  if (!isInRange(value.quantity, 0.01, 1000000)) errors.push({ field: 'quantity', message: 'La quantitat ha de ser un número major que zero.' });
  if (!QUANTITY_UNITS.includes(value.unit as string)) errors.push({ field: 'unit', message: 'La unitat no és vàlida (kg o l).' });
  if (!isDay(value.harvestedOn)) errors.push({ field: 'harvestedOn', message: 'La data de collita no és vàlida.' });
  if (typeof value.notes !== 'string' || value.notes.length > 5000) errors.push({ field: 'notes', message: 'Les observacions no són vàlides (màxim 5.000 caràcters).' });
  return errors;
}

export function validateWorker(value: unknown): FieldError[] {
  if (!isRecord(value)) return [{ field: '', message: 'El registre de treballador no és un objecte.' }];
  const errors = validateBase(value);
  const name = typeof value.name === 'string' ? value.name.trim() : '';
  if (!name) errors.push({ field: 'name', message: 'El nom del treballador és obligatori.' });
  else if (name.length > 120) errors.push({ field: 'name', message: 'El nom és massa llarg (màxim 120 caràcters).' });
  if (typeof value.phone !== 'string' || value.phone.length > 40) errors.push({ field: 'phone', message: 'El telèfon no és vàlid (màxim 40 caràcters).' });
  if (!WORKER_ROLES.includes(value.role as WorkerRole)) errors.push({ field: 'role', message: 'El rol no és vàlid.' });
  if (typeof value.active !== 'boolean') errors.push({ field: 'active', message: 'L\'estat (actiu o de baixa) no és vàlid.' });
  if (typeof value.notes !== 'string' || value.notes.length > 5000) errors.push({ field: 'notes', message: 'Les observacions no són vàlides (màxim 5.000 caràcters).' });
  return errors;
}

export function validateReproduction(value: unknown): FieldError[] {
  if (!isRecord(value)) return [{ field: '', message: 'El registre de divisió no és un objecte.' }];
  const errors = validateBase(value);
  if (typeof value.sourceHiveId !== 'string' || !UUID_RE.test(value.sourceHiveId)) errors.push({ field: 'sourceHiveId', message: 'Cal seleccionar el rusc d\'origen.' });
  if (typeof value.destinationHiveId !== 'string' || !UUID_RE.test(value.destinationHiveId)) errors.push({ field: 'destinationHiveId', message: 'Cal indicar la destinació de la divisió.' });
  if (typeof value.sourceHiveId === 'string' && value.sourceHiveId === value.destinationHiveId) {
    errors.push({ field: 'destinationHiveId', message: 'La destinació no pot ser el mateix rusc d\'origen.' });
  }
  if (!isDay(value.performedOn)) errors.push({ field: 'performedOn', message: 'La data de la divisió no és vàlida.' });
  if (typeof value.broodFrames !== 'number' || !Number.isInteger(value.broodFrames) || value.broodFrames < 0 || value.broodFrames > 24) {
    errors.push({ field: 'broodFrames', message: 'Els quadres de cria han de ser un número enter entre 0 i 24.' });
  }
  if (typeof value.queenNote !== 'string' || value.queenNote.length > 200) errors.push({ field: 'queenNote', message: 'La nota de la reina no és vàlida (màxim 200 caràcters).' });
  if (typeof value.notes !== 'string' || value.notes.length > 5000) errors.push({ field: 'notes', message: 'Les observacions no són vàlides (màxim 5.000 caràcters).' });
  return errors;
}

const PHOTO_KIND_LIST = ['apiary', 'hive'];

/** La imatge pot anar com a Blob (base de dades) o com a base64 (còpies i intercanvis): totes dues formes s'accepten. */
export function validatePhoto(value: unknown): FieldError[] {
  if (!isRecord(value)) return [{ field: '', message: 'El registre de fotografia no és un objecte.' }];
  const errors = validateBase(value);
  if (!PHOTO_KIND_LIST.includes(value.kind as string)) errors.push({ field: 'kind', message: 'La fotografia s\'ha d\'enllaçar a un apiari o a un rusc.' });
  if (typeof value.targetId !== 'string' || !UUID_RE.test(value.targetId)) errors.push({ field: 'targetId', message: 'Cal indicar a quin apiari o rusc pertany la fotografia.' });
  if (typeof value.mimeType !== 'string' || !value.mimeType.startsWith('image/') || value.mimeType.length > 100) {
    errors.push({ field: 'mimeType', message: 'La fotografia ha de ser una imatge.' });
  }
  if (!isInRange(value.width, 1, 20000)) errors.push({ field: 'width', message: 'L\'amplada de la imatge no és vàlida.' });
  if (!isInRange(value.height, 1, 20000)) errors.push({ field: 'height', message: 'L\'alçada de la imatge no és vàlida.' });
  if (!isInRange(value.sizeBytes, 1, 20000000)) errors.push({ field: 'sizeBytes', message: 'La mida de la imatge no és vàlida (màxim 20 MB).' });
  if (!isDay(value.capturedOn)) errors.push({ field: 'capturedOn', message: 'La data de la fotografia no és vàlida.' });
  if (typeof value.notes !== 'string' || value.notes.length > 5000) errors.push({ field: 'notes', message: 'Les observacions no són vàlides (màxim 5.000 caràcters).' });
  if (!hasValidPayload(value)) errors.push({ field: 'blob', message: 'Manca la imatge de la fotografia.' });
  return errors;
}

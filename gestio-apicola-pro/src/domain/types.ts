/**
 * Model de domini compartit per tota l'aplicació.
 * - Totes les entitats tenen identificador UUID i dates ISO 8601 en UTC (ordenables i serialitzables a JSON).
 * - Cap entitat s'esborra físicament des de la interfície: s'usa `deletedAt` (protecció davant d'eliminacions accidentals).
 * - `version` s'incrementa a cada canvi. L'intercanvi incremental (Fase 7) detecta conflictes comparant versions,
 *   mai rellotges: els rellotges dels mòbils no són fiables.
 */
import type { WorkerRole } from './permissions';

export type UUID = string;
export type ISODateTime = string;

export interface BaseEntity {
  id: UUID;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
  createdBy: UUID | null;
  updatedBy: UUID | null;
  originDeviceId: UUID;
  version: number;
  deletedAt: ISODateTime | null;
}

export type ColonyKind = 'hive' | 'nucleus';
export type ColonyStrength = 'strong' | 'medium' | 'weak' | 'under_review';
/** Estat de la colònia: activa, morta (mortalitat) o venuda. Les que no són actives no compten al tauler. */
export type ColonyStatus = 'active' | 'dead' | 'sold';

export interface Apiary extends BaseEntity {
  name: string;
  latitude: number | null;
  longitude: number | null;
  /** Nom del responsable; amb perfils de treballador (Fase 6) s'omple amb el nom de l'enllaç i es conserva per compatibilitat. */
  manager: string;
  /** Treballador responsable de l'apiari (Fase 6); `null` si no n'hi ha o si és text lliure antic. */
  responsibleWorkerId: UUID | null;
  /** Data d'alta, en format AAAA-MM-DD. */
  registeredOn: string;
  notes: string;
}

/**
 * Un «rusc» pot ser una colònia completa o un nucli (`kind`).
 * El seguiment individual de cria, reserves i reina es desenvoluparà en mòduls específics; les fotografies, a la Fase 8.
 */
export interface Hive extends BaseEntity {
  code: string;
  apiaryId: UUID | null;
  kind: ColonyKind;
  strength: ColonyStrength;
  status: ColonyStatus;
  origin: string;
  registeredOn: string;
  /** Valor del codi QR assignat al rusc (la lectura amb càmera arriba a la Fase 8). */
  qrCode: string | null;
  notes: string;
}

export interface MetaRecord {
  key: string;
  value: unknown;
}

export type EntityName = 'apiary' | 'hive' | 'queen' | 'treatment' | 'feeding' | 'harvest' | 'reproduction' | 'worker' | 'photo';
export type ChangeOperation = 'create' | 'update' | 'delete' | 'restore';

/**
 * Registre de canvis: una entrada per cada escriptura, creada dins la mateixa transacció que el canvi.
 * `changes` només conté els camps modificats; `baseVersion` és la versió sobre la qual es va fer el canvi.
 * La Fase 7 l'exporta i l'importa per a l'intercanvi incremental.
 */
export interface ChangeLogEntry {
  id: UUID;
  entity: EntityName;
  entityId: UUID;
  operation: ChangeOperation;
  originDeviceId: UUID;
  authorId: UUID | null;
  at: ISODateTime;
  version: number;
  baseVersion: number | null;
  changes: Record<string, unknown>;
}

export type OperationType =
  | 'migration'
  | 'backup_created'
  | 'backup_restored'
  | 'backup_restore_failed'
  | 'integrity_check'
  | 'exchange_exported'
  | 'exchange_imported'
  | 'exchange_import_failed';

/** Registre d'operacions del dispositiu (còpies, restauracions, migracions, comprovacions). No s'intercanvia. */
export interface OperationLogEntry {
  id: UUID;
  at: ISODateTime;
  type: OperationType;
  summary: string;
  details: Record<string, unknown> | null;
}

/** Còpia automàtica de l'estat anterior, guardada abans de cada restauració. */
export interface Snapshot {
  id: UUID;
  createdAt: ISODateTime;
  reason: 'before_restore';
  counts: Record<string, number>;
  data: Record<string, unknown[]>;
}


/** Revisió general d'un apiari (no d'un rusc individual). */
export interface ApiaryInspection extends BaseEntity {
  apiaryId: UUID | null; // null només per a registres antics sense apiari assignat
  inspectedAt: ISODateTime;
  workPerformed: string;
  observations: string;
  nextVisitOn: string | null;
}

export type ApiaryIncidentType = 'weather' | 'fire' | 'flood' | 'theft' | 'vandalism' | 'damage' | 'access' | 'equipment' | 'pest' | 'sanitary' | 'other';
export type IncidentSeverity = 'low' | 'medium' | 'high' | 'critical';
export type IncidentStatus = 'open' | 'in_progress' | 'resolved';
export interface IncidentStatusEvent { status: IncidentStatus; at: ISODateTime }
/** Incidència general de l'apiari, no vinculada a un rusc concret. */
export interface ApiaryIncident extends BaseEntity {
  apiaryId: UUID | null; // null només per a registres antics sense apiari assignat
  occurredAt: ISODateTime;
  type: ApiaryIncidentType;
  severity: IncidentSeverity;
  status: IncidentStatus;
  statusHistory: IncidentStatusEvent[];
  title: string;
  description: string;
  actionTaken: string;
  resolvedAt: ISODateTime | null;
}


export type QueenStatus = 'active' | 'superseded' | 'lost' | 'dead';
export type QueenLayingQuality = 'not_assessed' | 'excellent' | 'good' | 'poor';

/**
 * Color de marcatge de la reina segons l'any apícola (blanc, groc, vermell, verd, blau, cicle de 5 anys).
 * `none` significa que la reina no té un color assignat: en aquest cas no es mostra cap indicador.
 * És un camp additiu i no indexat: les reines antigues sense color es tracten com a `none`.
 */
export type QueenColor = 'white' | 'yellow' | 'red' | 'green' | 'blue' | 'none';
export const QUEEN_COLORS: readonly QueenColor[] = ['white', 'yellow', 'red', 'green', 'blue', 'none'];
export const QUEEN_COLOR_LABELS: Record<QueenColor, string> = {
  white: 'Blanc',
  yellow: 'Groc',
  red: 'Roig',
  green: 'Verd',
  blue: 'Blau',
  none: 'Sense color',
};

/**
 * Color vàlid d'una reina: els registres guardats abans de la v0.12.0 (o restaurats de còpies antigues)
 * no tenen el camp `color`; es llegeixen com a `none` (sense color) sense modificar-los.
 */
export function normalizeQueenColor(color: unknown): QueenColor {
  return typeof color === 'string' && (QUEEN_COLORS as readonly string[]).includes(color) ? color as QueenColor : 'none';
}

/** La reina amb el color normalitzat (vegeu `normalizeQueenColor`). */
export function withQueenColor<T extends { color?: unknown }>(queen: T): T & { color: QueenColor } {
  return { ...queen, color: normalizeQueenColor(queen.color) };
}


/** Historial d'una reina associada a un rusc. Només pot haver-hi una reina activa per rusc. */
export interface Queen extends BaseEntity {
  hiveId: UUID;
  identifier: string;
  introducedOn: string;
  origin: string;
  geneticLine: string;
  layingQuality: QueenLayingQuality;
  /** Color de marcatge de la reina (vegeu `QueenColor`). */
  color: QueenColor;
  status: QueenStatus;
  notes: string;
}


// ---- Fase 5.2: cures de les colònies i collites ----

/** Contra què s'aplica el tractament. */
export type TreatmentTarget = 'varroa' | 'nosema' | 'foulbrood' | 'other';
/** Via d'aplicació del tractament. */
export type TreatmentMethod = 'vapor' | 'trickle' | 'strip' | 'spray' | 'other';
/** Tipus d'alimentació. */
export type FeedingKind = 'syrup' | 'fondant' | 'pollen_patty' | 'other';
/** Producte collit. */
export type HarvestProduct = 'honey' | 'wax' | 'pollen' | 'propolis' | 'royal_jelly';
/** Unitat de quantitat (alimentació i collita). */
export type QuantityUnit = 'kg' | 'l';

/** Tractament sanitari aplicat a un rusc (Fase 5.2). El registre queda a l'historial del rusc. */
export interface Treatment extends BaseEntity {
  hiveId: UUID;
  /** Nom comercial o substància (àcid oxàlic, VarroMed, Apivar…). */
  product: string;
  target: TreatmentTarget;
  method: TreatmentMethod;
  /** Dosi aplicada, en text lliure (p. ex. «2 g per colònia»). */
  dose: string;
  /** Data d'inici de l'aplicació, en format AAAA-MM-DD. */
  appliedOn: string;
  /** Data de finalització (tractaments prolongats, com les tires); null si és puntual. */
  completedOn: string | null;
  /** Dies de retirada del producte (temps de carència); null si no aplica. */
  withdrawalDays: number | null;
  notes: string;
}

/** Alimentació subministrada a un rusc (Fase 5.2). */
export interface Feeding extends BaseEntity {
  hiveId: UUID;
  kind: FeedingKind;
  /** Quantitat subministrada (amb la seva unitat). */
  amount: number;
  unit: QuantityUnit;
  /** Data de l'alimentació, en format AAAA-MM-DD. */
  fedOn: string;
  notes: string;
}

/** Collita d'un apiari (Fase 5.2): mel, cera, pol·len, pròpolis o gelea reial. */
export interface Harvest extends BaseEntity {
  apiaryId: UUID;
  product: HarvestProduct;
  quantity: number;
  unit: QuantityUnit;
  /** Data de la collita, en format AAAA-MM-DD. */
  harvestedOn: string;
  notes: string;
}

/** Reproducció: divisió d'un rusc cap a un altre rusc o nucli (Fase 5.2). */
export interface Reproduction extends BaseEntity {
  /** Rusc del qual surten els quadres de cria. */
  sourceHiveId: UUID;
  /** Rusc o nucli que rep la divisió (pot ser creat al moment). */
  destinationHiveId: UUID;
  /** Data de la divisió, en format AAAA-MM-DD. */
  performedOn: string;
  /** Quadres de cria traslladats. */
  broodFrames: number;
  /** Origen de la reina de la destinació (cel·la madura, reina verge, sense reina…), en text lliure. */
  queenNote: string;
  notes: string;
}

// ---- Fase 6: treballadors i permisos ----

/** Persona de l'explotació: firma les escriptures (`createdBy`/`updatedBy`) i té un rol amb permisos. */
export interface Worker extends BaseEntity {
  name: string;
  /** Telèfon de contacte, en text lliure. */
  phone: string;
  role: WorkerRole;
  /** Un treballador de baixa conserva el seu historial però no es pot triar com a usuari actiu. */
  active: boolean;
  notes: string;
}

// ---- Fase 8: fotografies, GPS i mapa ----

/** A què està enllaçada una fotografia. */
export type PhotoKind = 'apiary' | 'hive';

/**
 * Fotografia guardada com a Blob comprimit (JPEG reduït), en una taula pròpia (Fase 8).
 * La imatge no es pot canviar un cop creada: només la data i les observacions s'editen.
 */
export interface Photo extends BaseEntity {
  kind: PhotoKind;
  /** Apiari o rusc al qual pertany la fotografia. */
  targetId: UUID;
  /** Tipus MIME de la imatge desada (image/jpeg després de comprimir). */
  mimeType: string;
  /** Mides de la imatge desada, en píxels. */
  width: number;
  height: number;
  /** Mida del Blob desat, en bytes. */
  sizeBytes: number;
  /** Data de la fotografia, en format AAAA-MM-DD. */
  capturedOn: string;
  notes: string;
  /** La imatge mateixa, comprimida. */
  blob: Blob;
}

/** Fotografia serialitzada per a còpies i fitxers d'intercanvi: la imatge com a base64. */
export type PhotoDto = Omit<Photo, 'blob'> & { data: string };

export interface FieldError {
  field: string;
  message: string;
}

export class ValidationError extends Error {
  readonly errors: FieldError[];
  constructor(errors: FieldError[]) {
    super(errors.map((e) => e.message).join(' '));
    this.name = 'ValidationError';
    this.errors = errors;
  }
}

export class NotFoundError extends Error {
  constructor(entity: string, id: string) {
    super(`No s'ha trobat el registre (${entity} ${id}).`);
    // No es diu 'NotFoundError': Dexie tradueix els errors amb aquest nom a un error propi.
    this.name = 'RecordNotFoundError';
  }
}

/** El registre ha canviat des que es va carregar: cal tornar-lo a llegir abans de desar (control de concurrència). */
export class ConflictError extends Error {
  readonly entityId: string;
  readonly expectedVersion: number;
  readonly currentVersion: number;
  constructor(entityId: string, expectedVersion: number, currentVersion: number) {
    super('Aquest registre ha canviat des que el vas obrir (altre usuari, pestanya o dispositiu). Torna\'l a carregar abans de desar.');
    this.name = 'ConflictError';
    this.entityId = entityId;
    this.expectedVersion = expectedVersion;
    this.currentVersion = currentVersion;
  }
}

/** L'operació es bloqueja per protegir les dades (p. ex. eliminar un apiari amb ruscos actius). */
export class BlockedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BlockedError';
  }
}

export class BackupError extends Error {
  readonly details: string[];
  constructor(message: string, details: string[] = []) {
    super(message);
    this.name = 'BackupError';
    this.details = details;
  }
}

/** Missatge comprensible per a l'usuari a partir de qualsevol error. */
export function describeError(error: unknown): string {
  if (error instanceof Error) return error.message;
  return 'S\'ha produït un error inesperat.';
}

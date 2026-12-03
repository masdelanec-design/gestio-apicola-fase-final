import type { EntityTable, Table } from 'dexie';
import { BlockedError, ConflictError, NotFoundError, ValidationError, type FieldError } from '../domain/errors';
import { newUuid, nowIso } from '../domain/ids';
import type { BaseEntity, ChangeLogEntry, ChangeOperation, EntityName, UUID } from '../domain/types';
import type { ApiariDatabase } from './db';

/** Qui i des d'on escriu. `actorId` serà el treballador actiu quan existeixin els perfils (Fase 6). */
export interface WriteContext {
  deviceId: UUID;
  actorId: UUID | null;
}

export type EditableFields<T extends BaseEntity> = Omit<T, keyof BaseEntity>;

export interface WriteOptions {
  /** Si s'indica i el registre ja té una altra versió, l'escriptura es rebutja amb `ConflictError`. */
  expectedVersion?: number;
}

export interface RepositoryConfig<T extends BaseEntity> {
  entity: EntityName;
  table: EntityTable<T, 'id'>;
  validate: (value: unknown) => FieldError[];
  /** Camps de text als quals se'ls treuen els espais sobrers abans de validar i desar. */
  trimKeys?: readonly string[];
  /** Taules addicionals que les comprovacions necessiten llegir dins la mateixa transacció. */
  extraTables?: Table[];
  /** Regles que depenen d'altres registres (creació, edició i restauració). `batch` és l'alta múltiple en curs. */
  checkWrite?: (value: T, batch?: readonly T[]) => Promise<FieldError[]>;
  /** Llança `BlockedError` per impedir eliminar un registre. */
  checkDelete?: (value: T) => Promise<void>;
}

const BASE_KEYS: ReadonlySet<string> = new Set([
  'id', 'createdAt', 'updatedAt', 'createdBy', 'updatedBy', 'originDeviceId', 'version', 'deletedAt',
]);

/**
 * Únic camí d'escriptura per a una entitat. Cada operació s'executa en UNA transacció que:
 * valida, escriu el registre i afegeix l'entrada al registre de canvis. O es guarda tot, o no es guarda res.
 */
export class Repository<T extends BaseEntity> {
  constructor(
    private readonly db: ApiariDatabase,
    private readonly cfg: RepositoryConfig<T>,
    private readonly ctx: WriteContext,
  ) {}

  /** Taula amb la clau tipada com a UUID (els genèrics de `EntityTable` no ho resolen amb un `T` genèric). */
  private get table(): Table<T, UUID> {
    return this.cfg.table as unknown as Table<T, UUID>;
  }

  get(id: UUID): Promise<T | undefined> {
    return this.table.get(id);
  }

  list(options: { includeDeleted?: boolean } = {}): Promise<T[]> {
    return options.includeDeleted
      ? this.table.toArray()
      : this.table.filter((item) => !item.deletedAt).toArray();
  }

  create(input: EditableFields<T>): Promise<T> {
    return this.createMany([input]).then(([entity]) => entity);
  }

  /** Alta múltiple en una sola transacció: si un sol registre és invàlid, no se'n crea cap. */
  async createMany(inputs: readonly EditableFields<T>[]): Promise<T[]> {
    if (inputs.length === 0) return [];
    const now = nowIso();
    const cleaned = inputs.map((input) => this.clean(input));
    const entities = cleaned.map((input) => ({
      ...input,
      id: newUuid(),
      createdAt: now,
      updatedAt: now,
      createdBy: this.ctx.actorId,
      updatedBy: this.ctx.actorId,
      originDeviceId: this.ctx.deviceId,
      version: 1,
      deletedAt: null,
    }) as unknown as T);
    return this.run(async () => {
      for (const entity of entities) await this.assertValid(entity, entities);
      await this.table.bulkAdd(entities);
      await this.db.changeLog.bulkAdd(entities.map((entity, i) => this.entry('create', entity, null, { ...cleaned[i] })));
      return entities;
    });
  }

  update(id: UUID, patch: Partial<EditableFields<T>>, options: WriteOptions = {}): Promise<T> {
    const forbidden = Object.keys(patch).filter((key) => BASE_KEYS.has(key));
    if (forbidden.length) {
      return Promise.reject(new ValidationError(forbidden.map((field) => ({ field, message: 'Aquest camp no es pot editar directament.' }))));
    }
    const cleanPatch = this.clean(patch);
    return this.run(async () => {
      const current = await this.getOrThrow(id);
      if (current.deletedAt) throw new BlockedError('El registre és a la paperera. Restaura\'l abans d\'editar-lo.');
      this.checkVersion(current, options);
      const changes = changedFields(current, cleanPatch as Record<string, unknown>);
      if (Object.keys(changes).length === 0) return current;
      const next = this.bump(current, changes);
      await this.assertValid(next);
      await this.table.put(next);
      await this.db.changeLog.add(this.entry('update', next, current.version, changes));
      return next;
    });
  }

  /** Eliminació lògica: el registre passa a la paperera i es pot restaurar. */
  remove(id: UUID, options: WriteOptions = {}): Promise<T> {
    return this.run(async () => {
      const current = await this.getOrThrow(id);
      if (current.deletedAt) return current;
      this.checkVersion(current, options);
      await this.cfg.checkDelete?.(current);
      const deletedAt = nowIso();
      const next = this.bump(current, { deletedAt });
      await this.table.put(next);
      await this.db.changeLog.add(this.entry('delete', next, current.version, { deletedAt }));
      return next;
    });
  }

  restore(id: UUID, options: WriteOptions = {}): Promise<T> {
    return this.run(async () => {
      const current = await this.getOrThrow(id);
      if (!current.deletedAt) return current;
      this.checkVersion(current, options);
      const next = this.bump(current, { deletedAt: null });
      await this.assertValid(next);
      await this.table.put(next);
      await this.db.changeLog.add(this.entry('restore', next, current.version, { deletedAt: null }));
      return next;
    });
  }

  private run<R>(fn: () => Promise<R>): Promise<R> {
    const tables: Table[] = [this.table, this.db.changeLog, ...(this.cfg.extraTables ?? [])];
    return this.db.transaction('rw', tables, fn);
  }

  private clean<I extends object>(input: I): I {
    const out = { ...input } as Record<string, unknown>;
    for (const key of this.cfg.trimKeys ?? []) {
      if (typeof out[key] === 'string') out[key] = (out[key] as string).trim();
    }
    return out as I;
  }

  private async getOrThrow(id: UUID): Promise<T> {
    const current = await this.table.get(id);
    if (!current) throw new NotFoundError(this.cfg.entity, id);
    return current;
  }

  private checkVersion(current: T, options: WriteOptions): void {
    if (options.expectedVersion !== undefined && options.expectedVersion !== current.version) {
      throw new ConflictError(current.id, options.expectedVersion, current.version);
    }
  }

  private bump(current: T, changes: Record<string, unknown>): T {
    return {
      ...current,
      ...changes,
      updatedAt: nowIso(),
      updatedBy: this.ctx.actorId,
      version: current.version + 1,
    };
  }

  private async assertValid(value: T, batch?: readonly T[]): Promise<void> {
    const errors = this.cfg.validate(value);
    if (errors.length === 0 && this.cfg.checkWrite) errors.push(...(await this.cfg.checkWrite(value, batch)));
    if (errors.length > 0) throw new ValidationError(errors);
  }

  private entry(operation: ChangeOperation, entity: T, baseVersion: number | null, changes: Record<string, unknown>): ChangeLogEntry {
    return {
      id: newUuid(),
      entity: this.cfg.entity,
      entityId: entity.id,
      operation,
      originDeviceId: this.ctx.deviceId,
      authorId: this.ctx.actorId,
      at: entity.updatedAt,
      version: entity.version,
      baseVersion,
      changes,
    };
  }
}

function changedFields(current: object, patch: Record<string, unknown>): Record<string, unknown> {
  const before = current as Record<string, unknown>;
  const changes: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(patch)) {
    if (value !== undefined && JSON.stringify(before[key]) !== JSON.stringify(value)) changes[key] = value;
  }
  return changes;
}

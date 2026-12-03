/**
 * Rols i permisos dels treballadors (Fase 6).
 *
 * Aquests rols serveixen per a la traçabilitat (qui firma cada canvi) i per a l'ordre de treball
 * (què pot fer cada persona des de la interfície). NO són seguretat real: qui tingui accés al
 * dispositiu pot llegir i modificar les dades locals; per protegir-les caldria xifrar les còpies (Fase 7).
 */

export type WorkerRole = 'owner' | 'manager' | 'field';

export const WORKER_ROLES: readonly WorkerRole[] = ['owner', 'manager', 'field'];

export const WORKER_ROLE_LABELS: Record<WorkerRole, string> = {
  owner: 'Propietari',
  manager: 'Encarregat',
  field: 'Treballador de camp',
};

export const WORKER_ROLE_DESCRIPTIONS: Record<WorkerRole, string> = {
  owner: 'Accés complet: treballadors, apiaris, ruscos, registres de camp i còpies de seguretat.',
  manager: 'Gestiona apiaris, ruscos, registres de camp i còpies; no pot gestionar els treballadors.',
  field: 'Registra revisions, incidències, tractaments i altres cures; no gestiona apiaris ni ruscos.',
};

/** Accions que la interfície deixa fer segons el rol de l'usuari actiu. */
export type Permission = 'manage_workers' | 'manage_inventory' | 'field_write' | 'data_safety';

export const PERMISSION_LABELS: Record<Permission, string> = {
  manage_workers: 'Gestionar treballadors',
  manage_inventory: 'Gestionar apiaris i ruscos',
  field_write: 'Registrar treball de camp i cures',
  data_safety: 'Còpies de seguretat i integritat',
};

const ROLE_PERMISSIONS: Record<WorkerRole, readonly Permission[]> = {
  owner: ['manage_workers', 'manage_inventory', 'field_write', 'data_safety'],
  manager: ['manage_inventory', 'field_write', 'data_safety'],
  field: ['field_write'],
};

export function roleCan(role: WorkerRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

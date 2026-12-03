import { useCallback } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../data/db';
import { roleCan, type Permission, type WorkerRole } from '../domain/permissions';
import { ACTIVE_WORKER_KEY } from '../services/workersService';
import type { UUID, Worker } from '../domain/types';

export interface Session {
  /** Treballador actiu d'aquest dispositiu; `null` si no se n'ha triat cap o el perfil ha desaparegut. */
  worker: Worker | null;
  role: WorkerRole | null;
}

/**
 * Sessió de treball (Fase 6): qui fa servir el dispositiu i firma les escriptures.
 * Es refresca sola en canviar l'usuari actiu o el seu perfil.
 */
export function useSession(): Session {
  const workerId = useLiveQuery(async () => {
    const record = await db.meta.get(ACTIVE_WORKER_KEY);
    const value = record?.value;
    return typeof value === 'string' ? value : null;
  }, []);
  const worker = useLiveQuery(async () => {
    if (!workerId) return undefined;
    return db.workers.get(workerId);
  }, [workerId]);
  const resolved = worker && !worker.deletedAt ? worker : null;
  return { worker: resolved, role: resolved ? resolved.role : null };
}

/** L'identificador que firma les escriptures (l'`actorId` dels serveis i repositoris). */
export function useActorId(): UUID | null {
  return useSession().worker?.id ?? null;
}

/**
 * Permisos de l'usuari actiu. Sense usuari actiu tot és permès: l'app funciona com abans
 * de la Fase 6 (escriptures sense autoria).
 */
export function useCan(): (permission: Permission) => boolean {
  const { role } = useSession();
  return useCallback((permission: Permission) => role === null || roleCan(role, permission), [role]);
}

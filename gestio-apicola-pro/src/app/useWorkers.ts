import { useMemo } from 'react';
import { db } from '../data/db';
import { createWorkersService, type WorkersService } from '../services/workersService';
import { useActorId } from './useSession';
import { useDevice } from './DeviceContext';

/** Servei de treballadors lligat a aquest dispositiu i a l'usuari actiu (qui firma). */
export function useWorkers(): WorkersService {
  const { deviceId } = useDevice();
  const actorId = useActorId();
  return useMemo(() => createWorkersService(db, { deviceId, actorId }), [deviceId, actorId]);
}

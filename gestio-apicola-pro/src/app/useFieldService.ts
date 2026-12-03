import { useMemo } from 'react';
import { db } from '../data/db';
import { createFieldService } from '../services/fieldService';
import { useDevice } from './DeviceContext';
import { useActorId } from './useSession';

/** Servei de revisions i incidències lligat a aquest dispositiu; firma l'usuari actiu (Fase 6). */
export function useFieldService() {
  const { deviceId } = useDevice();
  const actorId = useActorId();
  return useMemo(() => createFieldService(db, { deviceId, actorId }), [deviceId, actorId]);
}

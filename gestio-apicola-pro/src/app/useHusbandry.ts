import { useMemo } from 'react';
import { db } from '../data/db';
import { createHusbandryService, type HusbandryService } from '../services/husbandryService';
import { useDevice } from './DeviceContext';
import { useActorId } from './useSession';

/** Servei de tractaments, alimentació, reproducció i collites lligat a aquest dispositiu; firma l'usuari actiu. */
export function useHusbandry(): HusbandryService {
  const { deviceId } = useDevice();
  const actorId = useActorId();
  return useMemo(() => createHusbandryService(db, { deviceId, actorId }), [deviceId, actorId]);
}

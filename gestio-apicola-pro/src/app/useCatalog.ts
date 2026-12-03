import { useMemo } from 'react';
import { db } from '../data/db';
import { createCatalogService, type CatalogService } from '../services/catalogService';
import { useDevice } from './DeviceContext';
import { useActorId } from './useSession';

/** Servei d'apiaris i ruscos lligat a aquest dispositiu; les escriptures les firma l'usuari actiu (Fase 6). */
export function useCatalog(): CatalogService {
  const { deviceId } = useDevice();
  const actorId = useActorId();
  return useMemo(() => createCatalogService(db, { deviceId, actorId }), [deviceId, actorId]);
}

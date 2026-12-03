import { useMemo } from 'react';
import { db } from '../data/db';
import { createPhotoService, type PhotoService } from '../services/photoService';
import { useDevice } from './DeviceContext';
import { useActorId } from './useSession';

/** Servei de fotografies lligat a aquest dispositiu; les escriptures les firma l'usuari actiu. */
export function usePhotos(): PhotoService {
  const { deviceId } = useDevice();
  const actorId = useActorId();
  return useMemo(() => createPhotoService(db, { deviceId, actorId }), [deviceId, actorId]);
}

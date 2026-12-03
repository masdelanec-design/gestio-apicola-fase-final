import type { ISODateTime, UUID } from '../domain/types';
import { newUuid, nowIso } from '../domain/ids';
import { db, type ApiariDatabase } from './db';

export interface DeviceIdentity {
  deviceId: UUID;
  installedAt: ISODateTime;
}

/**
 * Identitat estable d'aquest dispositiu. Es crea a la primera execució i es conserva per sempre:
 * s'usarà per marcar l'origen de cada canvi a l'intercanvi incremental.
 * La transacció garanteix un únic identificador encara que s'invoqui diverses vegades alhora.
 */
export function ensureDeviceIdentity(database: ApiariDatabase = db): Promise<DeviceIdentity> {
  return database.transaction('rw', database.meta, async () => {
    let deviceId = (await database.meta.get('deviceId'))?.value as UUID | undefined;
    let installedAt = (await database.meta.get('installedAt'))?.value as ISODateTime | undefined;
    if (!deviceId) {
      deviceId = newUuid();
      await database.meta.put({ key: 'deviceId', value: deviceId });
    }
    if (!installedAt) {
      installedAt = nowIso();
      await database.meta.put({ key: 'installedAt', value: installedAt });
    }
    return { deviceId, installedAt };
  });
}

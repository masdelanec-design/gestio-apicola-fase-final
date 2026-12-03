/**
 * Ubicació GPS (Fase 8). Únic lloc que parla amb el GPS: la resta de l'app pregunta aquí si es pot
 * capturar la posició i rep un error entenedor si falla.
 * - Navegador: `navigator.geolocation`.
 * - Android (Fase 10): connector natiu `@capacitor/geolocation` (proveïdor de ubicació de Google Play Services,
 *   amb el GPS si l'usuari ha permès la «ubicació precisa»). Demana el permís quan cal.
 */
import { Geolocation, type Position } from '@capacitor/geolocation';
import { isNative } from './runtime';

export interface GeoFix {
  latitude: number;
  longitude: number;
  /** Precisió estimada, en metres. */
  accuracy: number;
  at: string;
}

export function canUseGeolocation(): boolean {
  if (isNative()) return true;
  return typeof navigator !== 'undefined' && navigator.geolocation !== undefined;
}

/** Codis d'error del connector natiu (README de @capacitor/geolocation). */
const NATIVE_TIMEOUT = 'OS-PLUG-GLOC-0010';

/** Missatge entenedor per als errors del connector natiu d'Android. */
export function describeNativeGeoError(error: unknown): string {
  const code = String((error as { code?: unknown })?.code ?? '');
  const message = String((error as { message?: unknown })?.message ?? error ?? '');
  const denied = 'No s\'ha permès l\'accés a la ubicació. Activeu-lo a Configuració > Aplicacions > Gestió Apícola Pro > Permisos > Ubicació (amb «ubicació precisa»).';
  const disabled = 'La ubicació del mòbil està desactivada. Activeu-la (Configuració > Ubicació) i torneu-ho a provar.';
  if (code === 'OS-PLUG-GLOC-0003' || code === 'OS-PLUG-GLOC-0008') return denied;
  if (code === 'OS-PLUG-GLOC-0007' || code === 'OS-PLUG-GLOC-0009' || code === 'OS-PLUG-GLOC-0017') return disabled;
  if (code === NATIVE_TIMEOUT) return 'La ubicació triga massa (temps esgotat).';
  // Sense codi (p. ex. checkPermissions quan la ubicació del sistema està apagada): pel text.
  if (/disabled|not enabled|location services/i.test(message)) return disabled;
  if (/denied|permission/i.test(message)) return denied;
  return 'No s\'ha pogut obtenir la ubicació.';
}

function fixFromNative(position: Position): GeoFix {
  return {
    latitude: position.coords.latitude,
    longitude: position.coords.longitude,
    accuracy: position.coords.accuracy,
    at: new Date(position.timestamp).toISOString(),
  };
}

/**
 * Permís d'ubicació a Android. Si l'usuari només permet la ubicació aproximada, es continua igualment
 * (la captura mostrarà la precisió baixa i recomanarà activar la ubicació precisa).
 */
async function ensureNativePermission(): Promise<void> {
  let status = await Geolocation.checkPermissions();
  if (status.location !== 'granted' && status.coarseLocation !== 'granted') {
    status = await Geolocation.requestPermissions({ permissions: ['location', 'coarseLocation'] });
  }
  if (status.location !== 'granted' && status.coarseLocation !== 'granted') {
    throw Object.assign(new Error('permission denied'), { code: 'OS-PLUG-GLOC-0003' });
  }
}

function describeGeoError(error: GeolocationPositionError): string {
  if (error.code === error.PERMISSION_DENIED) return 'No s\'ha permès l\'accés a la ubicació d\'aquest dispositiu.';
  if (error.code === error.POSITION_UNAVAILABLE) return 'La ubicació no està disponible (senyal insuficient).';
  if (error.code === error.TIMEOUT) return 'La ubicació triga massa (temps esgotat).';
  return 'No s\'ha pogut obtenir la ubicació.';
}

/** Captura la posició actual. Timeout generós: al camp el GPS pot tardar a fixar satèl·lits. */
export function getCurrentPosition(options: PositionOptions = {}): Promise<GeoFix> {
  if (isNative()) {
    return (async () => {
      try {
        await ensureNativePermission();
        return fixFromNative(await Geolocation.getCurrentPosition({ enableHighAccuracy: true, timeout: 20_000, maximumAge: 0, ...options }));
      } catch (error) {
        throw new Error(describeNativeGeoError(error));
      }
    })();
  }
  if (!canUseGeolocation()) {
    return Promise.reject(new Error('Aquest dispositiu o navegador no ofereix la ubicació (GPS).'));
  }
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      (position) => resolve({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracy: position.coords.accuracy,
        at: new Date(position.timestamp).toISOString(),
      }),
      (error) => reject(new Error(describeGeoError(error))),
      // maximumAge 0: mai una posició guardada d'abans (podria ser de xarxa i molt imprecisa).
      { enableHighAccuracy: true, timeout: 20_000, maximumAge: 0, ...options },
    );
  });
}

/**
 * Captura precisa (v0.12.0): demana lectures contínues d'alta precisió (GPS) i les passa una a una,
 * sempre noves (`maximumAge: 0`). Retorna la funció per aturar-la. Els errors de temps esgotat entre
 * lectures no aturen la captura (al camp, el senyal va i ve); la resta sí.
 */
export function watchPrecisePosition(
  onSample: (fix: GeoFix) => void,
  onError: (message: string) => void,
): () => void {
  if (isNative()) return watchNative(onSample, onError);
  if (!canUseGeolocation()) {
    onError('Aquest dispositiu o navegador no ofereix la ubicació (GPS).');
    return () => undefined;
  }
  const id = navigator.geolocation.watchPosition(
    (position) => onSample({
      latitude: position.coords.latitude,
      longitude: position.coords.longitude,
      accuracy: position.coords.accuracy,
      at: new Date(position.timestamp).toISOString(),
    }),
    (error) => { if (error.code !== error.TIMEOUT) onError(describeGeoError(error)); },
    { enableHighAccuracy: true, maximumAge: 0, timeout: 30_000 },
  );
  return () => navigator.geolocation.clearWatch(id);
}

/**
 * Captura contínua amb el connector natiu. `interval` i `minimumUpdateInterval` a 1 s: sense aquests valors,
 * a Android les lectures arribarien cada 30 s (el connector fa servir el `timeout` com a interval).
 * La funció retornada atura la captura encara que el permís o el GPS encara no hagin respost.
 */
function watchNative(onSample: (fix: GeoFix) => void, onError: (message: string) => void): () => void {
  let stopped = false;
  let watchId: string | undefined;
  const clear = (id: string) => { void Geolocation.clearWatch({ id }).catch(() => undefined); };
  void (async () => {
    try {
      await ensureNativePermission();
      if (stopped) return;
      const id = await Geolocation.watchPosition(
        { enableHighAccuracy: true, maximumAge: 0, timeout: 30_000, interval: 1_000, minimumUpdateInterval: 1_000 },
        (position, error) => {
          if (stopped) return;
          if (error) {
            if (String((error as { code?: unknown })?.code ?? '') !== NATIVE_TIMEOUT) onError(describeNativeGeoError(error));
            return;
          }
          if (position) onSample(fixFromNative(position));
        },
      );
      if (stopped) clear(id);
      else watchId = id;
    } catch (error) {
      if (!stopped) onError(describeNativeGeoError(error));
    }
  })();
  return () => {
    stopped = true;
    if (watchId !== undefined) clear(watchId);
  };
}

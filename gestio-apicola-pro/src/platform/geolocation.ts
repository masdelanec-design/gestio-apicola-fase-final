/**
 * Ubicació GPS (Fase 8). Únic lloc que parla amb `navigator.geolocation`: la resta de l'app
 * pregunta aquí si es pot capturar la posició i rep un error entenedor si falla.
 * Al WebView d'Android caldrà el plugin de geolocalització de Capacitor (Fase 10).
 */

export interface GeoFix {
  latitude: number;
  longitude: number;
  /** Precisió estimada, en metres. */
  accuracy: number;
  at: string;
}

export function canUseGeolocation(): boolean {
  return typeof navigator !== 'undefined' && navigator.geolocation !== undefined;
}

function describeGeoError(error: GeolocationPositionError): string {
  if (error.code === error.PERMISSION_DENIED) return 'No s\'ha permès l\'accés a la ubicació d\'aquest dispositiu.';
  if (error.code === error.POSITION_UNAVAILABLE) return 'La ubicació no està disponible (senyal insuficient).';
  if (error.code === error.TIMEOUT) return 'La ubicació triga massa (temps esgotat).';
  return 'No s\'ha pogut obtenir la ubicació.';
}

/** Captura la posició actual. Timeout generós: al camp el GPS pot tardar a fixar satèl·lits. */
export function getCurrentPosition(options: PositionOptions = {}): Promise<GeoFix> {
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
      { enableHighAccuracy: true, timeout: 20_000, maximumAge: 30_000, ...options },
    );
  });
}

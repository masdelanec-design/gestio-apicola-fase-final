/**
 * Geometria del mapa (Fase 8), sense dependències: projecció rectangular (equirectangular)
 * amb correcció de latitud i relació d'aspecte, distància haversine i l'enllaç de navegació extern.
 * És domini pur: no toca ni el navegador ni la base de dades.
 */

export interface GeoPoint {
  latitude: number;
  longitude: number;
}

export interface PlacedPoint {
  /** Posició al llenç del mapa, entre 0 i 1 (origen a dalt a l'esquerra). */
  x: number;
  y: number;
}

/** Encombrament mínim del llenç quan tots els punts coincideixen o n'hi ha un de sol. */
const MIN_SPAN_DEG = 0.02;
/** Marge al voltant dels punts (fracció del llenç). */
const PADDING = 0.08;

/**
 * Projecta els punts a un llenç 0..1 × 0..1: nord a dalt, est a la dreta. La longitud es
 * pondera pel cosinus de la latitud mitjana (graus equivalents) i s'hi aplica una escala
 * comuna a tots dos eixos: les proporcions del terreny es respecten i el conjunt queda centrat.
 */
export function projectPoints(points: readonly GeoPoint[]): PlacedPoint[] {
  if (points.length === 0) return [];
  const latitudes = points.map((p) => p.latitude);
  const longitudes = points.map((p) => p.longitude);
  let minLat = Math.min(...latitudes);
  let maxLat = Math.max(...latitudes);
  let minLon = Math.min(...longitudes);
  let maxLon = Math.max(...longitudes);
  const lonScale = Math.cos((((maxLat + minLat) / 2) * Math.PI) / 180);
  if (maxLat - minLat < MIN_SPAN_DEG) {
    const mid = (maxLat + minLat) / 2;
    minLat = mid - MIN_SPAN_DEG / 2;
    maxLat = mid + MIN_SPAN_DEG / 2;
  }
  if ((maxLon - minLon) * lonScale < MIN_SPAN_DEG) {
    const midLon = (maxLon + minLon) / 2;
    const half = MIN_SPAN_DEG / 2 / (lonScale || 1);
    minLon = midLon - half;
    maxLon = midLon + half;
  }
  const spanLat = maxLat - minLat;
  const spanLon = (maxLon - minLon) * lonScale;
  const usable = 1 - 2 * PADDING;
  const scale = usable / Math.max(spanLat, spanLon);
  const offsetX = PADDING + (usable - spanLon * scale) / 2;
  const offsetY = PADDING + (usable - spanLat * scale) / 2;
  return points.map((p) => ({
    x: offsetX + (p.longitude - minLon) * lonScale * scale,
    // La latitud creix cap al nord: com més alta, més amunt al llenç (y més petit).
    y: offsetY + (spanLat - (p.latitude - minLat)) * scale,
  })).map((placed) => ({ x: Math.min(1, Math.max(0, placed.x)), y: Math.min(1, Math.max(0, placed.y)) }));
}

/** Distància entre dos punts en quilòmetres (fórmula del haversine, radi terrestre mitjà). */
export function haversineKm(a: GeoPoint, b: GeoPoint): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const lat1 = toRad(a.latitude);
  const lat2 = toRad(b.latitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Enllaç de navegació extern (cal connexió al moment d'obrir-lo; dins l'app, el mapa no en necessita). */
export function navigationUrl(point: GeoPoint): string {
  return `https://www.google.com/maps?q=${point.latitude},${point.longitude}`;
}

/**
 * URI `geo:` (Fase 10): a Android obre l'aplicació de mapes o de navegació que triï l'usuari
 * (Google Maps, Organic Maps, OsmAnd, Waze…) amb el punt marcat i el nom de l'apiari.
 */
export function geoUri(point: GeoPoint, label = ''): string {
  const coords = `${point.latitude},${point.longitude}`;
  const name = label.trim();
  return `geo:${coords}?q=${coords}${name ? `(${encodeURIComponent(name)})` : ''}`;
}

/** Distància entre dues coordenades consecutives, per mostrar-la com a text curt. */
export const formatKm = (km: number): string =>
  km < 1 ? `${Math.round(km * 1000)} m` : `${km.toLocaleString('ca', { maximumFractionDigits: 1 })} km`;

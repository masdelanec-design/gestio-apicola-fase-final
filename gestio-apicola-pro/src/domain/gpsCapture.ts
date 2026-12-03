/**
 * Captura precisa de la ubicació (v0.12.0). Domini pur: no toca el navegador.
 *
 * El GPS d'un mòbil millora durant els primers segons: les primeres posicions solen venir de la xarxa
 * (antenes o wifi, ±50-2.000 m) i després arriben les dels satèl·lits (±3-15 m a cel obert). Per això
 * es recullen diverses lectures, es descarten les clarament pitjors que la millor i es fa una mitjana
 * ponderada per la precisió (pes 1/precisió²), que redueix el «ball» de les lectures individuals.
 */
import { haversineKm, type GeoPoint } from './geo';

export interface GeoSample extends GeoPoint {
  /** Precisió declarada pel dispositiu (radi, en metres, amb ~68 % de confiança). */
  accuracy: number;
  at: string;
}

export type FixQuality = 'excellent' | 'good' | 'fair' | 'poor';

export const FIX_QUALITY_LABELS: Record<FixQuality, string> = {
  excellent: 'excel·lent', good: 'bona', fair: 'acceptable', poor: 'baixa',
};

/** Precisió objectiu per acabar la captura automàticament (metres). */
export const TARGET_ACCURACY_M = 5;
/** Lectures bones mínimes abans d'acabar automàticament. */
export const MIN_SAMPLES = 5;

export const fixQuality = (accuracy: number): FixQuality =>
  accuracy <= 5 ? 'excellent' : accuracy <= 15 ? 'good' : accuracy <= 50 ? 'fair' : 'poor';

export interface AveragedFix extends GeoPoint {
  /**
   * Precisió que es declara del resultat: la de la millor lectura utilitzada. És una estimació prudent:
   * la mitjana redueix el soroll aleatori, però no l'error sistemàtic (reflexos, arbres, edificis).
   */
  accuracy: number;
  quality: FixQuality;
  /** Lectures utilitzades i lectures rebudes. */
  used: number;
  total: number;
  /** Distància màxima (m) de les lectures utilitzades a la posició final: indica si les lectures coincideixen. */
  spread: number;
}

/** Arrodoneix a 6 decimals (~0,1 m): més decimals no aporten precisió real. */
export const roundCoordinate = (value: number): number => Math.round(value * 1e6) / 1e6;

/**
 * Combina les lectures: només es fan servir les que tenen una precisió prou propera a la millor
 * (com a molt el doble, o 5 m més), i es fa la mitjana ponderada per 1/precisió².
 */
export function averageSamples(samples: readonly GeoSample[]): AveragedFix | null {
  const valid = samples.filter((s) => Number.isFinite(s.latitude) && Number.isFinite(s.longitude) && Number.isFinite(s.accuracy) && s.accuracy > 0);
  if (valid.length === 0) return null;
  const best = Math.min(...valid.map((s) => s.accuracy));
  const limit = Math.max(best * 2, best + 5);
  const used = valid.filter((s) => s.accuracy <= limit);
  let sumW = 0; let lat = 0; let lon = 0;
  for (const s of used) {
    const w = 1 / (s.accuracy * s.accuracy);
    sumW += w; lat += s.latitude * w; lon += s.longitude * w;
  }
  const point = { latitude: roundCoordinate(lat / sumW), longitude: roundCoordinate(lon / sumW) };
  const spread = Math.max(...used.map((s) => haversineKm(point, s) * 1000));
  return { ...point, accuracy: best, quality: fixQuality(best), used: used.length, total: valid.length, spread };
}

/** La captura pot acabar sola: prou lectures bones i la millor ja arriba a la precisió objectiu. */
export function isFixGoodEnough(fix: AveragedFix | null): boolean {
  return !!fix && fix.used >= MIN_SAMPLES && fix.accuracy <= TARGET_ACCURACY_M;
}

// ---- Coordenades copiades d'una altra aplicació ----

const inRange = (p: GeoPoint) =>
  Number.isFinite(p.latitude) && Number.isFinite(p.longitude) && Math.abs(p.latitude) <= 90 && Math.abs(p.longitude) <= 180;

const point = (latitude: number, longitude: number): GeoPoint | null => {
  const p = { latitude: roundCoordinate(latitude), longitude: roundCoordinate(longitude) };
  return inRange(p) ? p : null;
};

const NUM = String.raw`[-+]?\d{1,3}(?:\.\d+)?`;

/** Una coordenada en graus, minuts i segons (o graus i minuts decimals) amb hemisferi: 41°23'06.4"N, 2°10.4'E. */
function parseDms(text: string): GeoPoint | null {
  const part = String.raw`(\d{1,3}(?:[.,]\d+)?)\s*[°º]\s*(?:(\d{1,2}(?:[.,]\d+)?)\s*['’′]\s*)?(?:(\d{1,2}(?:[.,]\d+)?)\s*(?:["”″]|'')\s*)?([NSEWO])`;
  const matches = [...text.toUpperCase().matchAll(new RegExp(part, 'g'))];
  if (matches.length !== 2) return null;
  const value = (m: RegExpMatchArray) => {
    const n = (s: string | undefined) => (s ? Number(s.replace(',', '.')) : 0);
    const deg = n(m[1]) + n(m[2]) / 60 + n(m[3]) / 3600;
    return { deg: m[4] === 'S' || m[4] === 'W' || m[4] === 'O' ? -deg : deg, axis: m[4] === 'N' || m[4] === 'S' ? 'lat' : 'lon' };
  };
  const [a, b] = matches.map(value);
  if (a.axis === b.axis) return null;
  return a.axis === 'lat' ? point(a.deg, b.deg) : point(b.deg, a.deg);
}

/**
 * Llegeix coordenades enganxades des d'una altra aplicació: enllaços de Google Maps (`@lat,lon`, `?q=lat,lon`,
 * `!3dlat!4dlon`), URI `geo:lat,lon` (Organic Maps, OsmAnd, GPS Status…), graus-minuts-segons amb hemisferi
 * i parells decimals («41.3851, 2.1734», «41,3851; 2,1734» o «41,3851 2,1734»). Retorna null si no les reconeix.
 */
export function parseCoordinatesText(input: string): GeoPoint | null {
  let text = input.trim();
  if (!text) return null;
  try { text = decodeURIComponent(text); } catch { /* text no codificat: es fa servir tal qual */ }

  const pair = (re: RegExp) => {
    const m = text.match(re);
    return m ? point(Number(m[1]), Number(m[2])) : null;
  };
  return (
    pair(new RegExp(String.raw`^geo:\s*(${NUM})\s*,\s*(${NUM})`, 'i'))
    ?? pair(new RegExp(String.raw`!3d(${NUM})!4d(${NUM})`))
    ?? pair(new RegExp(String.raw`[?&](?:q|query|ll|center|destination|daddr)=(?:loc:)?\s*(${NUM})\s*,\s*(${NUM})`, 'i'))
    ?? pair(new RegExp(String.raw`@(${NUM}),(${NUM})`))
    ?? parseDms(text)
    // Decimals amb punt: «41.3851, 2.1734» o «41.3851 2.1734».
    ?? pair(new RegExp(String.raw`^\s*(${NUM})\s*[,;\s]\s*(${NUM})\s*$`))
    // Decimals amb coma (format català): «41,3851; 2,1734» o «41,3851 2,1734».
    ?? (() => {
      const m = text.match(/^\s*([-+]?\d{1,3},\d+)\s*(?:;|\s)\s*([-+]?\d{1,3},\d+)\s*$/);
      return m ? point(Number(m[1].replace(',', '.')), Number(m[2].replace(',', '.'))) : null;
    })()
  );
}

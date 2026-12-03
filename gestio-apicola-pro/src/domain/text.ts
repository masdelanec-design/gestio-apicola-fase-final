/** Text sense accents ni majúscules, per cercar «Gràcia» escrivint «gracia». */
export const fold = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Ordre natural: «R-2» abans de «R-10». */
export const naturalCompare = (a: string, b: string): number => a.localeCompare(b, 'ca', { numeric: true, sensitivity: 'base' });

export const plural = (n: number, one: string, many: string): string => `${n.toLocaleString('ca')} ${n === 1 ? one : many}`;

const pad = (n: number): string => String(n).padStart(2, '0');

/** Data d'avui al fus horari del dispositiu, com AAAA-MM-DD. */
export function todayLocal(date: Date = new Date()): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Marca de temps local per a un input «datetime-local»: AAAA-MM-DDTHH:mm. */
export function localDateTimeInput(date: Date = new Date()): string {
  return `${todayLocal(date)}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** «41,39» o «41.39» → 41.39; buit → null; text no numèric → NaN (la validació el rebutja). */
export function parseCoordinate(text: string): number | null {
  const clean = text.trim().replace(',', '.');
  return clean === '' ? null : Number(clean);
}

export const formatCoordinate = (value: number | null): string => (value === null ? '' : String(value));

export const formatDay = (day: string): string =>
  new Intl.DateTimeFormat('ca', { dateStyle: 'long' }).format(new Date(`${day}T00:00:00`));

/** Data curta per a llistats: «AAAA-MM-DD» (dia local) o una data ISO completa → «20 de nov. 2026». */
export const formatShortDay = (value: string): string =>
  new Intl.DateTimeFormat('ca', { dateStyle: 'medium' }).format(new Date(value.length === 10 ? `${value}T00:00:00` : value));

/** Codis consecutius per a l'alta múltiple: («A-», 1, 3) → A-01, A-02, A-03. Retorna null si els números no són vàlids. */
export function makeCodes(prefix: string, start: number, count: number): string[] | null {
  if (!Number.isInteger(start) || start < 0 || !Number.isInteger(count) || count < 1 || count > 500) return null;
  const width = Math.max(2, String(start + count - 1).length);
  return Array.from({ length: count }, (_, i) => `${prefix.trim()}${String(start + i).padStart(width, '0')}`);
}

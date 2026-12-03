/**
 * Conversió de registres anteriors a l'esquema v3 (Fase 3). Es fa servir a la migració de la base de dades
 * i en importar còpies de seguretat antigues, perquè totes dues rutes donin exactament el mateix resultat.
 */
type Rec = Record<string, unknown>;

const dayOf = (r: Rec): string => (typeof r.createdAt === 'string' ? r.createdAt.slice(0, 10) : '1970-01-01');

export function upgradeApiaryToV3(r: Rec): void {
  r.manager ??= '';
  r.registeredOn ??= dayOf(r);
}

export function upgradeHiveToV3(r: Rec): void {
  r.status ??= 'active';
  r.origin ??= '';
  r.qrCode ??= null;
  r.registeredOn ??= dayOf(r);
}

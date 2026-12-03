import type { ColonyKind, ColonyStatus, ColonyStrength, Hive } from './types';

export const STRENGTH_ORDER: readonly ColonyStrength[] = ['strong', 'medium', 'weak', 'under_review'];

export const STRENGTH_LABELS: Record<ColonyStrength, string> = {
  strong: 'Forta',
  medium: 'Mitjana',
  weak: 'Fluixa',
  under_review: 'En revisió',
};

export const KIND_LABELS: Record<ColonyKind, string> = { hive: 'Rusc', nucleus: 'Nucli' };
export const STATUS_LABELS: Record<ColonyStatus, string> = { active: 'Actiu', dead: 'Mort', sold: 'Venut' };

export interface ColonySummary {
  hives: number;
  nuclei: number;
  byStrength: Record<ColonyStrength, number>;
}

/** Lògica de negoci pura (sense base de dades): resum de les colònies actives, ignorant les esborrades. */
export function summarizeColonies(
  items: ReadonlyArray<Pick<Hive, 'kind' | 'strength' | 'status' | 'deletedAt'>>,
): ColonySummary {
  const summary: ColonySummary = {
    hives: 0,
    nuclei: 0,
    byStrength: { strong: 0, medium: 0, weak: 0, under_review: 0 },
  };
  for (const item of items) {
    if (item.deletedAt || item.status !== 'active') continue;
    if (item.kind === 'nucleus') summary.nuclei += 1;
    else summary.hives += 1;
    summary.byStrength[item.strength] += 1;
  }
  return summary;
}

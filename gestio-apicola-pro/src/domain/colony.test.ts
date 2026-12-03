import { describe, expect, it } from 'vitest';
import { summarizeColonies } from './colony';
import { makeHive } from '../test/factories';

describe('summarizeColonies', () => {
  it('compta ruscos, nuclis i força, i ignora els esborrats', () => {
    const summary = summarizeColonies([
      makeHive({ kind: 'hive', strength: 'strong' }),
      makeHive({ kind: 'hive', strength: 'weak' }),
      makeHive({ kind: 'nucleus', strength: 'under_review' }),
      makeHive({ kind: 'hive', strength: 'strong', deletedAt: '2026-01-01T00:00:00.000Z' }),
    ]);
    expect(summary.hives).toBe(2);
    expect(summary.nuclei).toBe(1);
    expect(summary.byStrength).toEqual({ strong: 1, medium: 0, weak: 1, under_review: 1 });
  });

  it('retorna zeros amb una llista buida', () => {
    expect(summarizeColonies([])).toEqual({
      hives: 0, nuclei: 0, byStrength: { strong: 0, medium: 0, weak: 0, under_review: 0 },
    });
  });
});

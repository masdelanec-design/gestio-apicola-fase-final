import { describe, expect, it } from 'vitest';
import { CURRENT_PHASE, MODULES, isImplemented } from './modules';

describe('registre de mòduls', () => {
  it('no repeteix ids ni rutes, i les rutes comencen per /', () => {
    expect(new Set(MODULES.map((m) => m.id)).size).toBe(MODULES.length);
    expect(new Set(MODULES.map((m) => m.path)).size).toBe(MODULES.length);
    for (const m of MODULES) expect(m.path.startsWith('/')).toBe(true);
  });

  it('la barra inferior del mòbil té 4 mòduls (+ «Més»)', () => {
    expect(MODULES.filter((m) => m.primaryNav)).toHaveLength(4);
  });

  it('les fases són del pla (1-10) i només els mòduls de fases completades són utilitzables', () => {
    for (const m of MODULES) {
      expect(m.phase).toBeGreaterThanOrEqual(1);
      expect(m.phase).toBeLessThanOrEqual(10);
      expect(isImplemented(m)).toBe(m.phase <= CURRENT_PHASE);
    }
  });
});

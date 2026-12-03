import { describe, expect, it } from 'vitest';
import { fold, formatDay, makeCodes, naturalCompare, parseCoordinate, plural, todayLocal } from './text';

describe('text', () => {
  it('fold ignora accents i majúscules', () => expect(fold('Gràcia Ç')).toBe('gracia c'));
  it('naturalCompare ordena R-2 abans de R-10', () => expect(['R-10', 'R-2', 'R-1'].sort(naturalCompare)).toEqual(['R-1', 'R-2', 'R-10']));
  it('plural', () => { expect(plural(1, 'rusc', 'ruscos')).toBe('1 rusc'); expect(plural(2, 'rusc', 'ruscos')).toBe('2 ruscos'); });
  it('parseCoordinate accepta coma decimal i buit', () => {
    expect(parseCoordinate('41,39')).toBe(41.39);
    expect(parseCoordinate(' ')).toBeNull();
    expect(parseCoordinate('abc')).toBeNaN();
  });
  it('todayLocal i formatDay', () => {
    expect(todayLocal(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(formatDay('2026-01-05')).toMatch(/2026/);
  });
  it('makeCodes numera amb ceros i valida els límits', () => {
    expect(makeCodes('A-', 1, 3)).toEqual(['A-01', 'A-02', 'A-03']);
    expect(makeCodes(' B', 98, 3)).toEqual(['B098', 'B099', 'B100']);
    expect(makeCodes('A-', 1, 0)).toBeNull();
    expect(makeCodes('A-', 1, 501)).toBeNull();
    expect(makeCodes('A-', 1.5, 2)).toBeNull();
  });
});

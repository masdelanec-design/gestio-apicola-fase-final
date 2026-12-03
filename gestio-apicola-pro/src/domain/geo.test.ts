import { describe, expect, it } from 'vitest';
import { formatKm, haversineKm, navigationUrl, projectPoints } from './geo';

describe('projectPoints (projecció del mapa, Fase 8)', () => {
  it('el nord queda a dalt, l\'est a la dreta i l\'oest a l\'esquerra', () => {
    const [girona, barcelona, madrid] = projectPoints([
      { latitude: 41.98, longitude: 2.82 },
      { latitude: 41.385, longitude: 2.173 },
      { latitude: 40.4168, longitude: -3.7038 },
    ]);
    expect(girona.y).toBeLessThan(barcelona.y);   // Girona és més al nord
    expect(girona.x).toBeGreaterThan(barcelona.x); // i més a l'est
    expect(madrid.x).toBeLessThan(barcelona.x);    // Madrid queda a l'oest
    expect(madrid.y).toBeGreaterThan(barcelona.y); // i al sud
  });

  it('tots els punts queden dins del llenç (0..1)', () => {
    const points = projectPoints([
      { latitude: 42.51, longitude: 1.52 },
      { latitude: 40.31, longitude: 3.11 },
    ]);
    for (const p of points) {
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThanOrEqual(1);
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeLessThanOrEqual(1);
    }
  });

  it('un únic punt queda centrat i la llista buida és buida', () => {
    const [single] = projectPoints([{ latitude: 41.39, longitude: 2.17 }]);
    expect(single.x).toBeGreaterThan(0.4);
    expect(single.x).toBeLessThan(0.6);
    expect(single.y).toBeGreaterThan(0.4);
    expect(single.y).toBeLessThan(0.6);
    expect(projectPoints([])).toEqual([]);
  });
});

describe('haversineKm', () => {
  it('la distància Barcelona-Girona és d\'uns 85 km', () => {
    const km = haversineKm({ latitude: 41.385, longitude: 2.173 }, { latitude: 41.98, longitude: 2.82 });
    expect(km).toBeGreaterThan(80);
    expect(km).toBeLessThan(90);
  });

  it('dos punts iguals són a distància zero', () => {
    expect(haversineKm({ latitude: 41.39, longitude: 2.17 }, { latitude: 41.39, longitude: 2.17 })).toBe(0);
  });
});

describe('enllaç de navegació i distància com a text', () => {
  it('l\'enllaç porta les dues coordenades', () => {
    expect(navigationUrl({ latitude: 41.39, longitude: 2.17 })).toBe('https://www.google.com/maps?q=41.39,2.17');
  });

  it('les distàncies curtes es mostren en metres i les llargues en quilòmetres', () => {
    expect(formatKm(0.4)).toBe('400 m');
    expect(formatKm(12.34)).toBe('12,3 km');
  });
});

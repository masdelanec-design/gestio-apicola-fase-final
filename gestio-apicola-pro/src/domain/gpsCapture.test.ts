import { describe, expect, it } from 'vitest';
import { averageSamples, fixQuality, isFixGoodEnough, parseCoordinatesText, type GeoSample } from './gpsCapture';

const at = '2026-12-03T10:00:00.000Z';
const s = (latitude: number, longitude: number, accuracy: number): GeoSample => ({ latitude, longitude, accuracy, at });

describe('captura precisa: mitjana de lectures', () => {
  it('descarta les lectures de xarxa imprecises i fa la mitjana ponderada de les bones', () => {
    const fix = averageSamples([
      s(41.40, 2.20, 1500),   // primera lectura per xarxa: es descarta
      s(41.3852, 2.1735, 60), // encara imprecisa: es descarta
      s(41.38510, 2.17340, 4),
      s(41.38512, 2.17338, 4),
      s(41.38508, 2.17342, 6),
    ])!;
    expect(fix.total).toBe(5);
    expect(fix.used).toBe(3);
    expect(fix.accuracy).toBe(4);
    expect(fix.quality).toBe('excellent');
    expect(fix.latitude).toBeCloseTo(41.3851, 4);
    expect(fix.longitude).toBeCloseTo(2.1734, 4);
    // Les lectures utilitzades coincideixen en pocs metres.
    expect(fix.spread).toBeLessThan(5);
    // Mai més de 6 decimals.
    expect(String(fix.latitude).split('.')[1].length).toBeLessThanOrEqual(6);
  });

  it('una lectura més precisa pesa més que una de menys precisa', () => {
    const fix = averageSamples([s(41.0, 2.0, 5), s(41.0001, 2.0001, 10)])!;
    // Pesos 1/25 i 1/100: el resultat queda a 1/5 del camí cap a la segona lectura.
    expect(fix.latitude).toBeCloseTo(41.00002, 6);
    expect(fix.used).toBe(2);
  });

  it('sense lectures vàlides no hi ha resultat; la captura acaba sola amb prou lectures precises', () => {
    expect(averageSamples([])).toBeNull();
    expect(averageSamples([s(Number.NaN, 2, 5), s(41, 2, 0)])).toBeNull();
    const few = averageSamples([s(41, 2, 3), s(41, 2, 3)]);
    expect(isFixGoodEnough(few)).toBe(false);
    const enough = averageSamples(Array.from({ length: 5 }, () => s(41, 2, 4)));
    expect(isFixGoodEnough(enough)).toBe(true);
    const imprecise = averageSamples(Array.from({ length: 8 }, () => s(41, 2, 20)));
    expect(isFixGoodEnough(imprecise)).toBe(false);
  });

  it('classifica la precisió', () => {
    expect([3, 5, 12, 40, 80].map(fixQuality)).toEqual(['excellent', 'excellent', 'good', 'fair', 'poor']);
  });
});

describe('coordenades copiades d\'una altra aplicació', () => {
  const bcn = { latitude: 41.3851, longitude: 2.1734 };
  it.each([
    ['decimal amb punt i coma', '41.3851, 2.1734'],
    ['decimal amb espai', '41.3851 2.1734'],
    ['decimal català amb punt i coma', '41,3851; 2,1734'],
    ['decimal català amb espai', '41,3851 2,1734'],
    ['URI geo (Organic Maps, OsmAnd, GPS Status)', 'geo:41.3851,2.1734?z=17'],
    ['Google Maps amb @', 'https://www.google.com/maps/@41.3851,2.1734,17z'],
    ['Google Maps amb ?q=', 'https://maps.google.com/?q=41.3851,2.1734'],
    ['Google Maps amb coma codificada', 'https://www.google.com/maps/search/?api=1&query=41.3851%2C2.1734'],
    ['Google Maps amb !3d!4d', 'https://www.google.com/maps/place/Lloc/@41.38,2.17,15z/data=!4m6!3m5!3d41.3851!4d2.1734'],
  ])('%s', (_label, text) => {
    expect(parseCoordinatesText(text)).toEqual(bcn);
  });

  it('graus, minuts i segons amb hemisferi (també oest/sud i ordre invers)', () => {
    expect(parseCoordinatesText('41°23\'06.4"N 2°10\'24.2"E')).toEqual({ latitude: 41.385111, longitude: 2.173389 });
    expect(parseCoordinatesText('2°10\'24.2"E, 41°23\'06.4"N')).toEqual({ latitude: 41.385111, longitude: 2.173389 });
    expect(parseCoordinatesText('40°26.767\'N 3°42.233\'W')).toEqual({ latitude: 40.446117, longitude: -3.703883 });
    expect(parseCoordinatesText('33°52\'S 151°12\'E')).toEqual({ latitude: -33.866667, longitude: 151.2 });
  });

  it('negatius i fora de rang', () => {
    expect(parseCoordinatesText('-33.8688, 151.2093')).toEqual({ latitude: -33.8688, longitude: 151.2093 });
    expect(parseCoordinatesText('95.0, 2.0')).toBeNull();
    expect(parseCoordinatesText('41.0, 200.0')).toBeNull();
  });

  it('text que no són coordenades', () => {
    expect(parseCoordinatesText('')).toBeNull();
    expect(parseCoordinatesText('Apiari del Mas')).toBeNull();
    expect(parseCoordinatesText('41.3851')).toBeNull();
    expect(parseCoordinatesText('41°23\'N 42°10\'N')).toBeNull();
  });
});

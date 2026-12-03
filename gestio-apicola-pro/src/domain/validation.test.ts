import { describe, expect, it } from 'vitest';
import { validateApiary, validateFeeding, validateHarvest, validateHive, validateQueen, validateReproduction, validateTreatment } from './validation';
import { makeApiary, makeFeeding, makeHarvest, makeHive, makeQueen, makeReproduction, makeTreatment } from '../test/factories';

const fields = (errors: { field: string }[]) => errors.map((e) => e.field);

describe('validateApiary', () => {
  it('accepta un apiari vàlid, amb o sense coordenades', () => {
    expect(validateApiary(makeApiary())).toEqual([]);
    expect(validateApiary(makeApiary({ latitude: 41.5, longitude: 2.1 }))).toEqual([]);
  });

  it('exigeix un nom', () => {
    expect(fields(validateApiary(makeApiary({ name: '   ' })))).toContain('name');
  });

  it('exigeix coordenades completes i dins de rang', () => {
    expect(fields(validateApiary(makeApiary({ latitude: 41, longitude: null })))).toContain('latitude');
    expect(fields(validateApiary(makeApiary({ latitude: 91, longitude: 0 })))).toContain('latitude');
    expect(fields(validateApiary(makeApiary({ latitude: 0, longitude: 181 })))).toContain('longitude');
    expect(fields(validateApiary(makeApiary({ latitude: Number.NaN, longitude: 0 })))).toContain('latitude');
  });

  it('rebutja identificadors, dates i versions invàlids', () => {
    const errors = validateApiary({ ...makeApiary(), id: 'no-uuid', createdAt: 'ahir', version: 0 });
    expect(fields(errors)).toEqual(expect.arrayContaining(['id', 'createdAt', 'version']));
  });

  it('no es deixa enganyar per valors que no són objectes', () => {
    expect(validateApiary(null)).toHaveLength(1);
    expect(validateApiary('x')).toHaveLength(1);
  });
});

describe('validateHive', () => {
  it('accepta un rusc vàlid', () => {
    expect(validateHive(makeHive())).toEqual([]);
  });

  it('valida codi, tipus i força', () => {
    expect(fields(validateHive(makeHive({ code: '' })))).toContain('code');
    expect(fields(validateHive({ ...makeHive(), kind: 'colmena' }))).toContain('kind');
    expect(fields(validateHive({ ...makeHive(), strength: 'super' }))).toContain('strength');
    expect(fields(validateHive({ ...makeHive(), apiaryId: 'x' }))).toContain('apiaryId');
  });
});

describe('validació de les entitats de la Fase 5.2', () => {
  it('accepta un tractament, una alimentació, una collita i una divisió vàlides', () => {
    const hiveId = makeHive().id;
    const apiaryId = makeApiary().id;
    expect(validateTreatment(makeTreatment({ hiveId }))).toEqual([]);
    expect(validateFeeding(makeFeeding({ hiveId }))).toEqual([]);
    expect(validateHarvest(makeHarvest({ apiaryId }))).toEqual([]);
    expect(validateReproduction(makeReproduction({ sourceHiveId: hiveId, destinationHiveId: apiaryId }))).toEqual([]);
  });

  it('exigeix el producte del tractament i valida dates i retirada', () => {
    expect(fields(validateTreatment(makeTreatment({ product: '  ' })))).toContain('product');
    expect(fields(validateTreatment(makeTreatment({ appliedOn: '2026-13-01' })))).toContain('appliedOn');
    expect(fields(validateTreatment(makeTreatment({ appliedOn: '2026-11-10', completedOn: '2026-11-01' })))).toContain('completedOn');
    expect(fields(validateTreatment(makeTreatment({ withdrawalDays: 400 })))).toContain('withdrawalDays');
  });

  it('exigeix quantitats positives i dates en alimentacions i collites', () => {
    const hiveId = makeHive().id;
    expect(fields(validateFeeding(makeFeeding({ hiveId, amount: 0 })))).toContain('amount');
    expect(fields(validateFeeding({ ...makeFeeding({ hiveId }), unit: 'g' } as never))).toContain('unit');
    expect(fields(validateFeeding({ ...makeFeeding({ hiveId }), fedOn: 'demà' } as never))).toContain('fedOn');
    expect(fields(validateHarvest({ ...makeHarvest(), quantity: -1 } as never))).toContain('quantity');
    expect(fields(validateHarvest({ ...makeHarvest(), product: 'vi' } as never))).toContain('product');
  });

  it('exigeix una divisió amb origen i destinació diferents', () => {
    const hiveId = makeHive().id;
    expect(fields(validateReproduction(makeReproduction({ sourceHiveId: hiveId, destinationHiveId: hiveId })))).toContain('destinationHiveId');
    expect(fields(validateReproduction(makeReproduction({ broodFrames: 2.5 })))).toContain('broodFrames');
    expect(fields(validateReproduction(makeReproduction({ destinationHiveId: 'no-uuid' })))).toContain('destinationHiveId');
  });
});

describe('validateQueen', () => {
  it('accepta una reina amb o sense color (compatibilitat amb dades antigues)', () => {
    expect(validateQueen(makeQueen({ color: 'blue' }))).toEqual([]);
    expect(validateQueen(makeQueen({ color: 'none' }))).toEqual([]);
    expect(validateQueen({ ...makeQueen(), color: undefined })).toEqual([]);
  });

  it('rebutja un color de reina desconegut', () => {
    expect(fields(validateQueen({ ...makeQueen(), color: 'magenta' } as never))).toContain('color');
    expect(fields(validateQueen({ ...makeQueen(), color: 7 } as never))).toContain('color');
  });
});

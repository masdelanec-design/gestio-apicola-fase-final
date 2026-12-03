import { describe, expect, it } from 'vitest';
import { buildActivity, buildHistory, type ActivityDetail, type HistoryItem } from './history';
import { normalizeQueenColor, type ChangeLogEntry } from './types';

const names = { apiary: (id: string) => `A${id}`, hive: (id: string) => `H${id}` };
let n = 0;
const entry = (over: Partial<ChangeLogEntry>): ChangeLogEntry => ({
  id: `e${n++}`, entity: 'hive', entityId: '1', operation: 'update', originDeviceId: 'd', authorId: null,
  at: `2026-01-01T00:00:${String(n).padStart(2, '0')}.000Z`, version: 1, baseVersion: null, changes: {}, ...over,
});

describe('buildHistory', () => {
  it('reprodueix els valors anteriors i ordena el més recent primer', () => {
    const items = buildHistory([
      entry({ operation: 'create', version: 1, changes: { strength: 'strong', apiaryId: '7' } }),
      entry({ version: 2, changes: { strength: 'weak', origin: 'Captura' } }),
      entry({ version: 3, changes: { apiaryId: '8' } }),
      entry({ operation: 'delete', version: 4, changes: { deletedAt: 'x' } }),
      entry({ operation: 'restore', version: 5, changes: { deletedAt: null } }),
    ], names);
    expect(items.map((i) => i.text)).toEqual([
      'Restaurat de la paperera',
      'Enviat a la paperera',
      'Traslladat de «A7» a «A8»',
      'Força: Forta → Fluixa; Origen: buit → «Captura»',
      'Creat a l\'apiari «A7»',
    ]);
    expect(items[2].apiaryIds.sort()).toEqual(['7', '8']);
    expect(items[0].subject).toBe('Rusc H1');
  });

  it('no barreja els registres de diferents ruscos i resumeix les observacions', () => {
    const items = buildHistory([
      entry({ entityId: '1', operation: 'create', version: 1, changes: { strength: 'strong' } }),
      entry({ entityId: '2', operation: 'create', version: 1, changes: { strength: 'weak' } }),
      entry({ entityId: '2', version: 2, changes: { strength: 'medium', notes: 'text llarg' } }),
    ], names);
    expect(items.find((i) => i.entityId === '2' && i.operation === 'update')?.text).toBe('Força: Fluixa → Mitjana; Observacions modificades');
  });

  it('un apiari només s\'implica a si mateix', () => {
    const [item] = buildHistory([entry({ entity: 'apiary', entityId: '9', operation: 'create', changes: { name: 'Nord' } })], names);
    expect(item).toMatchObject({ subject: 'Apiari A9', text: 'Creat', apiaryIds: ['9'] });
  });

  it('tradueix els esdeveniments de les entitats de la Fase 5.2 amb els seus ruscos', () => {
    const items = buildHistory([
      entry({ entity: 'treatment', entityId: 't1', operation: 'create', changes: { hiveId: '1', product: 'Àcid oxàlic', target: 'varroa', method: 'trickle', dose: '5 ml', appliedOn: '2026-11-20', completedOn: null, withdrawalDays: 0, notes: '' } }),
      entry({ entity: 'treatment', entityId: 't1', version: 2, changes: { withdrawalDays: 14 } }),
      entry({ entity: 'feeding', entityId: 'f1', operation: 'create', changes: { hiveId: '2', kind: 'fondant', amount: 1, unit: 'kg', fedOn: '2026-11-20', notes: '' } }),
      entry({ entity: 'harvest', entityId: 'c1', operation: 'create', changes: { apiaryId: '9', product: 'honey', quantity: 25, unit: 'kg', harvestedOn: '2026-06-15', notes: '' } }),
      entry({ entity: 'reproduction', entityId: 'r1', operation: 'create', changes: { sourceHiveId: '1', destinationHiveId: '2', performedOn: '2026-04-15', broodFrames: 3, queenNote: 'Cel·la madura', notes: '' } }),
    ], names);
    const byEntity = (entity: string, operation = 'create') => items.find((i) => i.entity === entity && i.operation === operation);
    expect(byEntity('treatment')).toMatchObject({ subject: 'Tractament del rusc H1', text: 'Creat' });
    expect(byEntity('treatment', 'update')?.text).toBe('Dies de retirada: 0 → 14');
    expect(byEntity('feeding')).toMatchObject({ subject: 'Alimentació del rusc H2', text: 'Creat' });
    expect(byEntity('harvest')).toMatchObject({ subject: 'Collita de l’apiari A9' });
    expect(byEntity('reproduction')).toMatchObject({ subject: 'Divisió del rusc H1', text: 'Creat' });
  });
});

describe('buildActivity (v0.12.0)', () => {
  const item = (over: Partial<HistoryItem>): HistoryItem => ({
    id: 'x', at: '2026-12-01T10:00:00.000Z', entity: 'treatment', entityId: 't', operation: 'create',
    subject: 'Tractament del rusc R-1', text: 'Creat', authorId: null, apiaryIds: [], ...over,
  });

  it('ordena per data de realització i, a igualtat de dia, per marca temporal; no afegeix ni treu elements', () => {
    const items = [
      item({ id: 'a', entityId: 't1', at: '2026-12-03T08:00:00.000Z' }),
      item({ id: 'b', entity: 'feeding', entityId: 'f1', at: '2026-12-01T08:00:00.000Z' }),
      item({ id: 'c', entityId: 't1', operation: 'update', text: 'Dosi: «5» → «6»', at: '2026-12-02T09:00:00.000Z' }),
      item({ id: 'd', entity: 'feeding', entityId: 'f2', at: '2026-12-02T10:00:00.000Z' }),
    ];
    const details = new Map<string, ActivityDetail>([
      ['treatment:t1', { performedOn: '2026-11-15', detail: 'Àcid oxàlic' }],
      ['feeding:f1', { performedOn: '2026-11-24', detail: 'Xarop' }],
      ['feeding:f2', { performedOn: '2026-11-24', detail: 'Fondant' }],
    ]);
    const result = buildActivity(items, details);
    expect(result.map((i) => i.id)).toEqual(['c', 'd', 'b', 'a']);
    // Les modificacions no hereten la data de realització ni el resum de l'alta.
    expect(result[0]).toMatchObject({ performedOn: null, detail: '' });
    expect(result.find((i) => i.id === 'a')).toMatchObject({ performedOn: '2026-11-15', detail: 'Àcid oxàlic' });
    expect(result).toHaveLength(items.length);
  });

  it('normalitza el color de la reina dels registres antics', () => {
    expect(normalizeQueenColor('blue')).toBe('blue');
    expect(normalizeQueenColor(undefined)).toBe('none');
    expect(normalizeQueenColor('purple')).toBe('none');
  });
});

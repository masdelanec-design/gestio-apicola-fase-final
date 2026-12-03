import { afterEach, describe, expect, it, vi } from 'vitest';
import { newUuid } from './ids';

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('newUuid', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('genera UUID v4 únics', () => {
    const ids = new Set(Array.from({ length: 500 }, newUuid));
    expect(ids.size).toBe(500);
    for (const id of ids) expect(id).toMatch(UUID_V4);
  });

  it('funciona sense crypto.randomUUID (context http no segur)', () => {
    vi.stubGlobal('crypto', { getRandomValues: globalThis.crypto.getRandomValues.bind(globalThis.crypto) });
    expect(newUuid()).toMatch(UUID_V4);
  });
});

import { afterEach, describe, expect, it, vi } from 'vitest';
import { formatBytes, getStorageStatus, requestPersistentStorage } from './storageService';

describe('storageService', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('indica que no està suportat quan no hi ha navigator.storage', async () => {
    vi.stubGlobal('navigator', {});
    expect((await getStorageStatus()).supported).toBe(false);
    expect(await requestPersistentStorage()).toBe(false);
  });

  it('llegeix l\'estat i demana persistència quan encara no n\'hi ha', async () => {
    const persist = vi.fn().mockResolvedValue(true);
    vi.stubGlobal('navigator', {
      storage: { persisted: vi.fn().mockResolvedValue(false), persist, estimate: vi.fn().mockResolvedValue({ usage: 2048, quota: 1e9 }) },
    });
    expect(await getStorageStatus()).toEqual({ supported: true, persisted: false, usageBytes: 2048, quotaBytes: 1e9 });
    expect(await requestPersistentStorage()).toBe(true);
    expect(persist).toHaveBeenCalledOnce();
  });

  it('formata bytes', () => {
    expect(formatBytes(null)).toBe('—');
    expect(formatBytes(2048)).toBe('2 KB');
    expect(formatBytes(5 * 1024 ** 2)).toBe('5.0 MB');
  });
});

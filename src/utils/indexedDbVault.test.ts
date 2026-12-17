import { afterEach, describe, expect, it, vi } from 'vitest';

vi.unmock('./indexedDbVault');

type FailureMode = 'req.onerror' | 'tx.onerror' | 'tx.onabort';

function installMockVaultIndexedDb(mode: FailureMode | 'versionchange') {
  const closeSpy = vi.fn();
  const prev = Object.getOwnPropertyDescriptor(globalThis, 'indexedDB');

  const fakeOpen = () => {
    const req: Record<string, unknown> = {};
    const db: Record<string, unknown> = {
      objectStoreNames: { contains: () => true },
      close: closeSpy,
      onversionchange: null as (() => void) | null,
      transaction: () => {
        const tx: Record<string, unknown> = { error: new Error(`mock ${mode}`) };
        const store = {
          get: () => {
            const r: Record<string, unknown> = {};
            queueMicrotask(() => {
              if (mode === 'req.onerror') (r.onerror as (() => void) | undefined)?.();
              else if (mode === 'tx.onerror') (tx.onerror as (() => void) | undefined)?.();
              else if (mode === 'tx.onabort') (tx.onabort as (() => void) | undefined)?.();
              else if (mode === 'versionchange') {
                (db.onversionchange as (() => void) | null)?.();
                (r.onsuccess as (() => void) | undefined)?.();
              }
            });
            return r;
          },
          delete: () => {
            const r: Record<string, unknown> = {};
            queueMicrotask(() => {
              if (mode === 'req.onerror') (r.onerror as (() => void) | undefined)?.();
              else if (mode === 'tx.onerror') (tx.onerror as (() => void) | undefined)?.();
              else if (mode === 'tx.onabort') (tx.onabort as (() => void) | undefined)?.();
            });
            return r;
          },
        };
        tx.objectStore = () => store;
        return tx;
      },
    };
    req.result = db;
    queueMicrotask(() => {
      (req.onsuccess as (() => void) | undefined)?.();
    });
    return req;
  };

  Object.defineProperty(globalThis, 'indexedDB', {
    configurable: true,
    value: { open: fakeOpen },
  });

  return {
    closeSpy,
    restore: () => {
      if (prev) Object.defineProperty(globalThis, 'indexedDB', prev);
      else delete (globalThis as Record<string, unknown>).indexedDB;
    },
  };
}

describe('indexedDbVault connection handle cleanup', () => {
  let restore: (() => void) | undefined;

  afterEach(() => {
    restore?.();
    restore = undefined;
  });

  it.each<FailureMode>(['req.onerror', 'tx.onerror', 'tx.onabort'])(
    'closes db handle on %s in loadVaultFromIndexedDb and clearVaultFromIndexedDb',
    async (mode) => {
      const mock = installMockVaultIndexedDb(mode);
      restore = mock.restore;
      const { loadVaultFromIndexedDb, clearVaultFromIndexedDb } = await import('./indexedDbVault');

      await expect(loadVaultFromIndexedDb()).resolves.toBeNull();
      expect(mock.closeSpy).toHaveBeenCalledTimes(1);

      await expect(clearVaultFromIndexedDb()).resolves.toBeUndefined();
      expect(mock.closeSpy).toHaveBeenCalledTimes(2);
    },
  );

  it('closes db handle on %s in dumpVaultForBackup (readVaultStrict)', async () => {
    const mock = installMockVaultIndexedDb('tx.onabort');
    restore = mock.restore;
    const { dumpVaultForBackup } = await import('./indexedDbVault');

    await expect(dumpVaultForBackup()).rejects.toThrow();
    expect(mock.closeSpy).toHaveBeenCalledTimes(1);
  });

  it('registers onversionchange handler on open database', async () => {
    const mock = installMockVaultIndexedDb('versionchange');
    restore = mock.restore;
    const { loadVaultFromIndexedDb } = await import('./indexedDbVault');

    await expect(loadVaultFromIndexedDb()).resolves.toBeNull();
    expect(mock.closeSpy).toHaveBeenCalled();
  });
});

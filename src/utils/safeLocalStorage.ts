import { isSchemaWriteGated } from './schemaWriteGate';

/**
 * Quota-resilient, schema-write-gate-aware localStorage wrapper.
 * Dependency-free with respect to stores and catalog data so UI components,
 * hooks, and utilities can safely persist state without circular imports or
 * pulling store chunks into the entry graph.
 */

export const inMemoryFallbackStorage = new Map<string, string>();

let isStorageEphemeral = false;

export const STORAGE_FULL_MESSAGE = 'Storage is full — changes are kept in memory only; export a backup.';

/** Keys whose last write failed; the alert fires once per key until a write to it succeeds again. */
const failingStorageKeys = new Set<string>();

export interface SafeSetItemOptions {
  quotaMessage?: string;
}

// Every write below is a no-op while the schema write gate is engaged (newer ZeroBox in another tab, or restore).
export const safeLocalStorage = {
  getItem: (name: string): string | null => {
    if (typeof window === 'undefined') return null;
    // A value held in memory is newer than the disk copy (its write failed), so it wins.
    const held = inMemoryFallbackStorage.get(name);
    if (held !== undefined) return held;
    try {
      return localStorage.getItem(name);
    } catch {
      isStorageEphemeral = true;
      return null;
    }
  },
  /** Disk write only: true once it landed (any memory-held copy is dropped). No fallback, no alert. */
  tryWrite: (name: string, value: string): boolean => {
    if (typeof window === 'undefined' || isSchemaWriteGated()) return false;
    try {
      localStorage.setItem(name, value);
      inMemoryFallbackStorage.delete(name);
      failingStorageKeys.delete(name);
      return true;
    } catch {
      return false;
    }
  },
  /** Returns false when the value could only be kept in memory (quota or storage error); the user is alerted. */
  setItem: (name: string, value: string, options?: SafeSetItemOptions): boolean => {
    if (typeof window === 'undefined' || isSchemaWriteGated()) return false;
    try {
      localStorage.setItem(name, value);
      inMemoryFallbackStorage.delete(name);
      failingStorageKeys.delete(name);
      return true;
    } catch (err: unknown) {
      const e = err as { name?: string; code?: number; number?: number; message?: string } | null | undefined;
      isStorageEphemeral = true;
      inMemoryFallbackStorage.set(name, value);
      if (failingStorageKeys.has(name)) return false;
      failingStorageKeys.add(name);
      const isQuota = e?.name === 'QuotaExceededError' || e?.code === 22 || e?.number === -2147024882;
      try {
        window.dispatchEvent(
          new CustomEvent('zerobox:storage', {
            detail: isQuota
              ? { kind: 'quota', message: options?.quotaMessage ?? STORAGE_FULL_MESSAGE, sticky: true }
              : {
                  kind: 'error',
                  message: `Could not save to browser storage (${String(e?.message || e)}). Changes are kept in memory only; export a backup.`,
                  sticky: true,
                },
          })
        );
      } catch { /* event dispatch is best-effort; the in-memory fallback already holds the value */ }
      return false;
    }
  },
  removeItem: (name: string): void => {
    if (typeof window === 'undefined' || isSchemaWriteGated()) return;
    inMemoryFallbackStorage.delete(name);
    failingStorageKeys.delete(name);
    try {
      localStorage.removeItem(name);
    } catch {
      isStorageEphemeral = true;
    }
  },
  isEphemeral: (): boolean => {
    if (isStorageEphemeral) return true;
    if (typeof window === 'undefined' || isSchemaWriteGated()) return false;
    try {
      const test = '__zb_storage_test__';
      localStorage.setItem(test, '1');
      localStorage.removeItem(test);
      return false;
    } catch {
      isStorageEphemeral = true;
      return true;
    }
  },
};

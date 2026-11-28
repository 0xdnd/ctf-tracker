import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  safeLocalStorage,
  inMemoryFallbackStorage,
  STORAGE_FULL_MESSAGE,
} from './safeLocalStorage';
import { engageSchemaWriteGate, releaseRestoreWriteGate } from './schemaWriteGate';

describe('safeLocalStorage', () => {
  const quotaError = () =>
    Object.assign(new Error('QuotaExceededError'), { name: 'QuotaExceededError', code: 22 });

  beforeEach(() => {
    localStorage.clear();
    inMemoryFallbackStorage.clear();
    releaseRestoreWriteGate();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    releaseRestoreWriteGate();
    inMemoryFallbackStorage.clear();
  });

  it('reads, writes, and removes values normally when storage is healthy', () => {
    expect(safeLocalStorage.setItem('k1', 'v1')).toBe(true);
    expect(safeLocalStorage.getItem('k1')).toBe('v1');
    expect(localStorage.getItem('k1')).toBe('v1');

    expect(safeLocalStorage.tryWrite('k1', 'v2')).toBe(true);
    expect(safeLocalStorage.getItem('k1')).toBe('v2');

    safeLocalStorage.removeItem('k1');
    expect(safeLocalStorage.getItem('k1')).toBeNull();
  });

  it('holds value in memory and emits deduplicated quota event once per key on QuotaExceededError', () => {
    const events: CustomEvent[] = [];
    const listener = (e: Event) => events.push(e as CustomEvent);
    window.addEventListener('zerobox:storage', listener);

    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw quotaError();
    });

    expect(safeLocalStorage.setItem('quota-key', 'first')).toBe(false);
    expect(safeLocalStorage.setItem('quota-key', 'second')).toBe(false);
    expect(safeLocalStorage.getItem('quota-key')).toBe('second');
    expect(events).toHaveLength(1);
    expect(events[0].detail).toEqual({
      kind: 'quota',
      message: STORAGE_FULL_MESSAGE,
      sticky: true,
    });

    // Recovery: a subsequent disk write clears the fallback and re-arms alerts for future failures.
    spy.mockRestore();
    expect(safeLocalStorage.setItem('quota-key', 'disk-ok')).toBe(true);
    expect(inMemoryFallbackStorage.has('quota-key')).toBe(false);
    expect(localStorage.getItem('quota-key')).toBe('disk-ok');

    window.removeEventListener('zerobox:storage', listener);
  });

  it('supports custom quotaMessage option for callers like lootPersistence', () => {
    const events: CustomEvent[] = [];
    const listener = (e: Event) => events.push(e as CustomEvent);
    window.addEventListener('zerobox:storage', listener);

    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw quotaError();
    });

    const customMsg = 'Custom quota message';
    expect(safeLocalStorage.setItem('custom-quota-key', 'val', { quotaMessage: customMsg })).toBe(false);
    expect(events).toHaveLength(1);
    expect(events[0].detail.message).toBe(customMsg);

    window.removeEventListener('zerobox:storage', listener);
  });

  it('tryWrite returns false silently without touching inMemoryFallback or emitting alerts', () => {
    const events: Event[] = [];
    const listener = (e: Event) => events.push(e);
    window.addEventListener('zerobox:storage', listener);

    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw quotaError();
    });

    expect(safeLocalStorage.tryWrite('pref-key', '1')).toBe(false);
    expect(inMemoryFallbackStorage.has('pref-key')).toBe(false);
    expect(events).toHaveLength(0);

    window.removeEventListener('zerobox:storage', listener);
  });

  it('blocks setItem, tryWrite, and removeItem while the schema write gate is engaged', () => {
    localStorage.setItem('gated-key', 'before');
    engageSchemaWriteGate('restoring');

    expect(safeLocalStorage.setItem('gated-key', 'after')).toBe(false);
    expect(safeLocalStorage.tryWrite('gated-key', 'after')).toBe(false);
    safeLocalStorage.removeItem('gated-key');

    expect(localStorage.getItem('gated-key')).toBe('before');
    expect(safeLocalStorage.getItem('gated-key')).toBe('before');
  });
});

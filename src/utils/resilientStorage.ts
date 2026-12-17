/**
 * resilientStorage.ts
 * Ironclad IndexedDB-first storage engine for ZeroBox / CTF-Tracker.
 * Provides quota resilience (hundreds of MBs vs localStorage 5MB),
 * automated rotating snapshots (last 3), active beforeunload dirty guard,
 * and navigator.storage.persist() verification.
 */

import { isSchemaWriteGated } from './schemaWriteGate';
import { trackPending } from './idbUtils';

const DB_NAME = 'zerobox_resilient_store_v1';
const DB_VERSION = 1;
const STORE_NAME = 'workspaces';
const SNAPSHOT_STORE = 'snapshots';
const MAX_SNAPSHOTS = 3;
let snapshotSeq = 0;

function isIndexedDbAvailable(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

function openResilientDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (!isIndexedDbAvailable()) {
      resolve(null);
      return;
    }
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
        if (!db.objectStoreNames.contains(SNAPSHOT_STORE)) {
          db.createObjectStore(SNAPSHOT_STORE);
        }
      };

      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          try { db.close(); } catch { /* best-effort close; the connection may already be closed */ }
        };
        resolve(db);
      };

      request.onerror = () => {
        console.warn('[ZeroBox ResilientStore] Error opening IndexedDB:', request.error);
        resolve(null);
      };

      request.onblocked = () => {
        console.warn('[ZeroBox ResilientStore] IndexedDB blocked by another open tab.');
        resolve(null);
      };
    } catch (err) {
      console.warn('[ZeroBox ResilientStore] Synchronous error opening IndexedDB:', err);
      resolve(null);
    }
  });
}

/** Saves issued and not yet settled, so a delete issued later can run after them (see deleteWorkspaceFromIdb). */
const pendingWorkspaceSaves = new Set<Promise<unknown>>();

/**
 * Save workspace state to IndexedDB with automatic rolling snapshot.
 */
export function saveWorkspaceToIdb(key: string, data: unknown): Promise<boolean> {
  return trackPending(pendingWorkspaceSaves, saveWorkspaceToIdbNow(key, data));
}

async function saveWorkspaceToIdbNow(key: string, data: unknown): Promise<boolean> {
  if (isSchemaWriteGated()) return false;
  const db = await openResilientDb();
  if (!db) return false;

  return new Promise<boolean>((resolve) => {
    try {
      const tx = db.transaction([STORE_NAME, SNAPSHOT_STORE], 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const snapStore = tx.objectStore(SNAPSHOT_STORE);

      const serialized = typeof data === 'string' ? data : JSON.stringify(data);
      store.put(serialized, key);

      // Save rolling snapshot scoped per profile key with monotonic sequence so rapid writes never collide
      const stamp = new Date().toISOString();
      snapshotSeq = (snapshotSeq + 1) % 1_000_000;
      const snapshotPrefix = `${key}::`;
      const snapshotKey = `${snapshotPrefix}${stamp}#${String(snapshotSeq).padStart(6, '0')}`;
      snapStore.put(serialized, snapshotKey);

      // Prune snapshots beyond MAX_SNAPSHOTS for this profile prefix only
      const getAllKeysReq = snapStore.getAllKeys();
      getAllKeysReq.onsuccess = () => {
        const keys = (getAllKeysReq.result as unknown[])
          .filter((k): k is string => typeof k === 'string' && k.startsWith(snapshotPrefix))
          .sort();
        if (keys.length > MAX_SNAPSHOTS) {
          const toDelete = keys.slice(0, keys.length - MAX_SNAPSHOTS);
          for (const oldKey of toDelete) {
            snapStore.delete(oldKey);
          }
        }
      };

      tx.oncomplete = () => {
        try { db.close(); } catch { /* best-effort close; the connection may already be closed */ }
        resolve(true);
      };

      tx.onerror = () => {
        console.warn('[ZeroBox ResilientStore] Transaction error:', tx.error);
        try { db.close(); } catch { /* best-effort close; the connection may already be closed */ }
        resolve(false);
      };

      tx.onabort = () => {
        console.warn('[ZeroBox ResilientStore] Transaction aborted (e.g., QuotaExceededError)');
        try { db.close(); } catch { /* best-effort close; the connection may already be closed */ }
        resolve(false);
      };
    } catch (err) {
      console.warn('[ZeroBox ResilientStore] Synchronous write error:', err);
      try { db.close(); } catch { /* best-effort close; the connection may already be closed */ }
      resolve(false);
    }
  });
}

/**
 * Load workspace state from IndexedDB.
 */
export async function loadWorkspaceFromIdb<T = unknown>(key: string): Promise<T | null> {
  const db = await openResilientDb();
  if (!db) return null;

  return new Promise<T | null>((resolve) => {
    try {
      let settled = false;
      const done = (val: T | null) => {
        if (settled) return;
        settled = true;
        try { db.close(); } catch { /* best-effort close; the connection may already be closed */ }
        resolve(val);
      };
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);

      req.onsuccess = () => {
        if (!req.result) {
          done(null);
          return;
        }
        try {
          const parsed = typeof req.result === 'string' ? JSON.parse(req.result) : req.result;
          done(parsed as T);
        } catch {
          done(req.result as T);
        }
      };

      req.onerror = () => {
        console.warn('[ZeroBox ResilientStore] Read error:', req.error);
        done(null);
      };
      tx.onerror = () => {
        console.warn('[ZeroBox ResilientStore] Read transaction error:', tx.error);
        done(null);
      };
      tx.onabort = () => {
        console.warn('[ZeroBox ResilientStore] Read transaction aborted:', tx.error);
        done(null);
      };
    } catch (err) {
      console.warn('[ZeroBox ResilientStore] Synchronous read error:', err);
      try { db.close(); } catch { /* best-effort close; the connection may already be closed */ }
      resolve(null);
    }
  });
}

/**
 * Removes one workspace copy. Runs after every save already issued has settled, so an earlier save cannot land
 * after the delete and bring the copy back. Never throws: a failed delete only warns and resolves false.
 */
export async function deleteWorkspaceFromIdb(key: string): Promise<boolean> {
  await Promise.allSettled([...pendingWorkspaceSaves]);
  if (isSchemaWriteGated()) return false;
  const db = await openResilientDb();
  if (!db) return false;

  const snapPrefix = `${key}::`;
  try {
    const snapKeys = await new Promise<string[]>((resolve) => {
      try {
        const tx = db.transaction(SNAPSHOT_STORE, 'readonly');
        const req = tx.objectStore(SNAPSHOT_STORE).getAllKeys();
        req.onsuccess = () => {
          const all = (req.result as unknown[]) || [];
          resolve(all.filter((k): k is string => typeof k === 'string' && k.startsWith(snapPrefix)));
        };
        req.onerror = () => resolve([]);
        tx.onerror = () => resolve([]);
        tx.onabort = () => resolve([]);
      } catch {
        resolve([]);
      }
    });

    return await new Promise<boolean>((resolve) => {
      let settled = false;
      const done = (ok: boolean) => {
        if (settled) return;
        settled = true;
        try { db.close(); } catch { /* best-effort close; the connection may already be closed */ }
        resolve(ok);
      };
      try {
        const tx = db.transaction([STORE_NAME, SNAPSHOT_STORE], 'readwrite');
        tx.objectStore(STORE_NAME).delete(key);
        const snapStore = tx.objectStore(SNAPSHOT_STORE);
        for (const sk of snapKeys) {
          snapStore.delete(sk);
        }
        tx.oncomplete = () => done(true);
        tx.onerror = () => done(false);
        tx.onabort = () => done(false);
      } catch {
        done(false);
      }
    });
  } catch {
    try { db.close(); } catch { /* best-effort close; the connection may already be closed */ }
    return false;
  }
}

/**
 * Request durable non-evictable persistent storage mode.
 */
export async function ensurePersistence(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) {
    return false;
  }
  try {
    const isPersisted = await navigator.storage.persisted();
    if (isPersisted) return true;
    return await navigator.storage.persist();
  } catch (err) {
    console.warn('[ZeroBox ResilientStore] Could not request persistence:', err);
    return false;
  }
}

/**
 * Binds active beforeunload guard to prevent accidental tab closure with unexported work.
 */
export function bindExportGuard(getDirtyCount: () => number): () => void {
  if (typeof window === 'undefined') return () => {};

  const handleBeforeUnload = (e: BeforeUnloadEvent) => {
    if (getDirtyCount() > 0) {
      e.preventDefault();
      e.returnValue = 'You have unexported changes in your operational workspace. Make sure to export a backup!';
      return e.returnValue;
    }
  };

  window.addEventListener('beforeunload', handleBeforeUnload);
  return () => {
    window.removeEventListener('beforeunload', handleBeforeUnload);
  };
}

// ---------------------------------------------------------------------------
// Raw records in the workspaces store (no rolling snapshot side effect).
// Used for pre-migration backups: `premigration_{from}_{timestamp}` keys.
// ---------------------------------------------------------------------------

function runRawRequest<T>(
  mode: IDBTransactionMode,
  op: (store: IDBObjectStore) => IDBRequest | void,
  pick: (req: IDBRequest | void) => T,
  fallback: T
): Promise<T> {
  return openResilientDb().then(
    (db) =>
      new Promise<T>((resolve) => {
        if (!db) {
          resolve(fallback);
          return;
        }
        try {
          const tx = db.transaction(STORE_NAME, mode);
          const req = op(tx.objectStore(STORE_NAME));
          tx.oncomplete = () => {
            try { db.close(); } catch { /* best-effort close; the connection may already be closed */ }
            resolve(pick(req));
          };
          tx.onerror = () => {
            console.warn('[ZeroBox ResilientStore] Raw record transaction error:', tx.error);
            try { db.close(); } catch { /* best-effort close; the connection may already be closed */ }
            resolve(fallback);
          };
          tx.onabort = () => {
            console.warn('[ZeroBox ResilientStore] Raw record transaction aborted:', tx.error);
            try { db.close(); } catch { /* best-effort close; the connection may already be closed */ }
            resolve(fallback);
          };
        } catch (err) {
          console.warn('[ZeroBox ResilientStore] Raw record error:', err);
          try { db.close(); } catch { /* best-effort close; the connection may already be closed */ }
          resolve(fallback);
        }
      })
  );
}

/** Write a raw string record; resolves true only once the transaction has committed. */
export function putResilientRecord(key: string, value: string): Promise<boolean> {
  if (isSchemaWriteGated()) return Promise.resolve(false);
  return runRawRequest('readwrite', (store) => { store.put(value, key); }, () => true, false);
}

export function getResilientRecord(key: string): Promise<string | null> {
  return runRawRequest(
    'readonly',
    (store) => store.get(key),
    (req) => {
      const v = req ? (req as IDBRequest).result : null;
      return typeof v === 'string' ? v : null;
    },
    null
  );
}

export function listResilientRecordKeys(prefix: string): Promise<string[]> {
  return runRawRequest(
    'readonly',
    (store) => store.getAllKeys(),
    (req) => ((req ? (req as IDBRequest).result : []) as IDBValidKey[])
      .filter((k): k is string => typeof k === 'string' && k.startsWith(prefix)),
    [] as string[]
  );
}

export function deleteResilientRecord(key: string): Promise<boolean> {
  if (isSchemaWriteGated()) return Promise.resolve(false);
  return runRawRequest('readwrite', (store) => { store.delete(key); }, () => true, false);
}

const WORKSPACE_KEY_PREFIX = 'zb:workspace:';

/**
 * Deletes every cached `zb:workspace:*` copy in IndexedDB while restoring a snapshot.
 * Deliberately NOT write-gated: the restoring tab has engaged the `'restoring'` gate on itself,
 * and stale workspace copies left in IndexedDB would otherwise overwrite the restored `localStorage`
 * strings via `restoreFromResilientCopy()` on reload. Nothing outside snapshot restore may call this.
 */
export async function clearWorkspacesForRestore(): Promise<boolean> {
  if (pendingWorkspaceSaves.size > 0) {
    await Promise.allSettled(Array.from(pendingWorkspaceSaves));
  }
  const db = await openResilientDb();
  if (!db) return false;
  return new Promise<boolean>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const keysReq = store.getAllKeys();
      keysReq.onsuccess = () => {
        const keys = (keysReq.result as IDBValidKey[]).filter(
          (k): k is string => typeof k === 'string' && k.startsWith(WORKSPACE_KEY_PREFIX)
        );
        for (const k of keys) store.delete(k);
      };
      tx.oncomplete = () => {
        try { db.close(); } catch { /* best-effort close; the connection may already be closed */ }
        resolve(true);
      };
      tx.onerror = () => {
        console.warn('[ZeroBox ResilientStore] Restore workspace clear error:', tx.error);
        try { db.close(); } catch { /* best-effort close; the connection may already be closed */ }
        resolve(false);
      };
      tx.onabort = () => {
        console.warn('[ZeroBox ResilientStore] Restore workspace clear aborted:', tx.error);
        try { db.close(); } catch { /* best-effort close; the connection may already be closed */ }
        resolve(false);
      };
    } catch (err) {
      console.warn('[ZeroBox ResilientStore] Restore workspace clear failed:', err);
      try { db.close(); } catch { /* best-effort close; the connection may already be closed */ }
      resolve(false);
    }
  });
}

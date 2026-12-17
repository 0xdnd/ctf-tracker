/**
 * preMigrationGate.ts
 * Boot-time cross-tab restore lock gate and synchronous pre-migration snapshot capture.
 * Heavy snapshot listing, restore/rollback, and exclusive sync-write orchestration live in
 * `preMigrationBackup.ts` so they stay out of the main entry chunk until backup/sync UI opens.
 */
import {
  putResilientRecord,
  getResilientRecord,
  listResilientRecordKeys,
  deleteResilientRecord,
} from '../utils/resilientStorage';
import {
  SCHEMA_VERSION,
  RESTORE_IN_PROGRESS_KEY,
  RESTORE_LOCK_STALE_MS,
  isSchemaWriteGated,
  engageSchemaWriteGate,
  releaseRestoreWriteGate,
  onSchemaWriteGateEngaged,
  parseRestoreLock,
  isStaleRestoreLock,
  ignoreRestoreLockToken,
} from '../utils/schemaWriteGate';
import { syncChannel } from '../utils/crossTabChannel';
import { toast, useToastStore } from './useToastStore';

export const PREMIGRATION_PREFIX = 'premigration_';
export const PRESYNC_PREFIX = 'presync_';
export const PRERESTORE_PREFIX = 'prerestore_';
export const MAX_PREMIGRATION_BACKUPS = 2;
export const MAX_PRESYNC_BACKUPS = 3;
export const MAX_PRERESTORE_BACKUPS = 1;

export type SnapshotReason = 'migration' | 'pre-sync';

/** Every localStorage key the tracker's data lives in (persist blob, profiles, isolated customs, goals). */
export const PERSIST_STORE_KEY = 'zerobox-tactical-store';
const EXACT_KEYS = new Set([
  PERSIST_STORE_KEY,
  'specter_ctf_store_v2',
  'zerobox_custom_machines_v1',
  'zerobox-goals-v1', // useGoalsStore (GOALS_STORAGE_KEY)
  'zerobox_exam_state_v1', // useExamStore (EXAM_STORAGE_KEY)
]);
const KEY_PREFIXES = ['zerobox_operator_profile_', 'specter_ctf_profile_', 'zerobox_custom_machines_v1_'];

export const isBackedUpStorageKey = (key: string): boolean =>
  EXACT_KEYS.has(key) || KEY_PREFIXES.some((p) => key.startsWith(p));

/** A sync merge also rewrites loot, the attack graph and the sync baselines, so its snapshot covers them too. */
const SYNC_EXTRA_EXACT_KEYS = new Set(['zerobox-attack-graph-state']);
const SYNC_EXTRA_PREFIXES = ['zerobox_loot_v2_', 'zerobox_graph_state_', 'zerobox_sync_state_v1_'];

export const isPreSyncStorageKey = (key: string): boolean =>
  isBackedUpStorageKey(key) || SYNC_EXTRA_EXACT_KEYS.has(key) || SYNC_EXTRA_PREFIXES.some((p) => key.startsWith(p));

export interface PreMigrationBackupRecord {
  format: 1;
  key: string;
  fromVersion: number;
  toVersion: number;
  createdAt: string;
  hash: string;
  /** Missing on records written before reasons existed: those are 'migration'. */
  reason?: SnapshotReason;
  entries: Record<string, string>;
  /**
   * Pre-sync only: the merged profile's IndexedDB deep record (writeups / quick notes that a full
   * localStorage pruned out of the profile, plus custom notes), JSON. Restore writes it back verbatim.
   */
  deep?: { profileId: string; payload: string };
}

export interface PreMigrationBackupSummary {
  key: string;
  fromVersion: number;
  toVersion: number;
  createdAt: string;
  keyCount: number;
  bytes: number;
  reason?: SnapshotReason;
}

export type BackupOutcome = 'saved' | 'duplicate' | 'empty' | 'skipped' | 'failed';

/** Synchronous capture of the raw strings (must run before anything overwrites them). */
export function captureRawStorage(include: (key: string) => boolean = isBackedUpStorageKey): Record<string, string> {
  const entries: Record<string, string> = {};
  if (typeof window === 'undefined') return entries;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && include(k)) {
        const v = localStorage.getItem(k);
        if (v !== null) entries[k] = v;
      }
    }
  } catch { /* storage unavailable; return whatever entries were read */ }
  return entries;
}

/** cyrb53 over the sorted entries: fast, synchronous, good enough for dedupe (not security). */
export function hashEntries(entries: Record<string, string>): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  const feed = (str: string) => {
    for (let i = 0; i < str.length; i++) {
      const ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
  };
  for (const k of Object.keys(entries).sort()) {
    feed(k);
    feed('\u0000');
    feed(entries[k]);
    feed('\u0001');
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

const timestampOf = (key: string): number => {
  const n = Number(key.slice(key.lastIndexOf('_') + 1));
  return Number.isFinite(n) ? n : 0;
};

export const newestFirst = (keys: string[]) => [...keys].sort((a, b) => timestampOf(b) - timestampOf(a));

export function parseRecord(raw: string | null): PreMigrationBackupRecord | null {
  if (!raw) return null;
  try {
    const rec = JSON.parse(raw);
    if (!rec || rec.format !== 1 || !rec.entries || typeof rec.entries !== 'object') return null;
    if (rec.deep !== undefined && (typeof rec.deep?.profileId !== 'string' || typeof rec.deep?.payload !== 'string')) {
      delete rec.deep;
    }
    for (const v of Object.values(rec.entries)) if (typeof v !== 'string') return null;
    return rec as PreMigrationBackupRecord;
  } catch {
    return null;
  }
}

/** Write a record, then prune the oldest beyond `keep`. Writing first means a failed prune never loses the newest. */
export async function persistRecord(
  prefix: string,
  rec: PreMigrationBackupRecord,
  keep: number,
  pinOldest = true
): Promise<BackupOutcome> {
  const existing = await listResilientRecordKeys(prefix);
  for (const k of existing) {
    const other = parseRecord(await getResilientRecord(k));
    if (other && other.hash === rec.hash) return 'duplicate';
  }
  const ok = await putResilientRecord(rec.key, JSON.stringify(rec));
  if (!ok) return 'failed';
  const all = newestFirst(Array.from(new Set([...existing, rec.key])));
  // With room for 2+, the oldest record is pinned: it is the genuine pre-update copy. Only the newer ones rotate,
  // so an old tab that keeps writing v2 blobs (re-triggering migrate) can never push the original out.
  const retained = new Set(
    pinOldest && keep >= 2 ? [...all.slice(0, keep - 1), all[all.length - 1]] : all.slice(0, keep)
  );
  for (const old of all) if (!retained.has(old)) await deleteResilientRecord(old);
  return 'saved';
}

export function buildRecord(
  prefix: string,
  fromVersion: number,
  entries: Record<string, string>,
  now: number,
  reason?: SnapshotReason,
  deep?: { profileId: string; payload: string }
): PreMigrationBackupRecord {
  return {
    format: 1,
    key: `${prefix}${fromVersion}_${now}`,
    fromVersion,
    toVersion: SCHEMA_VERSION,
    createdAt: new Date(now).toISOString(),
    hash: hashEntries(deep ? { ...entries, [`\u0000deep:${deep.profileId}`]: deep.payload } : entries),
    ...(reason ? { reason } : {}),
    entries,
    ...(deep ? { deep } : {}),
  };
}

let lastBackup: Promise<BackupOutcome> = Promise.resolve('skipped');

/** Settles when the most recent takePreMigrationBackup has finished writing (tests, UI). */
export const whenPreMigrationBackupSettled = (): Promise<BackupOutcome> => lastBackup;

/**
 * Capture synchronously (call before the migrated state is written back), then persist to IndexedDB in the
 * background. A failed write is surfaced to the user, never swallowed.
 */
export function takePreMigrationBackup(fromVersion: number): Promise<BackupOutcome> {
  if (typeof window === 'undefined' || isSchemaWriteGated()) {
    lastBackup = Promise.resolve('skipped');
    return lastBackup;
  }
  const entries = captureRawStorage();
  if (Object.keys(entries).length === 0) {
    lastBackup = Promise.resolve('empty');
    return lastBackup;
  }
  const rec = buildRecord(PREMIGRATION_PREFIX, fromVersion, entries, Date.now());
  lastBackup = persistRecord(PREMIGRATION_PREFIX, rec, MAX_PREMIGRATION_BACKUPS)
    .catch(() => 'failed' as const)
    .then((outcome) => {
      if (outcome === 'failed') {
        console.warn('[ZeroBox] Pre-update snapshot could not be written to IndexedDB.');
        toast.warning(
          'ZeroBox updated its data format but could not save a pre-update snapshot. Export a backup now to be safe.',
          'Snapshot not saved'
        );
      }
      return outcome;
    });
  return lastBackup;
}

/** How long the restoring tab waits after announcing the lock, so saves already in flight elsewhere land first. */
export const RESTORE_SETTLE_MS = 300;
export const RESTORE_FOLLOWER_TOAST_MESSAGE = 'Restoring a snapshot in another tab…';
export const SYNC_FOLLOWER_TOAST_MESSAGE = 'Merging a sync file in another tab…';

export type RestoreBroadcastType = 'RESTORING' | 'RESTORED' | 'RESTORE_ABORTED';

let restoreInFlight = false; // this tab is the one restoring
let following = false; // another tab is restoring: this tab is gated and waits to reload
let reloadRequested = false;
let followerTimer: ReturnType<typeof setTimeout> | null = null;
const releaseListeners = new Set<() => void>();

const defaultReload = () => window.location.reload();
let reloadPage: () => void = defaultReload;

/** Test seam: replace the page reload (jsdom cannot navigate). Pass null for the default. */
export function setRestoreReloadHandler(fn: (() => void) | null): void {
  reloadPage = fn ?? defaultReload;
}

export const getRestoreReloadHandler = (): (() => void) => reloadPage;

/** Runs after an aborted restore in another tab released this tab's gate (useCtfStore re-flushes). */
export function onRestoreLockReleased(cb: () => void): () => void {
  releaseListeners.add(cb);
  return () => releaseListeners.delete(cb);
}

export const isRestoreInFlight = (): boolean => restoreInFlight;
export const setRestoreInFlight = (val: boolean): void => {
  restoreInFlight = val;
};
export const isRestoreFollower = (): boolean => following;

export const postRestoreMessage = (type: RestoreBroadcastType, token: string, kind?: 'sync') => {
  try {
    syncChannel?.postMessage({ type, token, timestamp: Date.now(), ...(kind ? { kind } : {}) });
  } catch { /* channel closed or unavailable; cross-tab notification is best-effort */ }
};

const readRawLock = (): string | null => {
  try {
    return localStorage.getItem(RESTORE_IN_PROGRESS_KEY);
  } catch {
    return null;
  }
};

export const clearLock = () => {
  try {
    localStorage.removeItem(RESTORE_IN_PROGRESS_KEY);
  } catch { /* storage unavailable; nothing to clear */ }
};

const STALE_LOCK_WARNING = '[ZeroBox] Cleared a stale restore lock (older than 60 s) left by a tab that closed mid-restore.';

function reloadOnce() {
  if (reloadRequested) return;
  reloadRequested = true;
  if (followerTimer) {
    clearTimeout(followerTimer);
    followerTimer = null;
  }
  reloadPage();
}

/** Safety net in case the clear event and RESTORED never arrive: never stay gated past a stale lock. */
function scheduleFollowerCheck() {
  if (followerTimer) clearTimeout(followerTimer);
  const lock = parseRestoreLock(readRawLock());
  const wait = lock ? Math.max(0, lock.ts + RESTORE_LOCK_STALE_MS - Date.now()) + 500 : RESTORE_LOCK_STALE_MS;
  followerTimer = setTimeout(() => {
    followerTimer = null;
    if (!following) return;
    const current = parseRestoreLock(readRawLock());
    if (current?.aborted) {
      releaseFollower();
      return;
    }
    if (current && !isStaleRestoreLock(current)) {
      scheduleFollowerCheck();
      return;
    }
    if (current) {
      console.warn(STALE_LOCK_WARNING);
      clearLock();
    }
    reloadOnce();
  }, wait);
}

// Set by a channel message that announced a sync merge (the lock may not be readable yet).
let announcedSync = false;

function enterFollowerMode() {
  if (following || restoreInFlight) return;
  following = true;
  const isSync = announcedSync || parseRestoreLock(readRawLock())?.kind === 'sync';
  console.warn(
    isSync
      ? '[ZeroBox] Another tab is merging a sync file; this tab stops writing and reloads when it finishes.'
      : '[ZeroBox] Another tab is restoring a snapshot; this tab stops writing and reloads when it finishes.'
  );
  useToastStore.getState().addToast({
    type: 'info',
    title: isSync ? 'Sync merge in progress' : 'Restore in progress',
    message: isSync ? SYNC_FOLLOWER_TOAST_MESSAGE : RESTORE_FOLLOWER_TOAST_MESSAGE,
    durationMs: 0, // sticky until the reload
  });
  scheduleFollowerCheck();
}

function releaseFollower() {
  if (!following) return;
  following = false;
  if (followerTimer) {
    clearTimeout(followerTimer);
    followerTimer = null;
  }
  releaseRestoreWriteGate();
  const toasts = useToastStore.getState();
  announcedSync = false;
  for (const t of toasts.toasts) {
    if (t.message === RESTORE_FOLLOWER_TOAST_MESSAGE || t.message === SYNC_FOLLOWER_TOAST_MESSAGE) toasts.removeToast(t.id);
  }
  releaseListeners.forEach((cb) => {
    try {
      cb();
    } catch { /* a throwing release listener must not block the remaining listeners */ }
  });
}

// Every way of learning about a foreign restore (event, message, boot check, synchronous lock check in
// isSchemaWriteGated) funnels through engageSchemaWriteGate('restoring'); the restoring tab itself is excluded.
onSchemaWriteGateEngaged((reason) => {
  if (reason === 'restoring' && !restoreInFlight) enterFollowerMode();
});

/** Boot check, before hydration: a fresh lock gates this tab; a stale, aborted or corrupt one is cleared. */
export function initRestoreLockGate(): void {
  if (typeof window === 'undefined') return;
  const raw = readRawLock();
  if (raw === null) return;
  const lock = parseRestoreLock(raw);
  if (lock && !lock.aborted && !isStaleRestoreLock(lock)) {
    engageSchemaWriteGate('restoring');
    return;
  }
  if (!lock?.aborted) console.warn(STALE_LOCK_WARNING);
  clearLock();
}

/** `storage` event hook (another tab set or cleared the lock). Returns true when the event was the lock key. */
export function handleRestoreLockStorageEvent(key: string | null, newValue: string | null): boolean {
  if (key !== RESTORE_IN_PROGRESS_KEY) return false;
  if (restoreInFlight) return true;
  if (newValue === null) {
    if (following) reloadOnce();
    return true;
  }
  const lock = parseRestoreLock(newValue);
  if (!lock) return true;
  if (lock.aborted) {
    ignoreRestoreLockToken(lock.token);
    releaseFollower();
  } else if (!isStaleRestoreLock(lock)) {
    engageSchemaWriteGate('restoring');
  }
  return true;
}

/** Sync-channel hook. Returns true when the message belonged to the restore protocol. */
export function handleRestoreBroadcast(data: unknown): boolean {
  const msg = (data && typeof data === 'object' ? data : {}) as { type?: unknown; token?: unknown };
  if (msg.type !== 'RESTORING' && msg.type !== 'RESTORED' && msg.type !== 'RESTORE_ABORTED') return false;
  if (restoreInFlight) return true;
  if (msg.type === 'RESTORING') {
    if ((msg as { kind?: unknown }).kind === 'sync') announcedSync = true;
    engageSchemaWriteGate('restoring');
  } else if (msg.type === 'RESTORED') {
    // Even a tab that missed RESTORING must not flush its stale state on the way out.
    engageSchemaWriteGate('restoring');
    reloadOnce();
  } else {
    if (typeof msg.token === 'string') ignoreRestoreLockToken(msg.token);
    releaseFollower();
  }
  return true;
}

/**
 * preMigrationBackup.ts
 * Heavy snapshot listing, cross-tab restore/rollback, pre-sync snapshots, and exclusive sync-write
 * orchestration. Boot-time lock gating and migration capture live in `./preMigrationGate` so this
 * module stays out of the initial entry chunk until backup/sync flows are invoked.
 */
import {
  getResilientRecord,
  listResilientRecordKeys,
  clearWorkspacesForRestore,
} from '../utils/resilientStorage';
import {
  SCHEMA_VERSION,
  RESTORE_IN_PROGRESS_KEY,
  isSchemaWriteGated,
  engageSchemaWriteGate,
  releaseRestoreWriteGate,
  ignoreRestoreLockToken,
} from '../utils/schemaWriteGate';
import {
  loadDeepProfileData,
  restoreDeepProfileData,
  clearDeepProfileDataForRestore,
  type DeepProfilePayload,
} from '../utils/indexedDbDeepStorage';
import { toast } from './useToastStore';
import {
  PREMIGRATION_PREFIX,
  PRESYNC_PREFIX,
  PRERESTORE_PREFIX,
  MAX_PRESYNC_BACKUPS,
  MAX_PRERESTORE_BACKUPS,
  RESTORE_SETTLE_MS,
  isBackedUpStorageKey,
  isPreSyncStorageKey,
  captureRawStorage,
  newestFirst,
  parseRecord,
  persistRecord,
  buildRecord,
  isRestoreInFlight,
  setRestoreInFlight,
  isRestoreFollower,
  getRestoreReloadHandler,
  postRestoreMessage,
  clearLock,
  type BackupOutcome,
  type PreMigrationBackupSummary,
} from './preMigrationGate';

export {
  PREMIGRATION_PREFIX,
  PRESYNC_PREFIX,
  PRERESTORE_PREFIX,
  MAX_PREMIGRATION_BACKUPS,
  MAX_PRESYNC_BACKUPS,
  PERSIST_STORE_KEY,
  RESTORE_SETTLE_MS,
  RESTORE_FOLLOWER_TOAST_MESSAGE,
  SYNC_FOLLOWER_TOAST_MESSAGE,
  isBackedUpStorageKey,
  isPreSyncStorageKey,
  captureRawStorage,
  hashEntries,
  whenPreMigrationBackupSettled,
  takePreMigrationBackup,
  setRestoreReloadHandler,
  onRestoreLockReleased,
  isRestoreInFlight,
  isRestoreFollower,
  initRestoreLockGate,
  handleRestoreLockStorageEvent,
  handleRestoreBroadcast,
} from './preMigrationGate';
export type {
  SnapshotReason,
  PreMigrationBackupRecord,
  PreMigrationBackupSummary,
  BackupOutcome,
  RestoreBroadcastType,
} from './preMigrationGate';

/** The profile's deep record as a snapshot field (undefined when there is none). */
async function captureDeep(profileId: string): Promise<{ profileId: string; payload: string } | undefined> {
  try {
    const payload = await loadDeepProfileData(profileId);
    return payload ? { profileId, payload: JSON.stringify(payload) } : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Snapshot (reason 'pre-sync') taken right before a sync merge writes anything. Unlike the migration snapshot
 * it is awaited: the caller must not write on 'failed' or 'skipped'. 'empty' means there is no stored data at
 * all, so there is nothing a merge could overwrite. It covers the localStorage keys a merge rewrites and the
 * merged profile's IndexedDB deep record. Vault notes (IndexedDB) are not captured: a merge only ever adds
 * to the vault, never changes or removes a note there. No toast here; the merge reports failures itself.
 */
export async function takePreSyncSnapshot(profileId?: string): Promise<BackupOutcome> {
  if (typeof window === 'undefined' || isSchemaWriteGated()) return 'skipped';
  const entries = captureRawStorage(isPreSyncStorageKey);
  const deep = profileId ? await captureDeep(profileId) : undefined;
  if (Object.keys(entries).length === 0 && !deep) return 'empty';
  const rec = buildRecord(PRESYNC_PREFIX, SCHEMA_VERSION, entries, Date.now(), 'pre-sync', deep);
  return persistRecord(PRESYNC_PREFIX, rec, MAX_PRESYNC_BACKUPS, false).catch(() => 'failed' as const);
}

const isSnapshotKey = (key: string) => key.startsWith(PREMIGRATION_PREFIX) || key.startsWith(PRESYNC_PREFIX);

/** Every restorable snapshot (pre-update and pre-sync), newest first, each labelled with its reason. */
export async function listPreMigrationBackups(): Promise<PreMigrationBackupSummary[]> {
  const keys = newestFirst([
    ...(await listResilientRecordKeys(PREMIGRATION_PREFIX)),
    ...(await listResilientRecordKeys(PRESYNC_PREFIX)),
  ]);
  const out: PreMigrationBackupSummary[] = [];
  for (const key of keys) {
    const raw = await getResilientRecord(key);
    const rec = parseRecord(raw);
    if (!rec) continue;
    const reason = rec.reason ?? (key.startsWith(PRESYNC_PREFIX) ? 'pre-sync' : 'migration');
    out.push({
      key: typeof rec.key === 'string' && rec.key.length > 0 ? rec.key : key,
      fromVersion: rec.fromVersion,
      toVersion: rec.toVersion,
      createdAt: rec.createdAt,
      keyCount: Object.keys(rec.entries).length + (rec.deep ? 1 : 0),
      bytes: raw ? raw.length : 0,
      reason,
    });
  }
  return out;
}

const newRestoreToken = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

/**
 * Write a snapshot's exact raw strings back and reload. Before touching anything, the current strings are
 * saved as a `prerestore_` record (restore aborts if that safety copy cannot be written). Then this tab gates
 * itself and takes the cross-tab restore lock so no tab (this one included) can flush stale state over the
 * restored data, waits `settleMs` for saves already in flight elsewhere, and writes. Keys created after the
 * snapshot are left in place (nothing is deleted). A failed write is rolled back and the lock released.
 * The promise does not depend on any component: closing the UI mid-restore is harmless.
 */
export async function restorePreMigrationBackup(
  key: string,
  options: { reload?: () => void; settleMs?: number } = {}
): Promise<boolean> {
  if (typeof window === 'undefined' || isRestoreInFlight()) return false;
  if (isSchemaWriteGated()) {
    toast.error(
      isRestoreFollower()
        ? 'Another tab is restoring a snapshot. Wait for it to finish.'
        : 'Writes are blocked in this tab. Reload ZeroBox first, then restore.',
      'Restore blocked'
    );
    return false;
  }
  setRestoreInFlight(true);
  let restored = false;
  try {
    restored = await runRestore(key, options);
    return restored;
  } finally {
    // After a successful restore the tab is reloading: stay the restoring tab (never become a follower).
    if (!restored) setRestoreInFlight(false);
  }
}

async function runRestore(key: string, options: { reload?: () => void; settleMs?: number }): Promise<boolean> {
  const rec = isSnapshotKey(key) ? parseRecord(await getResilientRecord(key)) : null;
  if (!rec) {
    toast.error('That pre-update snapshot could not be read.', 'Restore failed');
    return false;
  }

  // A pre-sync snapshot also carries loot/graph keys: the safety copy and the rollback must cover them as well.
  const include = rec.reason === 'pre-sync' || key.startsWith(PRESYNC_PREFIX) ? isPreSyncStorageKey : isBackedUpStorageKey;
  const current = captureRawStorage(include);
  const currentDeep = rec.deep ? await captureDeep(rec.deep.profileId) : undefined;
  if (Object.keys(current).length > 0 || currentDeep) {
    const safety = buildRecord(PRERESTORE_PREFIX, SCHEMA_VERSION, current, Date.now(), undefined, currentDeep);
    const outcome = await persistRecord(PRERESTORE_PREFIX, safety, MAX_PRERESTORE_BACKUPS).catch(() => 'failed' as const);
    if (outcome === 'failed') {
      toast.error('Could not save a safety copy of your current data, so nothing was restored. Export a backup first.', 'Restore aborted');
      return false;
    }
  }

  // 1. Stop every writer: this tab first, then the others (lock + channel).
  engageSchemaWriteGate('restoring');
  const token = newRestoreToken();
  try {
    localStorage.setItem(RESTORE_IN_PROGRESS_KEY, JSON.stringify({ ts: Date.now(), token }));
  } catch (err) {
    console.warn('[ZeroBox] Could not write the cross-tab restore lock; relying on the sync channel.', err);
  }
  postRestoreMessage('RESTORING', token);

  // 2. Let saves other tabs already started land before we overwrite them.
  await new Promise((resolve) => setTimeout(resolve, options.settleMs ?? RESTORE_SETTLE_MS));

  // 3. Write. The rollback copy is taken now so it includes anything that landed during the settle window.
  // Keys inside `include` that were created AFTER the snapshot (e.g. post-sync graph/loot/sync baselines)
  // are removed so rollback never leaves stale post-sync keys behind, and restored on failure.
  const rollback = captureRawStorage(include);
  const written: string[] = [];
  const removed: string[] = [];
  try {
    for (const [k, v] of Object.entries(rec.entries)) {
      localStorage.setItem(k, v);
      written.push(k);
    }
    for (const k of Object.keys(rollback)) {
      if (!(k in rec.entries)) {
        localStorage.removeItem(k);
        removed.push(k);
      }
    }
  } catch (err) {
    for (const k of written) {
      try {
        if (k in rollback) localStorage.setItem(k, rollback[k]);
        else localStorage.removeItem(k);
      } catch { /* best-effort rollback of a single key; keep restoring the rest */ }
    }
    for (const k of removed) {
      try {
        if (k in rollback) localStorage.setItem(k, rollback[k]);
      } catch { /* best-effort rollback of a single key; keep restoring the rest */ }
    }
    try {
      localStorage.setItem(RESTORE_IN_PROGRESS_KEY, JSON.stringify({ ts: Date.now(), token, aborted: true }));
    } catch { /* best-effort abort marker; other tabs also learn of the abort via the broadcast below */ }
    postRestoreMessage('RESTORE_ABORTED', token);
    clearLock();
    releaseRestoreWriteGate();
    console.error('[ZeroBox] Pre-update snapshot restore failed and was rolled back:', err);
    toast.error('Restoring the snapshot failed (storage full?). Your current data was kept.', 'Restore failed');
    return false;
  }

  // 3a. Clear every cached `zb:workspace:*` IndexedDB copy via the ungated restore helper so
  // `restoreFromResilientCopy()` on reload cannot overwrite the restored localStorage strings
  // with a newer pre-restore workspace snapshot (for this or any other profile).
  await clearWorkspacesForRestore().catch(() => false);

  // 3b. Pre-sync snapshots also carry the profile's IndexedDB deep record (writeups pruned out of a full
  // localStorage). If no deep record existed pre-sync, clear any post-sync deep writeups for restored profiles.
  if (rec.deep) {
    let ok = false;
    try {
      ok = await restoreDeepProfileData(rec.deep.profileId, JSON.parse(rec.deep.payload) as DeepProfilePayload);
    } catch {
      ok = false;
    }
    if (!ok) {
      console.warn('[ZeroBox] Snapshot restore: the IndexedDB writeup copy could not be written back.');
      toast.warning(
        'Your tracker data was restored, but writeups kept only in IndexedDB could not be written back. A safety copy of the previous state is kept.',
        'Writeups not restored'
      );
    }
  } else if (rec.reason === 'pre-sync' || key.startsWith(PRESYNC_PREFIX)) {
    const profileIds = new Set<string>();
    for (const k of [...Object.keys(rec.entries), ...Object.keys(rollback)]) {
      if (k.startsWith('zerobox_operator_profile_')) {
        profileIds.add(k.slice('zerobox_operator_profile_'.length));
      }
    }
    if (profileIds.size === 0) profileIds.add('guest');
    for (const pid of profileIds) {
      await clearDeepProfileDataForRestore(pid).catch(() => false);
    }
  }

  // 4. Done: release the other tabs into a reload, then reload this one.
  clearLock();
  postRestoreMessage('RESTORED', token);
  (options.reload ?? getRestoreReloadHandler())();
  return true;
}

export type ExclusiveWriteResult<T> = { ok: true; value: T } | { ok: false; reason: 'gated' };

/**
 * Runs `apply` while every other tab is held off, using the restore-lock protocol: take the
 * `zerobox_restore_in_progress` lock (kind 'sync') and post RESTORING, wait `settleMs` for saves already in
 * flight elsewhere to land, run `apply`, then clear the lock and post RESTORED so the other tabs reload onto
 * the merged data. This tab ignores its own lock token, so its own writes go through. If `apply` throws, the
 * lock is marked aborted and RESTORE_ABORTED releases the other tabs (they re-flush what they held back).
 * Refuses (no lock taken, nothing run) while this tab is gated, a restore/merge runs here, or another tab
 * holds a live lock.
 */
export async function runExclusiveSyncWrite<T>(
  apply: () => Promise<T>,
  options: { settleMs?: number } = {}
): Promise<ExclusiveWriteResult<T>> {
  if (typeof window === 'undefined' || isRestoreInFlight() || isSchemaWriteGated()) return { ok: false, reason: 'gated' };
  setRestoreInFlight(true);
  const token = newRestoreToken();
  ignoreRestoreLockToken(token);
  try {
    try {
      localStorage.setItem(RESTORE_IN_PROGRESS_KEY, JSON.stringify({ ts: Date.now(), token, kind: 'sync' }));
    } catch (err) {
      console.warn('[ZeroBox] Could not write the cross-tab restore lock; relying on the sync channel.', err);
    }
    postRestoreMessage('RESTORING', token, 'sync');
    await new Promise((resolve) => setTimeout(resolve, options.settleMs ?? RESTORE_SETTLE_MS));
    let value: T;
    try {
      value = await apply();
    } catch (err) {
      try {
        localStorage.setItem(RESTORE_IN_PROGRESS_KEY, JSON.stringify({ ts: Date.now(), token, aborted: true, kind: 'sync' }));
      } catch { /* best-effort abort marker; other tabs also learn of the abort via the broadcast below */ }
      postRestoreMessage('RESTORE_ABORTED', token, 'sync');
      clearLock();
      throw err;
    }
    clearLock();
    postRestoreMessage('RESTORED', token, 'sync');
    return { ok: true, value };
  } finally {
    setRestoreInFlight(false);
  }
}

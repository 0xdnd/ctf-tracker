// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { installFakeIndexedDb, type FakeIndexedDb } from '../test/exam/fakeIndexedDb';
import { loadWorkspaceFromIdb, saveWorkspaceToIdb } from './resilientStorage';

describe('resilientStorage profile-scoped rolling snapshots', () => {
  let fake: FakeIndexedDb;

  beforeEach(() => {
    fake = installFakeIndexedDb({ drainQueuedRequests: true });
  });

  afterEach(() => {
    fake.uninstall();
  });

  it('prunes rolling snapshots strictly per profile prefix without deleting other profiles snapshots', async () => {
    // Save 2 snapshots for profile B first
    await saveWorkspaceToIdb('profileB', { name: 'B-1' });
    await saveWorkspaceToIdb('profileB', { name: 'B-2' });

    // Save 5 snapshots for profile A (exceeds MAX_SNAPSHOTS = 3)
    for (let i = 1; i <= 5; i++) {
      await saveWorkspaceToIdb('profileA', { name: `A-${i}` });
    }

    const keys = Array.from(fake.records.keys());
    const snapA = keys.filter((k) => k.startsWith('profileA::')).sort();
    const snapB = keys.filter((k) => k.startsWith('profileB::')).sort();

    expect(snapA).toHaveLength(3);
    expect(snapB).toHaveLength(2);
    expect(JSON.parse(fake.records.get(snapA[2]) as string)).toEqual({ name: 'A-5' });
    expect(JSON.parse(fake.records.get(snapB[0]) as string)).toEqual({ name: 'B-1' });

    expect(await loadWorkspaceFromIdb('profileA')).toEqual({ name: 'A-5' });
    expect(await loadWorkspaceFromIdb('profileB')).toEqual({ name: 'B-2' });
  });
});

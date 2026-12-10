import { describe, it, expect } from 'vitest';
import { generateApplicablePhases } from '../../data/methodologyFramework';
import type { Machine } from '../../types';

const machineWith = (os: Machine['os']) => ({ id: 'm', name: 'M', os }) as unknown as Machine;

const idsOf = (machine: Machine, ports: number[]) =>
  new Set(
    generateApplicablePhases(machine, ports).flatMap((p) => p.subcategories.flatMap((s) => s.items.map((i) => i.id)))
  );

describe('generateApplicablePhases item-level branches', () => {
  const BRANCHED_UNIVERSAL_ITEMS = {
    web: ['p03-web-auth-session', 'p04-web-injection', 'p04-web-upload-bypass'],
    file_sharing: ['p03-smb-protocol-cves'],
    database: ['p04-db-oob-exec'],
    remote_access: ['p04-cred-access-remote'],
  };

  it('shows every branch-tagged item while no ports are known', () => {
    const ids = idsOf(machineWith('Linux'), []);
    for (const list of Object.values(BRANCHED_UNIVERSAL_ITEMS)) for (const id of list) expect(ids.has(id)).toBe(true);
  });

  it('hides a branch-tagged item inside a universal subcategory when its branch ports are closed', () => {
    const ids = idsOf(machineWith('Linux'), [22]);
    for (const id of [...BRANCHED_UNIVERSAL_ITEMS.web, ...BRANCHED_UNIVERSAL_ITEMS.file_sharing, ...BRANCHED_UNIVERSAL_ITEMS.database]) {
      expect(ids.has(id), id).toBe(false);
    }
    expect(ids.has('p04-cred-access-remote')).toBe(true);
  });

  it('shows the web and SMB items when their ports are open', () => {
    const ids = idsOf(machineWith('Linux'), [80, 445]);
    for (const id of [...BRANCHED_UNIVERSAL_ITEMS.web, ...BRANCHED_UNIVERSAL_ITEMS.file_sharing]) expect(ids.has(id), id).toBe(true);
    expect(ids.has('p04-db-oob-exec')).toBe(false);
  });

  it('keeps untagged items of the same universal subcategory regardless of ports', () => {
    const ids = idsOf(machineWith('Linux'), [22]);
    expect(ids.has('p04-catch-revshell')).toBe(true);
    expect(ids.has('p03-cve-search')).toBe(true);
  });

  it('keeps the new pivoting subcategory for both operating systems', () => {
    for (const os of ['Linux', 'Windows'] as const) {
      expect(idsOf(machineWith(os), [22]).has('p07-pivot-ligolo')).toBe(true);
    }
  });
});

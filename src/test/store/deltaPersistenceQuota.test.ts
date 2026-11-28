import { beforeEach, describe, expect, it } from 'vitest';
import type { Machine } from '../../types';
import { loadMachinesCatalog } from '../../data/loadMachinesCatalog';
import { STARTER_MACHINES } from '../../data/starterMachines';
import { mergeMachinesWithCatalog, toLeanMachines } from '../../store/ctfCatalog';
import { writeProfilePayload } from '../../store/ctfStorage';
import { isMachineModifiedFromCatalog } from '../../store/machineNormalization';

describe('Task 0.1: delta-only machine persistence & mirror retirement', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('drops all untouched catalog backlog rows on a clean-slate boot once full catalog is loaded', async () => {
    const catalog = await loadMachinesCatalog();
    expect(catalog.length).toBeGreaterThan(2000);

    const cleanBoot = mergeMachinesWithCatalog([], true, catalog);
    const leanClean = toLeanMachines(cleanBoot);
    expect(leanClean).toHaveLength(0);
    expect(JSON.stringify(leanClean)).toBe('[]');

    // Even when owner demo solves are present (userSolvesReset=false), untouched backlog rows are omitted.
    const leanWithDemo = toLeanMachines(mergeMachinesWithCatalog([], false, catalog));
    expect(leanWithDemo.length).toBeLessThan(100);
    expect(JSON.stringify(leanWithDemo).length).toBeLessThan(60_000);
  });

  it('preserves operator-edited fields on backlog machines (ip, tags, writeupUrl, nextReviewAt, hint)', async () => {
    const catalog = await loadMachinesCatalog();
    const cleanBoot = mergeMachinesWithCatalog([], true, catalog);
    const base = cleanBoot.find((m) => m.id === 'htb-lame')!;
    const rawBase = catalog.find((m) => m.id === 'htb-lame')!;
    expect(base).toBeDefined();

    const hintless = cleanBoot.find((m) => !m.hint && !m.isActive && m.id !== base.id && m.id !== cleanBoot[10].id && m.id !== cleanBoot[11].id && m.id !== cleanBoot[12].id)!;
    const rawHintless = catalog.find((m) => m.id === hintless.id)!;

    const editedIp: Machine = { ...base, ip: '10.129.99.42' };
    const editedTags: Machine = { ...cleanBoot[10], tags: [...cleanBoot[10].tags, 'my-custom-tag'] };
    const editedWriteup: Machine = { ...cleanBoot[11], writeupUrl: 'https://example.com/my-writeup' };
    const editedReview: Machine = { ...cleanBoot[12], nextReviewAt: Date.now() + 86_400_000, reviewCount: 1 };
    const editedHint: Machine = { ...hintless, hint: 'Custom operator note on hint' };

    expect(isMachineModifiedFromCatalog(base, rawBase)).toBe(false);
    expect(isMachineModifiedFromCatalog(editedIp, rawBase)).toBe(true);
    expect(isMachineModifiedFromCatalog(editedTags, catalog[10])).toBe(true);
    expect(isMachineModifiedFromCatalog(editedWriteup, catalog[11])).toBe(true);
    expect(isMachineModifiedFromCatalog(editedReview, catalog[12])).toBe(true);
    expect(isMachineModifiedFromCatalog(editedHint, rawHintless)).toBe(true);

    const input = cleanBoot.map((m) => {
      if (m.id === editedIp.id) return editedIp;
      if (m.id === editedTags.id) return editedTags;
      if (m.id === editedWriteup.id) return editedWriteup;
      if (m.id === editedReview.id) return editedReview;
      if (m.id === editedHint.id) return editedHint;
      return m;
    });

    const lean = toLeanMachines(input);
    expect(lean.map((m) => m.id).sort()).toEqual(
      [editedIp.id, editedTags.id, editedWriteup.id, editedReview.id, editedHint.id].sort()
    );

    const rehydrated = mergeMachinesWithCatalog(lean, true, catalog);
    expect(rehydrated.find((m) => m.id === editedIp.id)?.ip).toBe('10.129.99.42');
    expect(rehydrated.find((m) => m.id === editedTags.id)?.tags).toContain('my-custom-tag');
    expect(rehydrated.find((m) => m.id === editedWriteup.id)?.writeupUrl).toBe('https://example.com/my-writeup');
    expect(rehydrated.find((m) => m.id === editedReview.id)?.reviewCount).toBe(1);
    expect(rehydrated.find((m) => m.id === editedHint.id)?.hint).toBe('Custom operator note on hint');
  });

  it('keeps genuine custom machines and unknown pre-catalog rows even without progress', () => {
    const custom: Machine = {
      id: 'custom-123-box',
      name: 'Lab Box',
      ip: '10.10.10.50',
      os: 'Linux',
      platform: 'Custom',
      difficulty: 'Medium',
      status: 'backlog',
      tags: [],
      certifications: [],
      timeSpentSeconds: 0,
      isCustom: true,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    const unknownRow: Machine = {
      ...STARTER_MACHINES[0],
      id: 'htb-not-in-catalog-xyz',
      name: 'FutureBox',
      status: 'backlog',
      isCustom: undefined,
    };

    const lean = toLeanMachines([custom, unknownRow]);
    expect(lean.map((m) => m.id)).toEqual(['custom-123-box', 'htb-not-in-catalog-xyz']);
  });

  it('writeProfilePayload does not duplicate data into legacy specter_ctf_profile_* and cleans stale mirror', () => {
    localStorage.setItem('specter_ctf_profile_guest', JSON.stringify({ machines: [], stale: true }));
    const res = writeProfilePayload('guest', { machines: [] });
    expect(res.saved).toBe(true);
    expect(localStorage.getItem('zerobox_operator_profile_guest')).not.toBeNull();
    expect(localStorage.getItem('specter_ctf_profile_guest')).toBeNull();
  });
});

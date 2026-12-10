import { describe, it, expect } from 'vitest';
import {
  computeChecklistProgress,
  computeChecklistProgressForMachine,
  isSkippedUnchecked,
  skippedUncheckedIdsFor,
} from './checklistProgress';
import { CHECKLIST_ITEMS_ADDED_2026_12, generateApplicablePhases } from '../data/methodologyFramework';
import type { Machine as MachineLike } from '../types';

const phases = [
  {
    subcategories: [
      { items: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] },
      { items: [{ id: 'd' }, { id: 'e' }] },
    ],
  },
  { subcategories: [{ items: [{ id: 'f' }] }] },
] as never;

describe('computeChecklistProgress', () => {
  it('counts each status', () => {
    const r = computeChecklistProgress(phases, {
      a: { status: 'done' },
      b: { status: 'done' },
      c: { status: 'in_progress' },
      d: { status: 'na' },
    });
    expect(r).toMatchObject({ total: 6, completed: 2, inProgress: 1, na: 1, activeTotal: 5 });
  });

  it('computes percentage over total minus na', () => {
    const r = computeChecklistProgress(phases, {
      a: { status: 'done' },
      b: { status: 'na' },
      c: { status: 'na' },
      d: { status: 'na' },
      e: { status: 'na' },
    });
    expect(r.activeTotal).toBe(2);
    expect(r.percentage).toBe(50);
  });

  it('returns 0 when everything is na or the list is empty', () => {
    const allNa = Object.fromEntries('abcdef'.split('').map((id) => [id, { status: 'na' }]));
    expect(computeChecklistProgress(phases, allNa as never).percentage).toBe(0);
    expect(computeChecklistProgress([], {})).toEqual({
      total: 0, completed: 0, inProgress: 0, na: 0, activeTotal: 0, percentage: 0,
    });
  });

  it('treats undefined itemsState as all todo', () => {
    const r = computeChecklistProgress(phases, undefined);
    expect(r).toMatchObject({ total: 6, completed: 0, inProgress: 0, na: 0, percentage: 0 });
  });
});

describe('computeChecklistProgressForMachine', () => {
  it('matches the core fn over the machine phases', () => {
    const base = { id: 'm', name: 'M', os: 'Linux', openPorts: [80] } as unknown as MachineLike;
    const first = generateApplicablePhases(base, [80])[0].subcategories[0].items[0].id;
    const machine = { ...base, checklist: { itemsState: { [first]: { status: 'done' } } } } as unknown as MachineLike;
    const expected = computeChecklistProgress(
      generateApplicablePhases(machine, [80]),
      machine.checklist?.itemsState
    );
    expect(computeChecklistProgressForMachine(machine)).toEqual(expected);
    expect(expected.completed).toBe(1);
  });
});

describe('items added in 2026-12 on finished machines', () => {
  const base = { id: 'm', name: 'M', os: 'Windows', openPorts: [] } as unknown as MachineLike;
  const applicable = generateApplicablePhases(base, []);
  const allIds = applicable.flatMap((p) => p.subcategories.flatMap((s) => s.items.map((i) => i.id)));
  const added = allIds.filter((id) => CHECKLIST_ITEMS_ADDED_2026_12.has(id));
  const preExisting = allIds.filter((id) => !CHECKLIST_ITEMS_ADDED_2026_12.has(id));
  const doneState = Object.fromEntries(preExisting.map((id) => [id, { status: 'done' }]));
  const withChecklist = (status: string, itemsState: Record<string, { status: string }>) =>
    ({ ...base, status, checklist: { openPorts: [], activeItemId: null, itemsState } }) as unknown as MachineLike;

  it('lists only ids that exist in the framework', () => {
    expect(added.length).toBe(CHECKLIST_ITEMS_ADDED_2026_12.size);
  });

  it('keeps a finished machine at 100% when every older item is done', () => {
    for (const status of ['root', 'completed']) {
      const r = computeChecklistProgressForMachine(withChecklist(status, doneState));
      expect(r.percentage, status).toBe(100);
      expect(r.total, status).toBe(preExisting.length);
    }
  });

  it('counts the new items normally on a machine that is not finished', () => {
    for (const status of ['backlog', 'recon', 'foothold']) {
      const r = computeChecklistProgressForMachine(withChecklist(status, doneState));
      expect(r.total, status).toBe(allIds.length);
      expect(r.percentage, status).toBeLessThan(100);
    }
  });

  it('still counts a new item once it was started or checked on a finished machine', () => {
    const r = computeChecklistProgressForMachine(
      withChecklist('root', { ...doneState, [added[0]]: { status: 'in_progress' }, [added[1]]: { status: 'done' } })
    );
    expect(r.total).toBe(preExisting.length + 2);
    expect(r.completed).toBe(preExisting.length + 1);
  });

  it('exposes the skip set only for finished machines', () => {
    expect(skippedUncheckedIdsFor({ status: 'root' })).toBe(CHECKLIST_ITEMS_ADDED_2026_12);
    expect(skippedUncheckedIdsFor({ status: 'completed' })).toBe(CHECKLIST_ITEMS_ADDED_2026_12);
    expect(skippedUncheckedIdsFor({ status: 'recon' })).toBeUndefined();
    expect(isSkippedUnchecked(CHECKLIST_ITEMS_ADDED_2026_12, added[0], undefined)).toBe(true);
    expect(isSkippedUnchecked(CHECKLIST_ITEMS_ADDED_2026_12, added[0], 'done')).toBe(false);
    expect(isSkippedUnchecked(undefined, added[0], 'todo')).toBe(false);
  });
});

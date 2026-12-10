import { describe, it, expect, beforeEach, vi } from 'vitest';
import { INITIAL_CHEATSHEET } from '../../data/cheatsheetsData';
import { refreshBuiltInCheatsheets } from '../../utils/cheatsheetRefresh';
import type { CheatsheetCommand } from '../../types';

const builtIn = INITIAL_CHEATSHEET.find((c) => c.runsOn === 'attacker') as CheatsheetCommand;
const other = INITIAL_CHEATSHEET.find((c) => c.id !== builtIn.id) as CheatsheetCommand;
const stale = (over: Partial<CheatsheetCommand> = {}): CheatsheetCommand => ({
  ...builtIn,
  commandTemplate: 'old command',
  runsOn: 'target',
  ...over,
});

describe('refreshBuiltInCheatsheets', () => {
  it('updates a stale built-in and keeps its star', () => {
    const out = refreshBuiltInCheatsheets([stale({ isStarred: true })]);
    expect(out[0].commandTemplate).toBe(builtIn.commandTemplate);
    expect(out[0].runsOn).toBe('attacker');
    expect(out[0].isStarred).toBe(true);
  });

  it('drops a non-true star and matches the built-in otherwise', () => {
    const out = refreshBuiltInCheatsheets([stale({ isStarred: false })]);
    expect(out[0]).toEqual(builtIn);
  });

  it('leaves custom and unknown entries alone, keeps order, and does not re-add missing built-ins', () => {
    const custom: CheatsheetCommand = { ...stale(), id: builtIn.id, isCustom: true };
    const unknown: CheatsheetCommand = { ...stale(), id: 'not-a-built-in-id' };
    const saved = [unknown, stale(), custom];
    const out = refreshBuiltInCheatsheets(saved);
    expect(out).toHaveLength(3);
    expect(out[0]).toBe(unknown);
    expect(out[1].commandTemplate).toBe(builtIn.commandTemplate);
    expect(out[2]).toBe(custom);
    expect(out.some((c) => c.id === other.id)).toBe(false);
  });

  it('returns the same array when nothing changed', () => {
    const saved = [{ ...builtIn, isStarred: true }, { ...other }, { ...stale(), id: 'custom-x', isCustom: true }];
    expect(refreshBuiltInCheatsheets(saved)).toBe(saved);
    expect(refreshBuiltInCheatsheets(INITIAL_CHEATSHEET)).toBe(INITIAL_CHEATSHEET);
  });

  it('reuses unchanged entries by reference', () => {
    const fresh = { ...other };
    const out = refreshBuiltInCheatsheets([stale(), fresh]);
    expect(out[1]).toBe(fresh);
  });

  it('returns the built-in list for non-array input', () => {
    expect(refreshBuiltInCheatsheets(undefined)).toBe(INITIAL_CHEATSHEET);
    expect(refreshBuiltInCheatsheets(null)).toBe(INITIAL_CHEATSHEET);
  });
});

describe('store: saved built-in snippets are refreshed on load', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('shows the current command after boot and after a profile switch', async () => {
    vi.resetModules();
    const first = await import('../../store/useCtfStore');
    localStorage.clear();
    const payload = (extra: CheatsheetCommand[]) =>
      JSON.stringify({ machines: [], userSolvesReset: true, cheatsheets: [stale({ isStarred: true }), ...extra] });
    localStorage.setItem(first.getProfileStorageKey('guest'), payload([]));
    localStorage.setItem(first.getProfileStorageKey('p2'), payload([]));

    vi.resetModules();
    const { useCtfStore } = await import('../../store/useCtfStore');
    const booted = useCtfStore.getState().cheatsheets.find((c) => c.id === builtIn.id);
    expect(booted?.commandTemplate).toBe(builtIn.commandTemplate);
    expect(booted?.isStarred).toBe(true);

    useCtfStore.getState().loadProfileData('p2');
    const switched = useCtfStore.getState().cheatsheets.find((c) => c.id === builtIn.id);
    expect(switched?.commandTemplate).toBe(builtIn.commandTemplate);
    expect(switched?.runsOn).toBe('attacker');
    expect(switched?.isStarred).toBe(true);
  });
});

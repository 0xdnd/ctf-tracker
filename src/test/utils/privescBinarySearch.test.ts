import { describe, it, expect } from 'vitest';
import {
  listAllUnixBinaryProfiles,
  rankBinaryProfiles,
  type BinaryAuditProfile,
} from '../../data/privescBinaries';

const all = listAllUnixBinaryProfiles();

describe('rankBinaryProfiles', () => {
  it('puts the exact name first', () => {
    expect(rankBinaryProfiles(all, 'vim')[0].name).toBe('vim');
  });

  it('is case-insensitive and trims', () => {
    expect(rankBinaryProfiles(all, 'VIM ')[0].name).toBe('vim');
  });

  it('resolves full-path aliases', () => {
    expect(rankBinaryProfiles(all, '/usr/bin/vim.basic')[0].name).toBe('vim');
    expect(rankBinaryProfiles(all, 'python3.11')[0].name).toBe('python3');
    expect(rankBinaryProfiles(all, '/usr/local/bin/python3.11')[0].name).toBe('python3');
  });

  it('ranks prefix matches before substring matches', () => {
    const ranked = rankBinaryProfiles(all, 'vi').map((p) => p.name);
    const firstSubstring = ranked.findIndex((n) => !n.startsWith('vi'));
    const lastPrefix = ranked.reduce((acc, n, i) => (n.startsWith('vi') ? i : acc), -1);
    if (firstSubstring !== -1) expect(lastPrefix).toBeLessThan(firstSubstring);
  });

  it('ranks description-only matches after name matches', () => {
    const fixtures = [
      { name: 'zzz', archetype: 'other', riskSummary: 'mentions vim here', contexts: ['sudo'] },
      { name: 'xvimx', archetype: 'other', riskSummary: '', contexts: ['sudo'] },
      { name: 'vimlike', archetype: 'other', riskSummary: '', contexts: ['sudo'] },
    ] as unknown as BinaryAuditProfile[];
    expect(rankBinaryProfiles(fixtures, 'vim').map((p) => p.name)).toEqual(['vimlike', 'xvimx', 'zzz']);
  });

  it('still applies the context filter', () => {
    const noShell = rankBinaryProfiles(all, 'vim', 'cap');
    const vim = all.find((p) => p.name === 'vim')!;
    const expected = vim.contexts.includes('cap');
    expect(noShell.some((p) => p.name === 'vim')).toBe(expected);
    for (const p of rankBinaryProfiles(all, '', 'cap')) expect(p.contexts).toContain('cap');
  });
});

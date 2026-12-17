import { describe, expect, it } from 'vitest';
import type { Machine } from '../types';
import { createMachineFilter, type MachineFilters } from './machineFilter';

const defaultFilters: MachineFilters = {
  searchQuery: '',
  selectedPlatform: 'ALL',
  selectedDifficulty: 'ALL',
  selectedCert: 'ALL',
  selectedOs: 'ALL',
  selectedAvailability: 'ALL',
  selectedCategory: 'ALL',
  selectedVulnCategory: 'ALL',
  selectedDomain: 'all',
  excludeActiveDirectory: false,
  selectedTrack: 'ALL',
  selectedTracks: [],
  selectedStatus: 'ALL',
  selectedLanguage: 'ALL',
  selectedAreaOfInterest: 'ALL',
  selectedTechnique: 'ALL',
  selectedTags: [],
};

const makeMachine = (overrides: Partial<Machine> = {}): Machine => ({
  id: 'htb-lame',
  name: 'Lame',
  ip: '10.10.10.3',
  platform: 'HTB',
  os: 'Linux',
  difficulty: 'Easy',
  status: 'root',
  openPorts: [21, 22, 139, 445],
  tags: ['smb', 'distcc'],
  certifications: ['OSCP'],
  timeSpentSeconds: 0,
  createdAt: '2026-01-01',
  updatedAt: '2026-01-01',
  officialSynopsis: 'Classic Samba usermap script box',
  skillsLearned: ['samba', 'rce'],
  hint: 'Check distcc daemon',
  ...overrides,
});

describe('createMachineFilter', () => {
  it('matches area and technique against cached searchableText fields', () => {
    const m = makeMachine({ tags: ['kerberoast'], hint: 'Exploit suid binary' });
    expect(createMachineFilter({ ...defaultFilters, selectedAreaOfInterest: 'usermap' })(m)).toBe(true);
    expect(createMachineFilter({ ...defaultFilters, selectedTechnique: 'suid' })(m)).toBe(true);
    expect(createMachineFilter({ ...defaultFilters, selectedTechnique: 'kerberoast' })(m)).toBe(true);
    expect(createMachineFilter({ ...defaultFilters, selectedTechnique: 'dcsync' })(m)).toBe(false);
  });

  it('invalidates cached searchable text when a new immutable Machine object is passed', () => {
    const v1 = makeMachine({ tags: [], hint: 'Check suid permissions' });
    const suidFilter = createMachineFilter({ ...defaultFilters, selectedTechnique: 'suid' });
    const lapsFilter = createMachineFilter({ ...defaultFilters, selectedTechnique: 'laps' });

    expect(suidFilter(v1)).toBe(true);
    expect(lapsFilter(v1)).toBe(false);

    const v2 = { ...v1, hint: 'Enumerate LAPS password in AD' };
    expect(suidFilter(v2)).toBe(false);
    expect(lapsFilter(v2)).toBe(true);
  });
});

import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { FlagPill } from './FlagPill';
import { KanbanBoard } from './KanbanBoard';
import { TableView } from './TableView';
import { TargetFlagsVault } from './TargetDetailSections';
import { useCtfStore } from '../../store/useCtfStore';
import * as helpers from '../../utils/helpers';
import type { Machine } from '../../types';

vi.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: ({ count }: { count: number }) => ({
    getVirtualItems: () =>
      Array.from({ length: count }, (_, index) => ({
        index,
        key: index,
        start: index * 52,
        end: (index + 1) * 52,
        size: 52,
      })),
    getTotalSize: () => count * 52,
    scrollToIndex: vi.fn(),
  }),
}));

function makeMachine(overrides: Partial<Machine> = {}): Machine {
  return {
    id: 'box-1',
    name: 'Lame',
    ip: '10.10.10.3',
    os: 'Linux',
    platform: 'HTB',
    difficulty: 'Easy',
    status: 'recon',
    tags: [],
    certifications: [],
    roomUrl: '',
    timeSpentSeconds: 0,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides,
  } as Machine;
}

describe('Phase 3 tracker & card micro-choreography', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('FlagPill adds flag-capture-pop class when a flag transitions from uncaptured to captured', () => {
    const machine = makeMachine();
    const { rerender } = render(
      <FlagPill machine={machine} onToggleUserFlag={vi.fn()} onToggleRootFlag={vi.fn()} />
    );

    const userBtn = screen.getByRole('button', { name: /Toggle user flag for Lame/i });
    expect(userBtn.className).not.toContain('flag-capture-pop');

    rerender(
      <FlagPill
        machine={{ ...machine, userPwnedAt: new Date().toISOString() }}
        onToggleUserFlag={vi.fn()}
        onToggleRootFlag={vi.fn()}
      />
    );

    const updatedUserBtn = screen.getByRole('button', { name: /Toggle user flag for Lame \(currently captured\)/i });
    expect(updatedUserBtn.className).toContain('flag-capture-pop');
  });

  it('KanbanBoard renders interactive FlagPill on desktop cards and toggles user flag without opening detail modal', () => {
    const machine = makeMachine({ id: 'kanban-1', name: 'Legacy', status: 'recon' });
    useCtfStore.setState({
      machines: [machine],
      activeTargetId: null,
      selectedMachineId: null,
      soundEnabled: false,
    });

    render(
      <MemoryRouter>
        <KanbanBoard filteredMachines={[machine]} />
      </MemoryRouter>
    );

    const userFlagBtn = screen.getByRole('button', { name: /Toggle user flag for Legacy \(currently pending\)/i });
    fireEvent.click(userFlagBtn);

    const updated = useCtfStore.getState().machines.find((m) => m.id === 'kanban-1');
    expect(updated?.userPwnedAt).toBeTruthy();
    expect(useCtfStore.getState().selectedMachineId).toBeNull();
  });

  it('TableView supports j/k row navigation and Space to open details while guarding inputs and open dialogs', () => {
    const machines = [
      makeMachine({ id: 't-1', name: 'Alpha', status: 'backlog' }),
      makeMachine({ id: 't-2', name: 'Beta', status: 'recon' }),
    ];
    useCtfStore.setState({
      machines,
      activeTargetId: null,
      selectedMachineId: null,
      soundEnabled: false,
    });

    render(
      <MemoryRouter>
        <div>
          <input aria-label="Search guard" />
          <TableView filteredMachines={machines} />
        </div>
      </MemoryRouter>
    );

    const searchInput = screen.getByLabelText('Search guard');
    searchInput.focus();
    fireEvent.keyDown(searchInput, { key: 'j' });
    expect(document.querySelector('tr[data-kb-focused="true"]')).toBeNull();

    (document.activeElement as HTMLElement)?.blur();
    fireEvent.keyDown(window, { key: 'j' });
    fireEvent.keyDown(window, { key: 'j' });
    const focusedRows = document.querySelectorAll('tr[data-kb-focused="true"]');
    expect(focusedRows.length).toBe(1);
    expect(focusedRows[0].textContent).toContain('Beta');

    fireEvent.keyDown(window, { key: ' ' });
    expect(useCtfStore.getState().selectedMachineId).toBe('t-2');

    // Dialog open guard: Reset selection and verify j is ignored while [role="dialog"] is mounted
    useCtfStore.setState({ selectedMachineId: null });
    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    document.body.appendChild(dialog);
    try {
      fireEvent.keyDown(window, { key: 'k' });
      expect(document.querySelector('tr[data-kb-focused="true"]')?.textContent).toContain('Beta');
    } finally {
      document.body.removeChild(dialog);
    }
  });

  it('TargetFlagsVault triggers celebration and root sound on first root flag entry', () => {
    const celSpy = vi.spyOn(helpers, 'triggerRootCelebration').mockImplementation(() => {});
    const soundSpy = vi.spyOn(helpers, 'playCyberSound').mockImplementation(() => {});
    const updateMachine = vi.fn();
    const machine = makeMachine({ id: 'vault-1', name: 'Sense', rootFlag: '', rootPwnedAt: undefined });

    render(
      <TargetFlagsVault
        machine={machine}
        isUserPwned={false}
        isRootPwned={false}
        soundEnabled={true}
        updateMachine={updateMachine}
        variant="drawer"
      />
    );

    const rootInput = screen.getByLabelText('Enter root flag');
    fireEvent.change(rootInput, { target: { value: 'deadbeef1234' } });

    expect(updateMachine).toHaveBeenCalledWith(
      'vault-1',
      expect.objectContaining({ rootFlag: 'deadbeef1234', rootPwnedAt: expect.any(String) })
    );
    expect(celSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith('root');
  });
});

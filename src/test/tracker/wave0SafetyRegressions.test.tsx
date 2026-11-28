import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { useTacticalHotkeys } from '../../hooks/useTacticalHotkeys';
import { KanbanBoard } from '../../components/tracker/KanbanBoard';
import { GridView } from '../../components/tracker/GridView';
import { AttackNodeCard, getCanvasThemeTokens, type GraphNode } from '../../components/tracker/GraphView';
import { useCtfStore } from '../../store/useCtfStore';
import type { Machine } from '../../types';

const makeMachine = (overrides: Partial<Machine> = {}): Machine => ({
  id: 'htb-box-1',
  name: 'AlphaBox',
  ip: '10.10.10.10',
  os: 'Linux',
  platform: 'HTB',
  difficulty: 'Medium',
  status: 'backlog',
  tags: ['web'],
  certifications: ['OSCP'],
  timeSpentSeconds: 0,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...overrides,
});

const HotkeyHarness: React.FC = () => {
  useTacticalHotkeys();
  return null;
};

describe('Task 0.4: hotkey, drag-handle, graph reduced-motion & keyboard safety regressions', () => {
  beforeEach(() => {
    useCtfStore.getState().resetFilters();
    useCtfStore.setState({
      soundEnabled: false,
      selectedMachineId: null,
      activeTargetId: null,
    });
  });
  afterEach(cleanup);

  it('cycles j/k only through the active filtered machine list rather than the full unfiltered store', () => {
    const htb1 = makeMachine({ id: 'htb-a', name: 'Alpha', platform: 'HTB' });
    const thm1 = makeMachine({ id: 'thm-b', name: 'Beta', platform: 'THM' });
    const htb2 = makeMachine({ id: 'htb-c', name: 'Gamma', platform: 'HTB' });
    useCtfStore.setState({
      machines: [htb1, thm1, htb2],
      activeTargetId: htb1.id,
    });
    useCtfStore.getState().setFilters({ selectedPlatform: 'HTB' });

    render(
      <MemoryRouter initialEntries={['/tracker']}>
        <HotkeyHarness />
      </MemoryRouter>
    );

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'j', bubbles: true, cancelable: true }));
    });
    expect(useCtfStore.getState().activeTargetId).toBe(htb2.id);

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', bubbles: true, cancelable: true }));
    });
    expect(useCtfStore.getState().activeTargetId).toBe(htb1.id);
  });

  it('does not trigger vault zip download on bare "v" keystroke', () => {
    const createObjectUrlSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock');
    render(
      <MemoryRouter initialEntries={['/tracker']}>
        <HotkeyHarness />
      </MemoryRouter>
    );

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'v', bubbles: true, cancelable: true }));
    });
    expect(createObjectUrlSpy).not.toHaveBeenCalled();
    createObjectUrlSpy.mockRestore();
  });

  it('separates Kanban card title button from dnd-kit drag handle so clicking/activating title opens details', () => {
    const box = makeMachine({ id: 'htb-alpha', name: 'AlphaBox' });
    useCtfStore.setState({ machines: [box], selectedMachineId: null });
    render(
      <MemoryRouter>
        <KanbanBoard filteredMachines={[box]} />
      </MemoryRouter>
    );

    const dragHandle = screen.getByRole('button', { name: /Drag AlphaBox to another stage/i });
    expect(dragHandle).toHaveAttribute('aria-roledescription', 'draggable');

    const titleBtn = screen.getByRole('button', { name: 'AlphaBox' });
    expect(titleBtn).not.toHaveAttribute('aria-roledescription', 'draggable');
    fireEvent.click(titleBtn);
    expect(useCtfStore.getState().selectedMachineId).toBe('htb-alpha');
  });

  it('exposes a keyboard-focusable button for the GridView card title', () => {
    const box = makeMachine({ id: 'htb-grid-1', name: 'GridTarget' });
    useCtfStore.setState({ machines: [box], selectedMachineId: null });
    render(
      <MemoryRouter>
        <GridView filteredMachines={[box]} />
      </MemoryRouter>
    );

    const titleBtn = screen.getByRole('button', { name: 'GridTarget' });
    fireEvent.click(titleBtn);
    expect(useCtfStore.getState().selectedMachineId).toBe('htb-grid-1');
  });

  it('omits SMIL <animate> when animate=false and avoids aria-label on aria-hidden platform chip', () => {
    const box = makeMachine({ id: 'htb-node-1', name: 'NodeOne', platform: 'HTB' });
    const node: GraphNode = {
      id: box.id,
      name: box.name,
      ip: box.ip,
      os: box.os,
      platform: box.platform,
      difficulty: box.difficulty,
      status: box.status,
      cluster: 'htb',
      x: 200,
      y: 200,
      machine: box,
    };
    const tokens = getCanvasThemeTokens('obsidian');

    const { container } = render(
      <svg>
        <AttackNodeCard
          node={node}
          animate={false}
          isSelected={false}
          isHovered={false}
          isConnectingSource={true}
          tokens={tokens}
          onSelect={vi.fn()}
          onHover={vi.fn()}
          onPointerDown={vi.fn()}
        />
      </svg>
    );

    expect(container.querySelectorAll('animate')).toHaveLength(0);
    const hiddenWithLabel = container.querySelectorAll('[aria-hidden="true"][aria-label]');
    expect(hiddenWithLabel).toHaveLength(0);
  });
});

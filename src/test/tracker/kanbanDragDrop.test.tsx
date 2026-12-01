import React from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { CollisionDetection, DroppableContainer } from '@dnd-kit/core';
import {
  KanbanBoard,
  kanbanCollisionDetection,
  shouldIgnoreCardDragStart,
} from '../../components/tracker/KanbanBoard';
import { useTacticalHotkeys } from '../../hooks/useTacticalHotkeys';
import { useCtfStore } from '../../store/useCtfStore';
import type { Machine } from '../../types';

// jsdom does not implement PointerEvent; provide a minimal MouseEvent subclass with isPrimary/pointerType.
class MockPointerEvent extends MouseEvent {
  pointerId: number;
  isPrimary: boolean;
  pointerType: string;

  constructor(type: string, init: PointerEventInit = {}) {
    super(type, { bubbles: true, cancelable: true, ...init });
    this.pointerId = init.pointerId ?? 1;
    this.isPrimary = init.isPrimary ?? true;
    this.pointerType = init.pointerType ?? 'mouse';
  }
}

const makeMachine = (overrides: Partial<Machine> = {}): Machine => ({
  id: 'thm-ignite',
  name: 'Ignite',
  ip: '10.10.150.23',
  os: 'Linux',
  platform: 'THM',
  difficulty: 'Easy',
  status: 'recon',
  tags: ['web'],
  certifications: ['OSCP'],
  timeSpentSeconds: 0,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...overrides,
});

const makeRect = (left: number, top: number, width: number, height: number) => ({
  left,
  top,
  right: left + width,
  bottom: top + height,
  width,
  height,
});

const makeContainer = (id: string, left: number, width: number): DroppableContainer =>
  ({
    id,
    key: id,
    disabled: false,
    node: { current: null },
    rect: { current: makeRect(left, 200, width, 500) },
    data: { current: {} },
  }) as unknown as DroppableContainer;

const HotkeyHarness: React.FC = () => {
  useTacticalHotkeys();
  return null;
};

describe('KanbanBoard drag-and-drop regressions', () => {
  beforeEach(() => {
    useCtfStore.getState().resetFilters();
    useCtfStore.setState({
      soundEnabled: false,
      selectedMachineId: null,
      activeTargetId: null,
      assignIpMachineId: null,
    });
  });

  afterEach(async () => {
    await act(async () => {
      cleanup();
      await Promise.resolve();
    });
    // Flush @dnd-kit AbstractPointerSensor's 50ms detach timer so its capture-phase click blocker
    // never bleeds into the next test's click assertions.
    await new Promise((resolve) => setTimeout(resolve, 60));
  });

  describe('kanbanCollisionDetection', () => {
    it('selects the narrow empty lane under the pointer even when a wide card overlaps the next column more', () => {
      const containers = [
        makeContainer('backlog', 312, 424),
        makeContainer('recon', 746, 160),
        makeContainer('foothold', 916, 160),
        makeContainer('root', 1086, 160),
      ];
      const droppableRects = new Map(containers.map((c) => [c.id, c.rect.current!]));
      // Wide 406px card grabbed by top-left handle; cursor is dead-center over Active recon (x = 826),
      // so card box [807..1213] overlaps Foothold (160px) more than Active recon (99px).
      const args = {
        active: { id: 'card-1' },
        collisionRect: makeRect(807, 345, 406, 112),
        droppableRects,
        droppableContainers: containers,
        pointerCoordinates: { x: 826, y: 360 },
      } as unknown as Parameters<CollisionDetection>[0];

      const hits = kanbanCollisionDetection(args);
      expect(hits[0]?.id).toBe('recon');
    });

    it('returns no collision when a pointer drag is released off-board (cancelling the drop)', () => {
      const containers = [
        makeContainer('backlog', 312, 300),
        makeContainer('recon', 622, 160),
      ];
      const droppableRects = new Map(containers.map((c) => [c.id, c.rect.current!]));
      const args = {
        active: { id: 'card-1' },
        collisionRect: makeRect(500, 10, 300, 112),
        droppableRects,
        droppableContainers: containers,
        pointerCoordinates: { x: 650, y: 20 }, // Over header/toolbar above lanes (top = 200)
      } as unknown as Parameters<CollisionDetection>[0];

      expect(kanbanCollisionDetection(args)).toEqual([]);
    });

    it('falls back to closestCenter when pointerCoordinates is null (keyboard drag)', () => {
      const containers = [
        makeContainer('backlog', 312, 300),
        makeContainer('recon', 622, 160),
      ];
      const droppableRects = new Map(containers.map((c) => [c.id, c.rect.current!]));
      const args = {
        active: { id: 'card-1' },
        collisionRect: makeRect(640, 345, 200, 112),
        droppableRects,
        droppableContainers: containers,
        pointerCoordinates: null,
      } as unknown as Parameters<CollisionDetection>[0];

      const hits = kanbanCollisionDetection(args);
      expect(hits[0]?.id).toBe('recon');
    });
  });

  describe('shouldIgnoreCardDragStart', () => {
    it('ignores editable form controls and allows card body, badges, title, and grip handle', () => {
      const input = document.createElement('input');
      const textarea = document.createElement('textarea');
      const select = document.createElement('select');
      const editable = document.createElement('div');
      editable.setAttribute('contenteditable', 'true');
      const cardDiv = document.createElement('div');
      const titleBtn = document.createElement('button');

      expect(shouldIgnoreCardDragStart(input)).toBe(true);
      expect(shouldIgnoreCardDragStart(textarea)).toBe(true);
      expect(shouldIgnoreCardDragStart(select)).toBe(true);
      expect(shouldIgnoreCardDragStart(editable)).toBe(true);
      expect(shouldIgnoreCardDragStart(cardDiv)).toBe(false);
      expect(shouldIgnoreCardDragStart(titleBtn)).toBe(false);
      expect(shouldIgnoreCardDragStart(null)).toBe(false);
    });
  });

  it('starts a mouse drag from the card body on pointer move >= 5px without double-translating', async () => {
    const ignite = makeMachine();
    useCtfStore.setState({ machines: [ignite] });
    render(
      <MemoryRouter>
        <KanbanBoard filteredMachines={[ignite]} />
      </MemoryRouter>
    );

    const card = screen.getByTestId('kanban-card');
    const grip = screen.getByRole('button', { name: /Drag Ignite to another stage/i });
    expect(grip.className).toContain('touch-none');

    await act(async () => {
      card.dispatchEvent(new MockPointerEvent('pointerdown', { clientX: 100, clientY: 100, button: 0 }));
      document.dispatchEvent(new MockPointerEvent('pointermove', { clientX: 120, clientY: 100, button: 0 }));
      await Promise.resolve();
    });

    expect(card.className).toContain('border-dashed');
    expect(card.style.transform).toBe('');

    await act(async () => {
      document.dispatchEvent(new MockPointerEvent('pointerup', { clientX: 120, clientY: 100, button: 0 }));
      await Promise.resolve();
    });
    expect(card.className).not.toContain('border-dashed');
  });

  it('lets touch swipes on the card body scroll natively while allowing touch drags from the grip handle', async () => {
    const ignite = makeMachine();
    useCtfStore.setState({ machines: [ignite] });
    render(
      <MemoryRouter>
        <KanbanBoard filteredMachines={[ignite]} />
      </MemoryRouter>
    );

    const card = screen.getByTestId('kanban-card');
    const grip = screen.getByRole('button', { name: /Drag Ignite to another stage/i });

    // Touch swipe on card body must NOT hijack lane scrolling
    await act(async () => {
      card.dispatchEvent(new MockPointerEvent('pointerdown', { clientX: 100, clientY: 100, button: 0, pointerType: 'touch' }));
      document.dispatchEvent(new MockPointerEvent('pointermove', { clientX: 100, clientY: 140, button: 0, pointerType: 'touch' }));
      document.dispatchEvent(new MockPointerEvent('pointerup', { clientX: 100, clientY: 140, button: 0, pointerType: 'touch' }));
      await Promise.resolve();
    });
    expect(card.className).not.toContain('border-dashed');

    // Touch drag on the touch-none grip handle DOES activate drag
    await act(async () => {
      grip.dispatchEvent(new MockPointerEvent('pointerdown', { clientX: 100, clientY: 100, button: 0, pointerType: 'touch' }));
      document.dispatchEvent(new MockPointerEvent('pointermove', { clientX: 120, clientY: 100, button: 0, pointerType: 'touch' }));
      await Promise.resolve();
    });
    expect(card.className).toContain('border-dashed');

    await act(async () => {
      document.dispatchEvent(new MockPointerEvent('pointerup', { clientX: 120, clientY: 100, button: 0, pointerType: 'touch' }));
      await Promise.resolve();
    });
  });

  it('does not start a card drag when pressing inside the inline IP input', async () => {
    const ignite = makeMachine();
    useCtfStore.setState({ machines: [ignite] });
    render(
      <MemoryRouter>
        <KanbanBoard filteredMachines={[ignite]} />
      </MemoryRouter>
    );

    const editBtn = screen.getByRole('button', { name: /Change target IP/i });
    fireEvent.click(editBtn);

    const ipInput = screen.getByLabelText(/Edit machine IP address/i);
    const card = screen.getByTestId('kanban-card');

    await act(async () => {
      ipInput.dispatchEvent(new MockPointerEvent('pointerdown', { clientX: 100, clientY: 100, button: 0 }));
      document.dispatchEvent(new MockPointerEvent('pointermove', { clientX: 140, clientY: 100, button: 0 }));
      document.dispatchEvent(new MockPointerEvent('pointerup', { clientX: 140, clientY: 100, button: 0 }));
      await Promise.resolve();
    });

    expect(card.className).not.toContain('border-dashed');
  });

  it('temporarily reveals empty lanes during drag when hideEmptyLanes is enabled and restores on Escape', async () => {
    const ignite = makeMachine({ status: 'recon' });
    useCtfStore.setState({ machines: [ignite] });
    useCtfStore.getState().setFilters({ hideEmptyLanes: true });

    render(
      <MemoryRouter>
        <KanbanBoard filteredMachines={[ignite]} />
      </MemoryRouter>
    );

    expect(screen.queryByRole('heading', { name: 'Foothold' })).not.toBeInTheDocument();

    const card = screen.getByTestId('kanban-card');
    await act(async () => {
      card.dispatchEvent(new MockPointerEvent('pointerdown', { clientX: 100, clientY: 100, button: 0 }));
      document.dispatchEvent(new MockPointerEvent('pointermove', { clientX: 120, clientY: 100, button: 0 }));
      await Promise.resolve();
    });

    expect(screen.getByRole('heading', { name: 'Foothold' })).toBeInTheDocument();

    await act(async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
      await Promise.resolve();
    });
    expect(screen.queryByRole('heading', { name: 'Foothold' })).not.toBeInTheDocument();
  });

  it('does not hijack Space on the focused drag handle, card title button, or Alt+Space when an active target is engaged', async () => {
    const ignite = makeMachine();
    useCtfStore.setState({ machines: [ignite], activeTargetId: ignite.id, selectedMachineId: null });
    render(
      <MemoryRouter initialEntries={['/tracker']}>
        <HotkeyHarness />
        <KanbanBoard filteredMachines={[ignite]} />
      </MemoryRouter>
    );

    // 1. Focused drag handle (KeyboardSensor claims Space; cancel afterward to avoid leaking sensor listeners)
    const grip = screen.getByRole('button', { name: /Drag Ignite to another stage/i });
    grip.focus();
    await act(async () => {
      fireEvent.keyDown(grip, { key: ' ', code: 'Space' });
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(useCtfStore.getState().selectedMachineId).toBeNull();
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
      await Promise.resolve();
    });

    // 2. Non-draggable focused card title button (e.defaultPrevented is false -> tests focusedInteractive guard)
    const titleBtn = screen.getByRole('button', { name: 'Ignite' });
    titleBtn.focus();
    await act(async () => {
      fireEvent.keyDown(titleBtn, { key: ' ', code: 'Space' });
      await Promise.resolve();
    });
    expect(useCtfStore.getState().selectedMachineId).toBeNull();

    // 3. Alt+Space on document.body must not trigger the bare Space hotkey
    titleBtn.blur();
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', altKey: true, bubbles: true }));
      await Promise.resolve();
    });
    expect(useCtfStore.getState().selectedMachineId).toBeNull();
  });
});

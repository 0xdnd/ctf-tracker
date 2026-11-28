import { render, screen, fireEvent, waitFor, cleanup, renderHook, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, beforeEach, afterEach, beforeAll, vi } from 'vitest';
import { useCtfStore } from '../../store/useCtfStore';
import { selectActiveTargetIp, useEffectiveGlobalVars } from '../../hooks/useActiveTargetIp';
import { UnifiedHeader } from '../../components/layout/UnifiedHeader';
import { ChecklistWorkspace } from '../../components/checklist/ChecklistWorkspace';
import { FloatingPayloadBar } from '../../components/common/FloatingPayloadBar';
import { EditableIpBadge } from '../../components/common/EditableIpBadge';
import { SnippetsDrawer } from '../../components/layout/SnippetsDrawer';
import { CommandPalette } from '../../components/layout/CommandPalette';
import { ObsidianMarkdownBody } from '../../components/cheatsheet/ObsidianMarkdownBody';
import { YourDetailsCard } from '../../components/cheatsheet/YourDetailsCard';
import { RevShellModal } from '../../components/common/RevShellModal';
import { QuickAssignIpModal } from '../../components/common/QuickAssignIpModal';
import { FileTransferCheatsheet } from '../../components/methodology/FileTransferCheatsheet';
import { isPlaceholderIp, resetAssignIpSession, getClearedTargetIp } from '../../utils/ipInput';
import { openSessionPanel } from '../layout/openSessionPanel';
import type { Machine } from '../../types';

// Exact regression suite for the cross-surface IP discrepancy:
// Engaged non-active target with placeholder IP (`10.10.x.x`) while `globalVars.targetIp`
// still holds a previous box's IP (`10.112.183.152`). Every surface must agree it is unset
// (never leaking stale `10.112.183.152` or catalog placeholder `10.10.x.x`), while standalone
// mode (nothing engaged) and live HTB ToS targets (`isActive: true`) continue using `globalVars.targetIp`.

const STALE_IP = '10.112.183.152';
const REAL_IP = '10.10.11.42';

const makeBox = (id: string, name: string, ip: string, extra: Partial<Machine> = {}): Machine =>
  ({
    id,
    name,
    ip,
    os: 'Linux',
    platform: 'THM',
    difficulty: 'Easy',
    status: 'backlog',
    tags: [],
    certifications: [],
    roomUrl: '',
    timeSpentSeconds: 0,
    openPorts: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...extra,
  }) as unknown as Machine;

const BOUNTY_HACKER = makeBox('thm-cowboyhacker', 'Bounty Hacker', '10.10.x.x');
const REAL_BOX = makeBox('htb-lame', 'Lame', REAL_IP, { platform: 'HTB' });
const LIVE_HTB_BOX = makeBox('htb-live', 'LiveBox', '', { platform: 'HTB', isActive: true });

const STALE_GLOBAL_VARS = {
  lhost: '192.168.195.244',
  lport: '4444',
  targetIp: STALE_IP,
  interface: 'tun0',
  customVars: {},
};

beforeAll(() => {
  if (!window.matchMedia) {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
  }
  if (!Element.prototype.scrollIntoView) {
    Element.prototype.scrollIntoView = vi.fn();
  }
  (globalThis as unknown as Record<string, unknown>).IntersectionObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() {
      return [];
    }
  };
});

beforeEach(() => {
  resetAssignIpSession();
  Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true });
  Object.assign(navigator, {
    clipboard: { writeText: vi.fn().mockResolvedValue(undefined) },
  });
  useCtfStore.setState({
    globalVars: STALE_GLOBAL_VARS,
    machines: [BOUNTY_HACKER, REAL_BOX, LIVE_HTB_BOX],
    activeTargetId: BOUNTY_HACKER.id,
    assignIpMachineId: null,
    soundEnabled: false,
    snippetsDrawerOpen: false,
    commandPaletteOpen: false,
    cheatsheets: [
      {
        id: 'nmap-check',
        title: 'Quick Nmap',
        category: 'network',
        description: 'test',
        commandTemplate: 'nmap -sC {TARGET_IP}',
        tags: ['nmap'],
      },
    ],
  } as never);
});

afterEach(() => cleanup());

describe('single-source-of-truth target IP consistency across all surfaces', () => {
  it('selectActiveTargetIp ignores placeholder IPs and live HTB boxes; useEffectiveGlobalVars blocks stale global RHOST for engaged unset boxes', () => {
    // Engaged non-active box with catalog placeholder `10.10.x.x`
    expect(selectActiveTargetIp(useCtfStore.getState())).toBeUndefined();
    const { result: unsetResult } = renderHook(() => useEffectiveGlobalVars(STALE_GLOBAL_VARS));
    expect(unsetResult.current.targetIp).toBe('');

    // Engaged non-active box with uppercase placeholder `10.10.10.X`
    act(() => {
      useCtfStore.setState({
        machines: [makeBox('upper-x', 'UpperX', '10.10.10.X')],
        activeTargetId: 'upper-x',
      } as never);
    });
    expect(selectActiveTargetIp(useCtfStore.getState())).toBeUndefined();
    const { result: upperResult } = renderHook(() => useEffectiveGlobalVars(STALE_GLOBAL_VARS));
    expect(upperResult.current.targetIp).toBe('');

    // Engaged live HTB box (`isActive: true`) falls back to global RHOST (HTB ToS)
    act(() => {
      useCtfStore.setState({
        machines: [BOUNTY_HACKER, REAL_BOX, LIVE_HTB_BOX],
        activeTargetId: LIVE_HTB_BOX.id,
      } as never);
    });
    expect(selectActiveTargetIp(useCtfStore.getState())).toBeUndefined();
    const { result: liveResult } = renderHook(() => useEffectiveGlobalVars(STALE_GLOBAL_VARS));
    expect(liveResult.current.targetIp).toBe(STALE_IP);

    // Standalone (no target engaged) keeps global RHOST
    act(() => {
      useCtfStore.setState({ activeTargetId: null } as never);
    });
    expect(selectActiveTargetIp(useCtfStore.getState())).toBeUndefined();
    const { result: standaloneResult } = renderHook(() => useEffectiveGlobalVars(STALE_GLOBAL_VARS));
    expect(standaloneResult.current.targetIp).toBe(STALE_IP);
  });

  it('UnifiedHeader and SessionPanel do not show stale global RHOST when engaged box IP is unset', async () => {
    render(
      <MemoryRouter>
        <UnifiedHeader />
      </MemoryRouter>
    );
    // Header must not display stale previous target IP
    expect(screen.queryByText(STALE_IP)).not.toBeInTheDocument();

    await openSessionPanel();
    const rhostInput = screen.getByLabelText('Target IP (RHOST)') as HTMLInputElement;
    expect(rhostInput.value).toBe('');
  });

  it('ChecklistWorkspace renders safe placeholder 10.10.10.X, never stale global RHOST or 10.10.x.x', () => {
    render(<ChecklistWorkspace machine={BOUNTY_HACKER} />);
    expect(document.body.textContent).not.toContain(STALE_IP);
    expect(document.body.textContent).not.toContain('10.10.x.x');
    expect(document.body.textContent).toContain('10.10.10.X');
  });

  it('FloatingPayloadBar shows "IP not set" (never 10.10.x.x or stale IP) and opens QuickAssignIpModal on click for non-active boxes', () => {
    render(<FloatingPayloadBar />);
    expect(document.body.textContent).not.toContain('10.10.x.x');
    expect(document.body.textContent).not.toContain(STALE_IP);
    expect(screen.getByText('(IP not set)')).toBeInTheDocument();

    fireEvent.click(screen.getByText('(IP not set)').closest('button')!);
    expect(useCtfStore.getState().assignIpMachineId).toBe(BOUNTY_HACKER.id);
  });

  it('FloatingPayloadBar uses global RHOST for live HTB boxes and never opens QuickAssignIpModal when unset (HTB ToS)', () => {
    useCtfStore.setState({
      activeTargetId: LIVE_HTB_BOX.id,
      globalVars: { ...STALE_GLOBAL_VARS, targetIp: '' },
    } as never);
    render(<FloatingPayloadBar />);
    expect(screen.getByText('(IP not set)')).toBeInTheDocument();

    fireEvent.click(screen.getByText('(IP not set)').closest('button')!);
    expect(useCtfStore.getState().assignIpMachineId).toBeNull();
  });

  it('SnippetsDrawer resolves {TARGET_IP} to 10.10.10.X instead of 10.10.x.x or stale global RHOST', async () => {
    useCtfStore.setState({ snippetsDrawerOpen: true } as never);
    render(
      <MemoryRouter>
        <SnippetsDrawer />
      </MemoryRouter>
    );
    expect(screen.getByText('nmap -sC 10.10.10.X')).toBeInTheDocument();
    expect(document.body.textContent).not.toContain('10.10.x.x');
    expect(document.body.textContent).not.toContain(STALE_IP);

    fireEvent.click(screen.getByText('Copy'));
    await waitFor(() => {
      expect(navigator.clipboard.writeText).toHaveBeenCalledWith('nmap -sC 10.10.10.X');
    });
  });

  it('EditableIpBadge treats uppercase 10.10.10.X as placeholder (IP not set)', () => {
    render(<EditableIpBadge machineId="m1" initialIp="10.10.10.X" showLabel />);
    expect(screen.getByText('IP not set')).toBeInTheDocument();
  });

  it('CommandPalette uses effective target IP instead of raw stale globalVars.targetIp', () => {
    useCtfStore.setState({ commandPaletteOpen: true } as never);
    const { rerender } = render(
      <MemoryRouter>
        <CommandPalette />
      </MemoryRouter>
    );
    expect(screen.queryByText(new RegExp(STALE_IP.replace(/\./g, '\\.')))).not.toBeInTheDocument();
    expect(screen.getByText(/Copy Active Target IP \(10\.10\.10\.X\)/)).toBeInTheDocument();

    // Engaged box with real IP wins even if globalVars.targetIp is stale
    act(() => {
      useCtfStore.setState({ activeTargetId: REAL_BOX.id } as never);
    });
    rerender(
      <MemoryRouter>
        <CommandPalette />
      </MemoryRouter>
    );
    expect(screen.getByText(new RegExp(`Copy Active Target IP \\(${REAL_IP.replace(/\./g, '\\.')}\\)`))).toBeInTheDocument();
  });

  it('ObsidianMarkdownBody with explicit empty or placeholder targetIp never leaks engaged box IP or 10.10.x.x', () => {
    useCtfStore.setState({ activeTargetId: REAL_BOX.id } as never);
    const { rerender } = render(
      <ObsidianMarkdownBody
        content={'```bash\nnmap {TARGET_IP}\n```'}
        globalVars={STALE_GLOBAL_VARS}
        soundEnabled={false}
        targetIp=""
      />
    );
    expect(document.body.textContent).toContain('nmap 10.10.10.X');
    expect(document.body.textContent).not.toContain(REAL_IP);
    expect(document.body.textContent).not.toContain(STALE_IP);

    rerender(
      <ObsidianMarkdownBody
        content={'```bash\nnmap {TARGET_IP}\n```'}
        globalVars={STALE_GLOBAL_VARS}
        soundEnabled={false}
        targetIp="10.10.x.x"
      />
    );
    expect(document.body.textContent).toContain('nmap 10.10.10.X');
    expect(document.body.textContent).not.toContain('10.10.x.x');
  });

  it('store writes clear stale globalVars.targetIp on non-active unset boxes while protecting isActive HTB boxes', () => {
    // Switching from REAL_BOX to BOUNTY_HACKER clears globalVars.targetIp
    useCtfStore.getState().setActiveTarget(REAL_BOX.id);
    expect(useCtfStore.getState().globalVars.targetIp).toBe(REAL_IP);

    useCtfStore.getState().setActiveTarget(BOUNTY_HACKER.id);
    expect(useCtfStore.getState().globalVars.targetIp).toBe('');
    expect(useCtfStore.getState().assignIpMachineId).toBe(BOUNTY_HACKER.id);

    // Clearing IP via updateMachine on the engaged box also clears globalVars.targetIp
    useCtfStore.getState().setActiveTarget(REAL_BOX.id);
    expect(useCtfStore.getState().globalVars.targetIp).toBe(REAL_IP);
    useCtfStore.getState().updateMachine(REAL_BOX.id, { ip: '' });
    expect(useCtfStore.getState().globalVars.targetIp).toBe('');

    // Moving a non-active placeholder box into recon clears stale globalVars.targetIp
    useCtfStore.setState({
      globalVars: { ...STALE_GLOBAL_VARS, targetIp: STALE_IP },
      assignIpMachineId: null,
    } as never);
    useCtfStore.getState().updateMachineStatus(BOUNTY_HACKER.id, 'recon');
    expect(useCtfStore.getState().globalVars.targetIp).toBe('');
    expect(useCtfStore.getState().assignIpMachineId).toBe(BOUNTY_HACKER.id);

    // Live HTB box (`isActive: true`) must NOT clear globalVars.targetIp or open Assign IP modal
    useCtfStore.setState({
      globalVars: { ...STALE_GLOBAL_VARS, targetIp: STALE_IP },
      assignIpMachineId: null,
    } as never);
    useCtfStore.getState().updateMachineStatus(LIVE_HTB_BOX.id, 'recon');
    expect(useCtfStore.getState().globalVars.targetIp).toBe(STALE_IP);
    expect(useCtfStore.getState().assignIpMachineId).toBeNull();
  });

  it('isPlaceholderIp trims whitespace-only strings and setGlobalVars clearing syncs to engaged non-active box', () => {
    expect(isPlaceholderIp('   ')).toBe(true);
    expect(isPlaceholderIp(' 10.10.10.X ')).toBe(true);
    expect(isPlaceholderIp(' 10.10.11.42 ')).toBe(false);

    useCtfStore.getState().setActiveTarget(REAL_BOX.id);
    expect(useCtfStore.getState().machines.find((m) => m.id === REAL_BOX.id)?.ip).toBe(REAL_IP);

    useCtfStore.getState().setGlobalVars({ targetIp: '' });
    expect(useCtfStore.getState().machines.find((m) => m.id === REAL_BOX.id)?.ip).toBe('');

    // Live HTB box stays untouched when setGlobalVars clears or sets targetIp
    useCtfStore.setState({ activeTargetId: LIVE_HTB_BOX.id } as never);
    useCtfStore.getState().setGlobalVars({ targetIp: REAL_IP });
    expect(useCtfStore.getState().machines.find((m) => m.id === LIVE_HTB_BOX.id)?.ip).toBe('');
  });

  it('QuickAssignIpModal refuses to render for live HTB boxes even if assignIpMachineId is set (HTB ToS)', () => {
    useCtfStore.setState({ assignIpMachineId: LIVE_HTB_BOX.id } as never);
    const { container } = render(<QuickAssignIpModal />);
    expect(container).toBeEmptyDOMElement();
  });

  it('QuickAssignIpModal Keep button dismisses cleanly, suppresses repeat recon/foothold prompts, and does not hijack Enter', () => {
    useCtfStore.setState({ activeTargetId: null, assignIpMachineId: null } as never);
    useCtfStore.getState().setActiveTarget(BOUNTY_HACKER.id);
    expect(useCtfStore.getState().assignIpMachineId).toBe(BOUNTY_HACKER.id);

    render(<QuickAssignIpModal />);
    const keepBtn = screen.getByRole('button', { name: /Keep 10\.10\.x\.x/i });
    expect(keepBtn).toHaveAttribute('type', 'button');

    // Clicking Keep dismisses the modal without triggering a validation error
    fireEvent.click(keepBtn);
    expect(useCtfStore.getState().assignIpMachineId).toBeNull();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    // Moving the same active target into recon/foothold must not nag with QuickAssignIpModal again
    act(() => {
      useCtfStore.getState().updateMachineStatus(BOUNTY_HACKER.id, 'recon');
    });
    expect(useCtfStore.getState().assignIpMachineId).toBeNull();
    act(() => {
      useCtfStore.getState().updateMachineStatus(BOUNTY_HACKER.id, 'foothold');
    });
    expect(useCtfStore.getState().assignIpMachineId).toBeNull();
  });

  it('QuickAssignIpModal handles empty machine.ip cleanly and shows matching error on empty submit', () => {
    const emptyBox = makeBox('custom-empty', 'EmptyBox', '');
    useCtfStore.setState({
      machines: [emptyBox, BOUNTY_HACKER, REAL_BOX],
      activeTargetId: emptyBox.id,
      assignIpMachineId: emptyBox.id,
    } as never);
    render(<QuickAssignIpModal />);
    expect(screen.getByText('No IP assigned yet')).toBeInTheDocument();
    const skipBtn = screen.getByRole('button', { name: 'Skip for now' });
    expect(skipBtn).toBeInTheDocument();

    fireEvent.submit(screen.getByTestId('quick-assign-ip-modal'));
    expect(screen.getByRole('alert')).toHaveTextContent('Skip for now');
  });

  it('QuickAssignIpModal assigning IP to another machine never overwrites the previously active machine IP', () => {
    useCtfStore.setState({
      machines: [BOUNTY_HACKER, REAL_BOX],
      activeTargetId: REAL_BOX.id,
      globalVars: { ...STALE_GLOBAL_VARS, targetIp: REAL_IP },
      assignIpMachineId: BOUNTY_HACKER.id,
    } as never);

    render(<QuickAssignIpModal />);
    fireEvent.change(screen.getByLabelText('Target IP Address'), { target: { value: '10.10.185.92' } });
    fireEvent.submit(screen.getByTestId('quick-assign-ip-modal'));

    const state = useCtfStore.getState();
    expect(state.machines.find((m) => m.id === REAL_BOX.id)?.ip).toBe(REAL_IP);
    expect(state.machines.find((m) => m.id === BOUNTY_HACKER.id)?.ip).toBe('10.10.185.92');
    expect(state.activeTargetId).toBe(BOUNTY_HACKER.id);
    expect(state.globalVars.targetIp).toBe('10.10.185.92');
  });

  it('QuickAssignIpModal offers 1-click reuse of a cleared previous RHOST without leaking it beforehand', () => {
    useCtfStore.setState({
      machines: [BOUNTY_HACKER, REAL_BOX],
      activeTargetId: null,
      globalVars: { ...STALE_GLOBAL_VARS, targetIp: '10.10.185.92' },
      assignIpMachineId: null,
    } as never);

    useCtfStore.getState().setActiveTarget(BOUNTY_HACKER.id);
    // Still cleared until operator opts in
    expect(useCtfStore.getState().globalVars.targetIp).toBe('');
    expect(useCtfStore.getState().assignIpMachineId).toBe(BOUNTY_HACKER.id);

    render(<QuickAssignIpModal />);
    const prevBtn = screen.getByRole('button', { name: /Use previous 10\.10\.185\.92/i });
    fireEvent.click(prevBtn);

    const state = useCtfStore.getState();
    expect(state.machines.find((m) => m.id === BOUNTY_HACKER.id)?.ip).toBe('10.10.185.92');
    expect(state.globalVars.targetIp).toBe('10.10.185.92');
    expect(state.assignIpMachineId).toBeNull();
  });

  it('QuickAssignIpModal rejects placeholder input, preserves paused timer when already active, and clears stale session state on reset/status', () => {
    // 1. Already active target with paused timer: saving IP must NOT unpause timer, and placeholder input is rejected
    useCtfStore.setState({
      machines: [BOUNTY_HACKER, REAL_BOX, LIVE_HTB_BOX],
      activeTargetId: BOUNTY_HACKER.id,
      isTimerRunning: false,
      assignIpMachineId: BOUNTY_HACKER.id,
    } as never);
    render(<QuickAssignIpModal />);

    fireEvent.change(screen.getByLabelText('Target IP Address'), { target: { value: '10.10.x.x' } });
    fireEvent.submit(screen.getByTestId('quick-assign-ip-modal'));
    expect(screen.getByRole('alert')).toHaveTextContent('without "x"');
    expect(useCtfStore.getState().assignIpMachineId).toBe(BOUNTY_HACKER.id);

    fireEvent.change(screen.getByLabelText('Target IP Address'), { target: { value: '10.10.185.99' } });
    fireEvent.submit(screen.getByTestId('quick-assign-ip-modal'));
    expect(useCtfStore.getState().machines.find((m) => m.id === BOUNTY_HACKER.id)?.ip).toBe('10.10.185.99');
    expect(useCtfStore.getState().isTimerRunning).toBe(false);

    // 2. Moving a real-IP or isActive box to recon clears any stale assignIpMachineId
    act(() => {
      useCtfStore.setState({ assignIpMachineId: BOUNTY_HACKER.id } as never);
      useCtfStore.getState().updateMachineStatus(REAL_BOX.id, 'recon');
    });
    expect(useCtfStore.getState().assignIpMachineId).toBeNull();

    act(() => {
      useCtfStore.setState({ assignIpMachineId: BOUNTY_HACKER.id } as never);
      useCtfStore.getState().updateMachineStatus(LIVE_HTB_BOX.id, 'recon');
    });
    expect(useCtfStore.getState().assignIpMachineId).toBeNull();

    // 3. resetSolvesToZero clears any remembered previous RHOST offer
    act(() => {
      useCtfStore.setState({
        machines: [BOUNTY_HACKER, REAL_BOX],
        activeTargetId: null,
        globalVars: { ...STALE_GLOBAL_VARS, targetIp: '10.10.185.92' },
      } as never);
      useCtfStore.getState().setActiveTarget(BOUNTY_HACKER.id);
    });
    expect(getClearedTargetIp(BOUNTY_HACKER.id)).toBe('10.10.185.92');
    act(() => {
      useCtfStore.getState().resetSolvesToZero();
    });
    expect(getClearedTargetIp(BOUNTY_HACKER.id)).toBeNull();
  });

  it('YourDetailsCard, RevShellModal, and FileTransferCheatsheet never leak stale global RHOST for unset engaged boxes', () => {
    const { unmount } = render(<YourDetailsCard tourAnchor="test" />);
    const targetInput = screen.getByLabelText('Target IP Address') as HTMLInputElement;
    expect(targetInput.value).toBe('');
    expect(document.body.textContent).not.toContain(STALE_IP);
    unmount();

    useCtfStore.setState({ revShellModalOpen: true } as never);
    const rev = render(
      <MemoryRouter>
        <RevShellModal />
      </MemoryRouter>
    );
    const rhostInput = screen.getByLabelText('RHOST (Active Target)') as HTMLInputElement;
    expect(rhostInput.value).toBe('');
    rev.unmount();

    render(<FileTransferCheatsheet />);
    expect(document.body.textContent).not.toContain(STALE_IP);
  });
});

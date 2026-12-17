import React from 'react';
import { render, screen, fireEvent, within, act } from '@testing-library/react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { TrackerView } from '../../components/tracker/TrackerView';
import { KanbanBoard } from '../../components/tracker/KanbanBoard';
import { TableView } from '../../components/tracker/TableView';
import { MachineDetailModal } from '../../components/tracker/MachineDetailModal';
import { FilterDrawer } from '../../components/layout/FilterDrawer';
import { useCtfStore } from '../../store/useCtfStore';
import { PortTriageTable } from '../../components/tracker/PortTriageTable';
import * as imageStore from '../../utils/imageStore';
import { imageBackupProvider } from '../../utils/backupImageProvider';
import type { Machine } from '../../types';

function makeMachine(overrides: Partial<Machine> = {}): Machine {
  return {
    id: 'box-1',
    name: 'Lame',
    ip: '10.10.10.3',
    os: 'Linux',
    platform: 'HTB',
    difficulty: 'Easy',
    status: 'recon',
    tags: ['smb', 'samba'],
    certifications: ['OSCP', 'CPTS'],
    roomUrl: '',
    timeSpentSeconds: 90,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides,
  } as Machine;
}

const wrap = (ui: React.ReactElement) => render(<MemoryRouter>{ui}</MemoryRouter>);

describe('Wave 2 lane B - tracker redesign', () => {
  beforeEach(() => {
    useCtfStore.getState().resetFilters();
    useCtfStore.setState({
      machines: [makeMachine(), makeMachine({ id: 'box-2', name: 'Legacy', ip: '10.10.10.4', os: 'Windows', status: 'backlog', certifications: [] })],
      selectedMachineId: null,
      filterDrawerOpen: false,
      soundEnabled: false,
      viewMode: 'kanban',
      activeTargetId: null,
      isCatalogLoaded: true,
    });
  });

  describe('TrackerView toolbar', () => {
    it('keeps one view switcher: the toolbar one is phone-only, the sidebar owns the desktop one', () => {
      wrap(<TrackerView />);
      for (const id of ['view-kanban-mobile', 'view-table-mobile', 'view-grid-mobile']) {
        expect(screen.getByTestId(id)).toBeInTheDocument();
      }
      for (const id of ['view-kanban', 'view-table', 'view-grid', 'view-graph']) {
        expect(screen.queryByTestId(id)).not.toBeInTheDocument();
      }
      expect(screen.getAllByRole('group', { name: 'View mode' })).toHaveLength(1);
      expect(document.getElementById('tracker-search-input')).not.toBeNull();
      expect(document.getElementById('tracker-search-input-mobile')).not.toBeNull();
    });

    it('focus mode hides the sidebar, so the desktop toolbar carries the view switch then', () => {
      useCtfStore.setState({ focusMode: true } as never);
      wrap(<TrackerView />);
      for (const id of ['view-kanban', 'view-table', 'view-grid', 'view-graph']) {
        expect(screen.getByTestId(id)).toBeInTheDocument();
      }
      fireEvent.click(screen.getByTestId('view-graph'));
      expect(useCtfStore.getState().viewMode).toBe('graph');
      useCtfStore.setState({ focusMode: false } as never);
    });

    it('Filters button reports the drawer as expanded the moment it is pressed', () => {
      wrap(<TrackerView />);
      const btn = screen.getAllByRole('button', { name: 'Filters' })[0];
      expect(btn).toHaveAttribute('aria-haspopup', 'dialog');
      expect(btn).toHaveAttribute('aria-expanded', 'false');
      fireEvent.click(btn);
      expect(btn).toHaveAttribute('aria-expanded', 'true');
    });

    it('has no track dropdown in the toolbar and drops OS/difficulty/cert selects too', () => {
      wrap(<TrackerView />);
      expect(document.getElementById('tracker-track-select')).toBeNull();
      expect(screen.queryByRole('combobox', { name: 'Practice track' })).toBeNull();
      expect(screen.queryByRole('button', { name: 'Practice track' })).toBeNull();
      expect(document.getElementById('htb-os-select')).toBeNull();
      expect(document.getElementById('htb-difficulty-select')).toBeNull();
      expect(document.getElementById('tracker-cert-select')).toBeNull();
    });

    it('has no chip row above the grid and shows no track strip while nothing is selected', () => {
      wrap(<TrackerView />);
      expect(screen.queryByRole('group', { name: 'Choose a practice track' })).toBeNull();
      expect(screen.queryByRole('progressbar')).toBeNull();
      expect(screen.getAllByRole('button', { name: 'Tracks' }).length).toBeGreaterThan(0);
    });

    it('filters targets when a track is picked from the Tracks menu, and clears it from the menu', () => {
      wrap(<TrackerView />);
      fireEvent.click(screen.getAllByRole('button', { name: 'Tracks' })[0]);
      fireEvent.click(screen.getByRole('menuitemradio', { name: /OSCP Track/ }));

      expect(useCtfStore.getState().filters.selectedTrack).toBe('tjnull-oscp');
      expect(useCtfStore.getState().filters.selectedTracks).toEqual(['tjnull-oscp']);
      // The track shows on the Tracks button, not as a pill or a strip
      expect(screen.queryByText('Track: OSCP Track')).toBeNull();
      expect(screen.queryByRole('progressbar')).toBeNull();

      fireEvent.click(screen.getAllByRole('button', { name: /^Tracks: OSCP Track/ })[0]);
      fireEvent.click(screen.getByRole('menuitem', { name: 'Clear track' }));
      expect(useCtfStore.getState().filters.selectedTracks).toEqual([]);
    });

    it('the inline x on the Tracks button clears the track', () => {
      useCtfStore.getState().setFilters({ selectedTrack: 'tjnull-oscp', selectedTracks: ['tjnull-oscp'] });
      wrap(<TrackerView />);
      fireEvent.click(screen.getAllByRole('button', { name: 'Clear track' })[0]);
      expect(useCtfStore.getState().filters.selectedTracks).toEqual([]);
      expect(useCtfStore.getState().filters.selectedTrack).toBe('ALL');
      expect(screen.queryByRole('button', { name: 'Clear track' })).toBeNull();
    });

    it('opens the filter drawer from "Pick several…"', () => {
      wrap(<TrackerView />);
      fireEvent.click(screen.getAllByRole('button', { name: 'Tracks' })[0]);
      fireEvent.click(screen.getByRole('menuitem', { name: /Pick several/ }));
      expect(useCtfStore.getState().filterDrawerOpen).toBe(true);
    });

    it('loads several tracks from ?track= and labels the Tracks button "N tracks" without opening the drawer', () => {
      render(
        <MemoryRouter initialEntries={['/tracker?track=tjnull-oscp,nope,cpts-path']}>
          <TrackerView />
        </MemoryRouter>,
      );
      expect(useCtfStore.getState().filters.selectedTracks).toEqual(['tjnull-oscp', 'cpts-path']);
      expect(useCtfStore.getState().filters.selectedTrack).toBe('MULTI');
      expect(useCtfStore.getState().filterDrawerOpen).toBe(false);

      const multi = screen.getAllByRole('button', { name: 'Tracks: 2 selected' })[0];
      expect(multi).toHaveTextContent('2 tracks');
      expect(screen.queryByRole('progressbar')).toBeNull();
      fireEvent.click(multi);
      expect(screen.getAllByRole('menuitemradio', { checked: true })).toHaveLength(2);
      fireEvent.click(screen.getByRole('menuitem', { name: /Pick several/ }));
      expect(useCtfStore.getState().filterDrawerOpen).toBe(true);
    });

    it('still accepts a single track id in ?track=', () => {
      render(
        <MemoryRouter initialEntries={['/tracker?track=cpts-path']}>
          <TrackerView />
        </MemoryRouter>,
      );
      expect(useCtfStore.getState().filters.selectedTracks).toEqual(['cpts-path']);
      expect(useCtfStore.getState().filters.selectedTrack).toBe('cpts-path');
      expect(screen.queryByRole('button', { name: 'Tracks: 2 selected' })).toBeNull();
      expect(screen.getAllByRole('button', { name: /^Tracks: CPTS Track/ }).length).toBeGreaterThan(0);
    });

    it('has no Hide completed toggle: the Unsolved status segment covers it', () => {
      useCtfStore.getState().setFilters({ selectedTrack: 'tjnull-oscp', selectedTracks: ['tjnull-oscp'] });
      wrap(<TrackerView />);
      expect(screen.queryByRole('button', { name: 'Hide completed' })).toBeNull();
      const group = screen.getByRole('group', { name: 'Target status' });
      fireEvent.click(within(group).getByRole('button', { name: 'Unsolved' }));
      expect(useCtfStore.getState().filters.selectedStatus).toBe('UNCOMPLETED');
    });

    it('shows the next track machine as muted inline text that opens its detail', () => {
      useCtfStore.setState({
        machines: [makeMachine({ id: 'thm-kenobi', name: 'Kenobi', platform: 'THM', status: 'backlog', certifications: ['OSCP'] })],
      });
      useCtfStore.getState().setFilters({ selectedTrack: 'tjnull-oscp', selectedTracks: ['tjnull-oscp'] });
      wrap(<TrackerView />);
      expect(screen.queryByRole('region', { name: /track progress/ })).toBeNull();
      const next = screen.getByRole('button', { name: /^Next: Kenobi/ });
      expect(next).toBeInTheDocument();
      // No other filter is active, so no Clear all
      expect(screen.queryByRole('button', { name: /Clear all/i })).toBeNull();
      fireEvent.click(next);
      expect(useCtfStore.getState().selectedMachineId).toBe('thm-kenobi');
    });

    it('omits the Next text without a single track and keeps Clear all for other filters', () => {
      useCtfStore.getState().setFilters({ selectedOs: 'Linux' });
      wrap(<TrackerView />);
      expect(screen.queryByRole('button', { name: /^Next:/ })).toBeNull();
      expect(screen.getByRole('button', { name: /Clear all/i })).toBeInTheDocument();
    });

    it('synchronizes selectedTrack and selectedTracks bidirectionally in useCtfStore', () => {
      const store = useCtfStore.getState();
      
      // Setting single track syncs array
      store.setFilters({ selectedTrack: 'cpts-path' });
      expect(useCtfStore.getState().filters.selectedTrack).toBe('cpts-path');
      expect(useCtfStore.getState().filters.selectedTracks).toEqual(['cpts-path']);

      // Resetting to ALL clears array
      store.setFilters({ selectedTrack: 'ALL', selectedTracks: [] });
      expect(useCtfStore.getState().filters.selectedTrack).toBe('ALL');
      expect(useCtfStore.getState().filters.selectedTracks).toEqual([]);

      // Multiple tracks normalizes selectedTrack to MULTI
      store.setFilters({ selectedTracks: ['tjnull-oscp', 'cpts-path'] });
      expect(useCtfStore.getState().filters.selectedTrack).toBe('MULTI');
      expect(useCtfStore.getState().filters.selectedTracks).toEqual(['tjnull-oscp', 'cpts-path']);
    });

    it('opens the filter drawer from the Filters button and applies OS / difficulty / platform filters from it', async () => {
      wrap(<TrackerView />);
      fireEvent.click(screen.getAllByRole('button', { name: /^Filters/ })[1]);
      expect(useCtfStore.getState().filterDrawerOpen).toBe(true);

      const dialog = await screen.findByRole('dialog', { name: /Advanced filters drawer/i }, { timeout: 10000 });
      fireEvent.click(within(within(dialog).getByRole('group', { name: 'Operating system' })).getByRole('button', { name: 'Windows' }));
      expect(useCtfStore.getState().filters.selectedOs).toBe('Windows');

      fireEvent.click(within(within(dialog).getByRole('group', { name: 'Difficulty' })).getByRole('button', { name: 'Hard' }));
      expect(useCtfStore.getState().filters.selectedDifficulty).toBe('Hard');

      fireEvent.click(within(within(dialog).getByRole('group', { name: 'Platform' })).getByRole('button', { name: 'THM' }));
      expect(useCtfStore.getState().filters.selectedPlatform).toBe('THM');
    });

    it('shows active-filter chips with a Clear all control', () => {
      useCtfStore.getState().setFilters({ selectedOs: 'Linux' });
      wrap(<TrackerView />);
      expect(screen.getByLabelText('Remove filter OS: Linux')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /Clear all/i }));
      expect(useCtfStore.getState().filters.selectedOs).toBe('ALL');
    });

    it('status segmented control writes selectedStatus', () => {
      wrap(<TrackerView />);
      const group = screen.getByRole('group', { name: 'Target status' });
      fireEvent.click(within(group).getByRole('button', { name: 'Foothold' }));
      expect(useCtfStore.getState().filters.selectedStatus).toBe('FOOTHOLD');
    });

    it('empty result state is one sentence plus a reset CTA (no bracketed title)', () => {
      useCtfStore.getState().setFilters({ searchQuery: 'zzz-no-match' });
      wrap(<TrackerView />);
      expect(screen.queryByText(/NO MATCHING TARGETS/)).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: /Reset filters/i }));
      expect(useCtfStore.getState().filters.searchQuery).toBe('');
    });

    it('shows the result count only while filters hide machines', () => {
      wrap(<TrackerView />);
      expect(screen.queryByText(/\d+ of \d+/)).toBeNull();
      act(() => {
        useCtfStore.getState().setFilters({ searchQuery: 'Lame' });
      });
      expect(screen.getAllByText('1 of 2').length).toBeGreaterThan(0);
    });

    it('has no readiness button in the toolbar', () => {
      wrap(<TrackerView />);
      expect(screen.queryByRole('button', { name: 'Toggle readiness panel' })).toBeNull();
      expect(screen.queryByRole('region', { name: 'Readiness summary' })).toBeNull();
    });

    it('offers scan output and bulk import from one Import menu', async () => {
      wrap(<TrackerView />);
      const getImportMenuTrigger = () => {
        const match = screen
          .getAllByRole('button', { name: 'Import' })
          .find((el) => el.getAttribute('aria-haspopup') === 'menu');
        expect(match).toBeDefined();
        return match!;
      };
      const trigger = getImportMenuTrigger();
      expect(trigger).toHaveAttribute('aria-haspopup', 'menu');
      fireEvent.click(trigger);
      const items = screen.getAllByRole('menuitem').map((el) => el.textContent);
      expect(items).toEqual(['Import solved boxes', 'Import machines from CSV', 'Import scan output', 'Bulk import scan records']);

      fireEvent.click(screen.getByRole('menuitem', { name: 'Import scan output' }));
      expect(useCtfStore.getState().reconAutomationModalOpen).toBe(true);

      fireEvent.click(getImportMenuTrigger());
      fireEvent.click(screen.getByRole('menuitem', { name: 'Bulk import scan records' }));
      expect(await screen.findByRole('dialog', { name: 'Import multiple records' }, { timeout: 4000 })).toBeInTheDocument();
    });

    it('keeps the Due for review filter chip removable', () => {
      useCtfStore.getState().setFilters({ searchQuery: 'review:due' });
      wrap(<TrackerView />);
      fireEvent.click(screen.getByLabelText('Remove filter Due for review'));
      expect(useCtfStore.getState().filters.searchQuery).not.toContain('review:due');
    });
  });

  describe('FilterDrawer', () => {
    it('exposes platform, OS and difficulty groups', () => {
      useCtfStore.setState({ filterDrawerOpen: true });
      render(<FilterDrawer />);
      expect(screen.getByRole('group', { name: 'Platform' })).toBeInTheDocument();
      expect(screen.getByRole('group', { name: 'Operating system' })).toBeInTheDocument();
      expect(screen.getByRole('group', { name: 'Difficulty' })).toBeInTheDocument();
    });

    it('holds the Hide empty lanes setting for the Kanban board only', () => {
      useCtfStore.setState({ filterDrawerOpen: true, viewMode: 'kanban' });
      const { unmount } = render(<FilterDrawer />);
      const toggle = screen.getByRole('switch', { name: /Hide empty lanes/ });
      expect(toggle).toHaveAttribute('aria-checked', 'false');
      fireEvent.click(toggle);
      expect(useCtfStore.getState().filters.hideEmptyLanes).toBe(true);
      unmount();

      useCtfStore.setState({ viewMode: 'table' });
      render(<FilterDrawer />);
      expect(screen.queryByRole('switch', { name: /Hide empty lanes/ })).toBeNull();
    });
  });

  describe('KanbanBoard', () => {
    it('renders sentence-case lane titles with plain counts, no brackets', () => {
      wrap(<KanbanBoard filteredMachines={useCtfStore.getState().machines} />);
      expect(screen.getAllByText('Active recon').length).toBeGreaterThan(0);
      expect(screen.queryByText(/\[ \d+ \]/)).toBeNull();
      expect(screen.queryByText('BACKLOG')).toBeNull();
    });

    it('cards keep secondary actions mounted but hover-revealed via opacity only', () => {
      wrap(<KanbanBoard filteredMachines={[makeMachine()]} />);
      const advance = screen.getByRole('button', { name: /Advance Lame to foothold/i });
      const revealWrap = advance.parentElement as HTMLElement;
      expect(revealWrap.className).toContain('opacity-0');
      expect(revealWrap.className).toContain('group-hover:opacity-100');
      expect(revealWrap.className).toContain('group-focus-within:opacity-100');
      expect(revealWrap.className).not.toMatch(/\bhidden\b|invisible|pointer-events-none/);
      expect(screen.getByRole('button', { name: /Toggle user flag for Lame \(currently pending\)/i })).toBeInTheDocument();
    });

    it('caps inline badges at three and groups the rest behind a +N pill', () => {
      wrap(<KanbanBoard filteredMachines={[makeMachine()]} />);
      // Platform + OS + difficulty inline, two certifications overflow
      expect(screen.getByRole('button', { name: /^2 more/ })).toBeInTheDocument();
    });

    it('shows the platform badge first, inline, and absent without a platform', () => {
      const { unmount } = wrap(<KanbanBoard filteredMachines={[makeMachine({ platform: 'THM' })]} />);
      const badge = screen.getByLabelText('Platform: TryHackMe');
      expect(badge).toHaveTextContent('THM');
      expect(screen.queryAllByLabelText('Platform: TryHackMe')).toHaveLength(1);
      unmount();
      wrap(<KanbanBoard filteredMachines={[makeMachine({ platform: '' as never })]} />);
      expect(screen.queryByLabelText(/^Platform:/)).toBeNull();
    });

    it('empty backlog lane offers an Add machine CTA', () => {
      wrap(<KanbanBoard filteredMachines={[makeMachine()]} />);
      fireEvent.click(screen.getByRole('button', { name: /Add machine/i }));
      expect(useCtfStore.getState().newMachineModalOpen).toBe(true);
    });
  });

  describe('TableView below sm', () => {
    const original = window.matchMedia;
    beforeEach(() => {
      window.matchMedia = ((query: string) => ({
        matches: query.includes('max-width: 639px'),
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })) as unknown as typeof window.matchMedia;
    });
    afterEach(() => {
      window.matchMedia = original;
    });

    it('renders the compact phone table (Target, Status, Flags, menu) instead of the wide table', async () => {
      wrap(<TableView filteredMachines={useCtfStore.getState().machines} />);
      expect(await screen.findByTestId('table-compact')).toBeInTheDocument();
      const table = screen.getByRole('table');
      for (const name of ['Target', 'Status', 'Flags']) {
        expect(within(table).getByRole('columnheader', { name: new RegExp(name) })).toBeInTheDocument();
      }
      expect(within(table).getAllByRole('row')).toHaveLength(3);
      expect(screen.getByRole('button', { name: /More actions for Lame/ })).toBeInTheDocument();
    });

    it('sorts by Target from the phone header', async () => {
      wrap(<TableView filteredMachines={useCtfStore.getState().machines} />);
      await screen.findByTestId('table-compact');
      const names = () => screen.getAllByRole('row').slice(1).map((r) => within(r).getAllByRole('checkbox')[0].getAttribute('aria-label'));
      expect(names()).toEqual(['Select Lame', 'Select Legacy']);
      fireEvent.click(screen.getByRole('button', { name: /Sort by Target/ }));
      fireEvent.click(screen.getByRole('button', { name: /Sort by Target, ascending/ }));
      expect(names()).toEqual(['Select Legacy', 'Select Lame']);
    });

    it('selects rows and shows the bulk toolbar', async () => {
      wrap(<TableView filteredMachines={useCtfStore.getState().machines} />);
      await screen.findByTestId('table-compact');
      fireEvent.click(screen.getByRole('checkbox', { name: 'Select Lame' }));
      expect(screen.getByRole('toolbar', { name: /Bulk actions/ })).toHaveTextContent('1');
      fireEvent.click(screen.getByRole('checkbox', { name: /Select all 2 filtered targets/ }));
      expect(screen.getByRole('toolbar', { name: /Bulk actions/ })).toHaveTextContent('2');
    });

    it('toggles flags from the pill and the row menu, and moves stage from the menu', async () => {
      // TableView takes its rows as a prop, so a store change reaches it through a re-render.
      const ui = () => <MemoryRouter><TableView filteredMachines={useCtfStore.getState().machines} /></MemoryRouter>;
      const { rerender } = render(ui());
      await screen.findByTestId('table-compact');
      const userFlag = () => Boolean(useCtfStore.getState().machines.find((m) => m.id === 'box-1')?.userPwnedAt);
      fireEvent.click(screen.getByRole('button', { name: /Toggle user flag for Lame/ }));
      expect(userFlag()).toBe(true);
      rerender(ui());
      fireEvent.click(screen.getByRole('button', { name: /More actions for Lame/ }));
      fireEvent.click(screen.getByRole('menuitem', { name: /Clear user flag for Lame/ }));
      expect(userFlag()).toBe(false);
      // Capturing the user flag already moved Lame from recon to foothold, so the next stage is System pwned.
      rerender(ui());
      fireEvent.click(screen.getByRole('button', { name: /More actions for Lame/ }));
      fireEvent.click(screen.getByRole('menuitem', { name: /Move Lame to System pwned/ }));
      expect(useCtfStore.getState().machines.find((m) => m.id === 'box-1')?.status).toBe('root');
    });
  });

  describe('MachineDetailModal', () => {
    beforeEach(() => {
      useCtfStore.setState({ selectedMachineId: 'box-1' });
    });

    it('renders the lifecycle as a stepper and keeps status handlers wired', () => {
      wrap(<MachineDetailModal />);
      const steps = screen.getByRole('list', { name: 'Attack lifecycle status' });
      const current = within(steps).getByRole('button', { name: /Recon/ });
      expect(current).toHaveAttribute('aria-current', 'step');
      fireEvent.click(within(steps).getByRole('button', { name: /Foothold/ }));
      expect(useCtfStore.getState().machines.find((m) => m.id === 'box-1')?.status).toBe('foothold');
    });

    it('groups sections in a tablist and switches tabs', () => {
      wrap(<MachineDetailModal />);
      const tablist = screen.getByRole('tablist', { name: 'Machine detail sections' });
      const checklistTab = within(tablist).getByRole('tab', { name: /Checklist/ });
      expect(within(tablist).getByRole('tab', { name: /Overview/ })).toHaveAttribute('aria-selected', 'true');
      act(() => {
        fireEvent.click(checklistTab);
      });
      expect(checklistTab).toHaveAttribute('aria-selected', 'true');
    });
  });

  describe('Port triage tcp/udp independence (regression)', () => {
    it('keeps 53/tcp and 53/udp triage rows independent while legacy numeric keys stay readable', () => {
      const machine = makeMachine({
        id: 'box-triage',
        services: [
          { port: 53, protocol: 'tcp', state: 'open', service: 'dns' },
          { port: 53, protocol: 'udp', state: 'open', service: 'dns' },
        ],
        // Legacy numeric row (pre-fix data) must still render as the tcp fallback.
        portTriage: { '53': { status: 'checking', note: 'legacy tcp note' } },
      });
      useCtfStore.setState({ machines: [machine] });
      wrap(<PortTriageTable machine={machine} />);

      // Both protocol rows render, and the legacy note is visible via fallback on both
      // rows until udp gets its own composite entry.
      expect(screen.getByText('53/tcp')).toBeTruthy();
      expect(screen.getByText('53/udp')).toBeTruthy();
      expect(screen.getAllByDisplayValue('legacy tcp note')).toHaveLength(2);

      const store = useCtfStore.getState();
      store.setPortTriage('box-triage', '53/tcp', { status: 'key_vector', note: 'tcp zone transfer' });
      store.setPortTriage('box-triage', '53/udp', { status: 'dead_end', note: 'udp filtered' });

      const updated = useCtfStore.getState().machines.find((m) => m.id === 'box-triage')!;
      expect(updated.portTriage?.['53/tcp']).toMatchObject({ status: 'key_vector' });
      expect(updated.portTriage?.['53/udp']).toMatchObject({ status: 'dead_end' });
      expect(updated.portTriage?.['53/tcp']?.note).not.toBe(updated.portTriage?.['53/udp']?.note);
    });

    it('truncates triage notes to 2000 chars', () => {
      useCtfStore.setState({ machines: [makeMachine({ id: 'box-triage-2' })] });
      useCtfStore.getState().setPortTriage('box-triage-2', '80/tcp', { note: 'x'.repeat(5000) });
      const updated = useCtfStore.getState().machines.find((m) => m.id === 'box-triage-2')!;
      expect(updated.portTriage?.['80/tcp']?.note).toHaveLength(2000);
    });
  });

  describe('Backup image restore atomicity (regression)', () => {
    it('aborts with zero writes when any image payload is corrupt', async () => {
      const putSpy = vi.spyOn(imageStore, 'putImage').mockResolvedValue(undefined);
      try {
        useCtfStore.setState({ currentProfileId: 'atomic-test' } as never);
        const good = { id: 'good', mime: 'image/webp', data: btoa('hello-bytes') };
        const corrupt = { id: 'evil', mime: 'image/png', data: '!!!not-valid-base64!!!' };
        await expect(imageBackupProvider.restoreImages([good, corrupt])).rejects.toThrow();
        expect(putSpy).not.toHaveBeenCalled();
      } finally {
        putSpy.mockRestore();
      }
    });
  });
});

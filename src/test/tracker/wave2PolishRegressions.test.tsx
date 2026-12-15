import { render, screen, act, fireEvent, cleanup } from '@testing-library/react';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import fs from 'node:fs';
import path from 'node:path';

vi.mock('../../components/tracker/KanbanBoard', () => ({
  KanbanBoard: () => <div data-testid="mock-kanban" />,
}));
vi.mock('../../components/tracker/GridView', () => ({
  GridView: () => <div data-testid="mock-grid" />,
}));

import { ChecklistWorkspace } from '../../components/checklist/ChecklistWorkspace';
import { TrackerView } from '../../components/tracker/TrackerView';
import { ExamSimulatorPage } from '../../pages/ExamSimulatorPage';
import { NewMachineModal } from '../../components/tracker/NewMachineModal';
import { ReconAutomationModal } from '../../components/automation/ReconAutomationModal';
import { OperatorProfileModal } from '../../components/auth/OperatorProfileModal';
import { MethodologyPage } from '../../pages/MethodologyPage';
import { exportStandaloneHtmlReport } from '../../utils/examReportGenerator';
import { useCtfStore } from '../../store/useCtfStore';
import { useAuthStore } from '../../store/useAuthStore';
import { checkpointTimerAndFlush } from '../../store/ctfStore';
import * as resilientStorage from '../../utils/resilientStorage';
import { useExamStore } from '../../store/examStore';
import type { Machine } from '../../types';

const sampleChecklistMachine = {
  id: 'wave2-checklist-box',
  name: 'Wave2Box',
  ip: '10.10.11.42',
  os: 'Linux',
  platform: 'HTB',
  difficulty: 'Easy',
  status: 'recon',
  tags: ['Web'],
  certifications: [],
  openPorts: [80],
  timeSpentSeconds: 3600,
  checklist: {
    openPorts: [80],
    activeItemId: 'p01-fast-syn',
    itemsState: {
      'p01-fast-syn': {
        status: 'in_progress' as const,
        startedAt: Date.now() - 40 * 60 * 1000,
        notes: 'Captured HTTP header',
      },
    },
  },
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
} as unknown as Machine;

describe('Wave 2 Task 2.2: Checklist, ExamSimulator & TrackerView polish', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('ChecklistWorkspace removes animate-bounce, swaps emoji Note for Lucide icon, and labels status buttons', () => {
    const { container } = render(<ChecklistWorkspace machine={sampleChecklistMachine} />);

    // No animate-bounce anywhere inside ChecklistWorkspace (including rabbit-hole warning)
    expect(container.querySelector('.animate-bounce')).toBeNull();

    // No emoji in Note toggle button; renders accessible text "Note" with an SVG icon
    expect(screen.queryByText(/📝/)).not.toBeInTheDocument();
    const noteButtons = screen.getAllByRole('button', { name: /^Note$/ });
    expect(noteButtons.length).toBeGreaterThan(0);
    expect(noteButtons[0].querySelector('svg')).not.toBeNull();

    // Status cycle buttons carry explicit accessible labels
    expect(
      screen.getByRole('button', { name: /Cycle status for Fast SYN Scan/i }),
    ).toBeInTheDocument();

    // Phase accordion uses CSS grid-rows instead of Framer Motion height:auto
    expect(container.querySelector('[class*="grid-rows-[1fr]"]')).not.toBeNull();
  });

  it('ExamSimulatorPage refreshes pacing velocity when elapsed minute bucket advances', () => {
    useExamStore.getState().startExam('OSCP');
    const now = Date.now();
    // Simulate 5 minutes elapsed (warming up: needs 10 min)
    useExamStore.setState({
      status: 'running',
      startedAt: now - 5 * 60 * 1000,
      examExpiresAt: now + (24 * 60 - 5) * 60 * 1000,
      totalDurationSeconds: 24 * 3600,
      remainingSeconds: 24 * 3600 - 5 * 60,
    });

    render(
      <MemoryRouter>
        <ExamSimulatorPage />
      </MemoryRouter>,
    );

    expect(screen.getByTestId('exam-pace-hint')).toHaveTextContent(/warming up/i);

    // Advance elapsed time past the 10-minute warmup window without changing boxes
    act(() => {
      useExamStore.setState({
        startedAt: now - 15 * 60 * 1000,
        examExpiresAt: now + (24 * 60 - 15) * 60 * 1000,
        remainingSeconds: 24 * 3600 - 15 * 60,
      });
    });

    expect(screen.getByTestId('exam-pace-hint')).toHaveTextContent(/pts \/ hr current/i);
  });

  it('TrackerView performs debounced 2-way URLSearchParams filter sync while preserving non-filter params', () => {
    vi.useFakeTimers();
    useCtfStore.getState().resetFilters();
    useCtfStore.setState({
      isCatalogLoaded: true,
      machines: [sampleChecklistMachine],
    });

    let latestSearch = '';
    const LocationProbe = () => {
      latestSearch = useLocation().search;
      return null;
    };

    render(
      <MemoryRouter initialEntries={['/tracker?target=Wave2Box']}>
        <Routes>
          <Route
            path="/tracker"
            element={
              <>
                <TrackerView />
                <LocationProbe />
              </>
            }
          />
        </Routes>
      </MemoryRouter>,
    );

    act(() => {
      useCtfStore.getState().setFilters({
        searchQuery: 'kerberos',
        selectedPlatform: 'HTB',
        selectedDifficulty: 'Hard',
      });
    });

    // Debounced 250ms before writing URL
    expect(latestSearch).toBe('?target=Wave2Box');

    act(() => {
      vi.advanceTimersByTime(300);
    });

    const synced = new URLSearchParams(latestSearch);
    expect(synced.get('target')).toBe('Wave2Box');
    expect(synced.get('search')).toBe('kerberos');
    expect(synced.get('platform')).toBe('HTB');
    expect(synced.get('difficulty')).toBe('Hard');

    // Resetting filters clears filter params while still keeping ?target=
    act(() => {
      useCtfStore.getState().resetFilters();
    });
    act(() => {
      vi.advanceTimersByTime(300);
    });

    expect(latestSearch).toBe('?target=Wave2Box');
  });

  it('TrackerView does not clobber user filter edits when machines/catalog update after landing on a filtered URL', () => {
    vi.useFakeTimers();
    useCtfStore.getState().resetFilters();
    useCtfStore.setState({
      isCatalogLoaded: false,
      machines: [sampleChecklistMachine],
    });

    let latestSearch = '';
    const LocationProbe = () => {
      latestSearch = useLocation().search;
      return null;
    };

    render(
      <MemoryRouter initialEntries={['/tracker?platform=HTB']}>
        <Routes>
          <Route
            path="/tracker"
            element={
              <>
                <TrackerView />
                <LocationProbe />
              </>
            }
          />
        </Routes>
      </MemoryRouter>,
    );

    expect(useCtfStore.getState().filters.selectedPlatform).toBe('HTB');

    // User switches platform to THM and catalog finishes loading before the 250ms URL debounce fires
    act(() => {
      useCtfStore.getState().setFilters({ selectedPlatform: 'THM' });
      useCtfStore.setState({
        isCatalogLoaded: true,
        machines: [sampleChecklistMachine, { ...sampleChecklistMachine, id: 'wave2-second-box', name: 'SecondBox' }],
      });
    });

    // User filter MUST stay THM (never clobbered back to HTB)
    expect(useCtfStore.getState().filters.selectedPlatform).toBe('THM');

    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(new URLSearchParams(latestSearch).get('platform')).toBe('THM');
  });

  it('checkpointTimerAndFlush awaits IndexedDB workspace save before resolving (Tauri shutdown ack)', async () => {
    let resolveIdb!: (saved: boolean) => void;
    const idbDeferred = new Promise<boolean>((resolve) => {
      resolveIdb = resolve;
    });
    const saveSpy = vi.spyOn(resilientStorage, 'saveWorkspaceToIdb').mockReturnValue(idbDeferred);
    useCtfStore.setState({ currentProfileId: 'usr_test_flush' });

    let settled = false;
    const flushPromise = checkpointTimerAndFlush().then(() => {
      settled = true;
    });

    await Promise.resolve();
    expect(saveSpy).toHaveBeenCalled();
    expect(settled).toBe(false);

    resolveIdb(true);
    await flushPromise;
    expect(settled).toBe(true);
    saveSpy.mockRestore();
  });
});

describe('M1/M2 UI Craft & Detector Regressions', () => {
  afterEach(() => {
    cleanup();
    useCtfStore.setState({
      newMachineModalOpen: false,
      reconAutomationModalOpen: false,
    });
    useAuthStore.setState({ operatorProfileModalOpen: false });
  });

  it('NewMachineModal renders Lucide Flag icon on Pro Lab presets instead of literal flag emoji', () => {
    useCtfStore.setState({ newMachineModalOpen: true });
    render(
      <MemoryRouter>
        <NewMachineModal />
      </MemoryRouter>,
    );

    const proLabRadio = screen.getByRole('radio', { name: /Pro Lab/i });
    fireEvent.click(proLabRadio);

    const presetsGroup = screen.getByRole('group', { name: 'Official HTB Pro Lab Presets' });
    expect(presetsGroup.textContent).not.toContain('🚩');
    const firstPreset = presetsGroup.querySelector('button');
    expect(firstPreset?.querySelector('svg')).not.toBeNull();
  });

  it('MethodologyPage renders SegmentedControl tablist and avoids literal X characters on close triggers', () => {
    const { container } = render(
      <MemoryRouter>
        <MethodologyPage />
      </MemoryRouter>,
    );

    const tablist = screen.getByRole('tablist', { name: 'Methodology views' });
    expect(tablist).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Live checklist/i })).toBeInTheDocument();
    expect(container.textContent).not.toContain('✕');
  });

  it('ReconAutomationModal renders without animate-bounce utility classes', () => {
    useCtfStore.setState({ reconAutomationModalOpen: true });
    render(
      <MemoryRouter>
        <ReconAutomationModal />
      </MemoryRouter>,
    );

    const dialog = screen.getByRole('dialog');
    expect(dialog.querySelector('.animate-bounce')).toBeNull();
    expect(document.body.querySelector('.animate-bounce')).toBeNull();
  });

  it('OperatorProfileModal renders SegmentedControl tablist without border-b-2 tabs', () => {
    useAuthStore.setState({ operatorProfileModalOpen: true });
    render(
      <MemoryRouter>
        <OperatorProfileModal />
      </MemoryRouter>,
    );

    const tablist = screen.getByRole('tablist', { name: 'Operator profile sections' });
    expect(tablist).toBeInTheDocument();
    expect(tablist.querySelectorAll('.border-b-2').length).toBe(0);
  });

  it('examReportGenerator outputs clean full-border blockquote CSS without border-left: 3px side-tab', () => {
    const html = exportStandaloneHtmlReport('# Report\n\n> **Note:** Clean formatting');
    expect(html).not.toMatch(/border-left:\s*3px/i);
    expect(html).toContain('blockquote');
  });

  it('WriteupStudio and TourRunner eliminate literal book emoji and rounded border-t-2/b-2 corner spans', () => {
    const writeupSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/writeup/WriteupStudio.tsx'),
      'utf8',
    );
    expect(writeupSrc).not.toContain('### 📚 Notes:');

    const tourSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/onboarding/TourRunner.tsx'),
      'utf8',
    );
    expect(tourSrc).not.toMatch(/border-[tb]-2/);
  });
});

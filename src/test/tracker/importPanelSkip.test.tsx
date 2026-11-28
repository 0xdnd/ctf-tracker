import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { TrackerView, IMPORT_PANEL_HINT_ID } from '../../components/tracker/TrackerView';
import { useOnboardingStore } from '../../onboarding/useOnboardingStore';
import { useCtfStore } from '../../store/useCtfStore';
import type { Machine } from '../../types';

vi.mock('canvas-confetti', () => ({ default: vi.fn() }));

// Pre-warm lazy chunks loaded by TrackerView so cold-worker transform latency never trips findBy* default timeouts.
beforeAll(async () => {
  await Promise.all([
    import('../../components/import/ImportPanels'),
    import('../../components/tracker/KanbanBoard'),
  ]);
});

const box = (id: string, name: string): Machine =>
  ({
    id, name, ip: '10.10.10.3', os: 'Linux', platform: 'HTB', difficulty: 'Easy', status: 'backlog',
    tags: [], certifications: [], timeSpentSeconds: 0,
    createdAt: '2024-01-01T00:00:00.000Z', updatedAt: '2024-01-01T00:00:00.000Z',
  }) as Machine;

const view = (url: string) => (
  <MemoryRouter initialEntries={[url]}>
    <TrackerView />
  </MemoryRouter>
);

beforeEach(() => {
  window.localStorage.clear();
  useCtfStore.getState().resetFilters();
  useCtfStore.setState({
    machines: [box('htb-lame', 'Lame'), box('htb-forest', 'Forest')],
    isDeepStorageLoaded: true,
    loadCatalog: vi.fn(),
    selectedMachineId: null,
    soundEnabled: false,
    viewMode: 'kanban',
  } as never);
  useOnboardingStore.setState({
    tourDone: false, dismissedHints: [], tipsOff: true, tourActive: false, stepIndex: 0, tourStepIds: [],
    guide: null, finishedGuide: null, handsOn: null,
  });
});
afterEach(cleanup);

describe('tracker import card skip', () => {
  it('shows with nothing solved, skip hides it for good, ?import=1 brings it back', async () => {
    const first = render(view('/tracker'));
    // A first visit gets the one-row banner; the form is behind its Import button.
    expect(await screen.findByTestId('import-banner')).toBeInTheDocument();
    expect(screen.queryByTestId('paste-import-panel')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Skip, I'm starting fresh/ }));
    // The card folds away first (about 220 ms), then unmounts.
    await waitFor(() => expect(screen.queryByTestId('import-banner')).not.toBeInTheDocument());
    expect(useOnboardingStore.getState().dismissedHints).toContain(IMPORT_PANEL_HINT_ID);

    first.unmount();
    render(view('/tracker'));
    await Promise.resolve();
    expect(screen.queryByTestId('import-banner')).not.toBeInTheDocument();
    expect(screen.queryByTestId('paste-import-panel')).not.toBeInTheDocument();
    cleanup();

    render(view('/tracker?import=1'));
    expect(await screen.findByTestId('paste-import-panel')).toBeInTheDocument();
  });

  it('?import=1&csv=1 opens the CSV importer under the paste card, and the Import menu has an entry for it', async () => {
    render(view('/tracker?import=1&csv=1'));
    expect(await screen.findByTestId('csv-import-panel', {}, { timeout: 10000 })).toBeInTheDocument();
    expect(screen.getByTestId('paste-import-panel')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText(/^CSV file/)).toHaveFocus());
    fireEvent.click(screen.getAllByRole('button', { name: 'Import' })[0]);
    expect(screen.getByRole('menuitem', { name: 'Import machines from CSV' })).toBeInTheDocument();
  });

  it('the Import menu entry brings the card back after a skip', async () => {
    render(view('/tracker'));
    fireEvent.click(await screen.findByRole('button', { name: /Skip, I'm starting fresh/ }));
    await waitFor(() => expect(screen.queryByTestId('import-banner')).not.toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: 'Import' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Import solved boxes' }));
    expect(await screen.findByTestId('paste-import-panel')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText(/Box names/)).toHaveFocus());
  });
});

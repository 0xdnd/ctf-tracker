import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, beforeEach } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { MachineDetailModal } from '../../components/tracker/MachineDetailModal';
import { TargetDetailPage } from '../../pages/TargetDetailPage';
import { Modal } from '../../components/common/Modal';
import { useCtfStore } from '../../store/useCtfStore';

const sampleMachine = {
  id: 'htb-consolidation-box',
  name: 'ConsolidationHost',
  ip: '10.10.11.201',
  os: 'Linux' as const,
  platform: 'HTB' as const,
  difficulty: 'Medium' as const,
  status: 'recon' as const,
  tags: ['Web', 'AD'],
  certifications: [],
  hint: 'Check Kerberos delegation on SPN.',
  timeSpentSeconds: 90,
  quickNotes: 'Found port 88 open.',
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

describe('Wave 1 target detail consolidation and ref-counted body scroll lock', () => {
  beforeEach(() => {
    document.body.style.overflow = '';
    useCtfStore.setState({
      isCatalogLoaded: true,
      machines: [sampleMachine],
      selectedMachineId: sampleMachine.id,
      activeTargetId: null,
      soundEnabled: false,
    });
  });

  it('keeps body scroll locked when a nested <Modal> closes while MachineDetailModal stays open', () => {
    const { rerender, unmount } = render(
      <MemoryRouter>
        <MachineDetailModal />
        <Modal open={true} onClose={() => {}} ariaLabel="Nested confirm">
          <div>Nested Content</div>
        </Modal>
      </MemoryRouter>,
    );

    expect(document.body.style.overflow).toBe('hidden');

    // Close the nested modal while MachineDetailModal remains mounted and open
    rerender(
      <MemoryRouter>
        <MachineDetailModal />
        <Modal open={false} onClose={() => {}} ariaLabel="Nested confirm">
          <div>Nested Content</div>
        </Modal>
      </MemoryRouter>,
    );

    expect(document.body.style.overflow).toBe('hidden');

    // Closing MachineDetailModal restores original body overflow cleanly
    unmount();
    expect(document.body.style.overflow).toBe('');
  });

  it('does not lock body scroll when selectedMachineId does not resolve to a machine', () => {
    useCtfStore.setState({ selectedMachineId: 'non-existent-id' });
    const { unmount } = render(
      <MemoryRouter>
        <MachineDetailModal />
      </MemoryRouter>,
    );
    expect(document.body.style.overflow).toBe('');
    unmount();
    expect(document.body.style.overflow).toBe('');
  });

  it('preserves shared flags, hints, tags, and field notes behavior in TargetDetailPage', () => {
    useCtfStore.setState({ selectedMachineId: null });
    render(
      <MemoryRouter initialEntries={['/target/htb-consolidation-box']}>
        <Routes>
          <Route path="/target/:id" element={<TargetDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByTestId('tab-flags'));

    // Flags
    fireEvent.change(screen.getByLabelText('Enter user flag'), { target: { value: 'HTB{user_flag_1}' } });
    expect(useCtfStore.getState().machines[0].userFlag).toBe('HTB{user_flag_1}');

    // Hint reveal toggle
    fireEvent.click(screen.getByRole('button', { name: 'Reveal Hint' }));
    expect(screen.getByRole('button', { name: 'Hide Hint' })).toBeInTheDocument();

    // Add and remove tag
    fireEvent.change(screen.getByLabelText('Add vector tag'), { target: { value: 'Kerberoast' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(useCtfStore.getState().machines[0].tags).toContain('Kerberoast');

    fireEvent.click(screen.getByRole('button', { name: 'Remove tag Kerberoast' }));
    expect(useCtfStore.getState().machines[0].tags).not.toContain('Kerberoast');

    // E2E contract label for field notes on TargetDetailPage
    const fieldNotes = screen.getByLabelText('Tactical field notes') as HTMLTextAreaElement;
    expect(fieldNotes.value).toBe('Found port 88 open.');
  });
});

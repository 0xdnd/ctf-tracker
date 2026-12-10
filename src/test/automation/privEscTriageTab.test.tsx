// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { PrivEscTriageTab } from '../../components/automation/PrivEscTriageTab';
import { TargetReconDropzone } from '../../components/tracker/TargetReconDropzone';
import { SAMPLE_LINPEAS_ANSI, SAMPLE_WINPEAS_WHOAMI } from '../../components/automation/privescSamples';
import { useCtfStore } from '../../store/useCtfStore';
import type { Machine } from '../../types';

const makeTarget = (overrides: Partial<Machine> = {}): Machine => ({
  id: 'htb-lab-1',
  name: 'LabTarget',
  ip: '10.10.10.99',
  os: 'Linux',
  platform: 'HTB',
  difficulty: 'Medium',
  status: 'foothold',
  tags: [],
  certifications: [],
  timeSpentSeconds: 0,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
  ...overrides,
});

describe('PrivEscTriageTab & transient handoff', () => {
  beforeEach(() => {
    useCtfStore.getState().setReconAutomationModalOpen(false);
  });

  it('loads Sample LinPEAS, shows full paths, and applies only opted-in items to target', () => {
    let text = '';
    const onRawTextChange = vi.fn((next: string) => {
      text = next;
    });
    const onAddFinding = vi.fn(() => 'f-1');
    const onAddCredential = vi.fn(() => 'c-1');
    const onUpdateMachine = vi.fn();
    const target = makeTarget({ openPorts: [22, 80] });

    const { rerender } = render(
      <PrivEscTriageTab
        rawText={text}
        onRawTextChange={onRawTextChange}
        targetMachine={target}
        isTargetFrozen={false}
        soundEnabled={false}
        onAddFinding={onAddFinding}
        onAddCredential={onAddCredential}
        onUpdateMachine={onUpdateMachine}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Sample LinPEAS/i }));
    expect(onRawTextChange).toHaveBeenCalledTimes(1);

    rerender(
      <PrivEscTriageTab
        rawText={text}
        onRawTextChange={onRawTextChange}
        targetMachine={target}
        isTargetFrozen={false}
        soundEnabled={false}
        onAddFinding={onAddFinding}
        onAddCredential={onAddCredential}
        onUpdateMachine={onUpdateMachine}
      />
    );

    expect(screen.getByText(/Full Path: \/usr\/local\/bin\/python3\.11/)).toBeInTheDocument();
    expect(screen.getAllByText(/Why full path matters:/i).length).toBeGreaterThan(0);

    // Default opt-ins: Findings=ON, Ports=ON, Creds=OFF, SummaryNote=OFF
    fireEvent.click(screen.getByRole('button', { name: /Apply Checked to LabTarget/i }));
    expect(onAddFinding).toHaveBeenCalled();
    expect(onAddCredential).not.toHaveBeenCalled();
    expect(onUpdateMachine).toHaveBeenCalledWith('htb-lab-1', { openPorts: [22, 80, 3306, 8080] });

    // Opt-in Creds + Compact Summary Note (must NOT dump raw PEAS log)
    fireEvent.click(screen.getByLabelText(/Loot Creds/i));
    fireEvent.click(screen.getByLabelText(/Compact Notes Summary/i));
    fireEvent.click(screen.getByRole('button', { name: /Apply Checked to LabTarget/i }));

    expect(onAddCredential).toHaveBeenCalledWith(
      expect.objectContaining({
        username: 'DB_PASSWORD',
        secret: 'LabDemoPassword2026!',
        sourceMachineId: 'htb-lab-1',
      })
    );
    const lastPatch = onUpdateMachine.mock.calls.at(-1)?.[1] as Partial<Machine>;
    expect(lastPatch.quickNotes).toContain('PrivEsc Triage Summary');
    expect(lastPatch.quickNotes).not.toContain('╔══════════╣');
  });

  it('blocks applying changes to frozen or active HTB targets', () => {
    const onAddFinding = vi.fn(() => 'f-1');
    const onAddCredential = vi.fn(() => 'c-1');
    const onUpdateMachine = vi.fn();

    render(
      <PrivEscTriageTab
        rawText="User bob may run the following commands on box:\n(root) NOPASSWD: /usr/bin/find"
        onRawTextChange={vi.fn()}
        targetMachine={makeTarget({ isActive: true })}
        isTargetFrozen={false}
        soundEnabled={false}
        onAddFinding={onAddFinding}
        onAddCredential={onAddCredential}
        onUpdateMachine={onUpdateMachine}
      />
    );

    const applyBtn = screen.getByRole('button', { name: /Active Box Protected/i });
    expect(applyBtn).toBeDisabled();
  });

  it('supports searching the Full-Path Binary Reference with a custom path override', () => {
    render(
      <PrivEscTriageTab
        rawText=""
        onRawTextChange={vi.fn()}
        targetMachine={makeTarget()}
        isTargetFrozen={false}
        soundEnabled={false}
        onAddFinding={vi.fn(() => '')}
        onAddCredential={vi.fn(() => '')}
        onUpdateMachine={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Full-Path Binary Reference/i }));
    const searchInput = screen.getByLabelText(/Search Unix binary or paste full path/i);
    fireEvent.change(searchInput, { target: { value: '/usr/local/bin/python3.11' } });

    expect(screen.getByRole('heading', { name: '/usr/local/bin/python3.11' })).toBeInTheDocument();
    expect(screen.getByText(/Custom Non-Standard Path/i)).toBeInTheDocument();
    expect(screen.getByText(/Matched python3\.11 → python3/i)).toBeInTheDocument();
  });

  it('clears transient reconHandoff when ReconAutomationModal closes without persisting to localStorage', () => {
    useCtfStore.getState().openReconAutomationWithHandoff({
      tab: 'privesc',
      text: 'LINPEAS_SECRET_PAYLOAD_SHOULD_NOT_PERSIST',
      machineId: 'htb-lab-1',
    });
    expect(useCtfStore.getState().reconAutomationModalOpen).toBe(true);
    expect(useCtfStore.getState().reconHandoff?.tab).toBe('privesc');

    const stored = window.localStorage.getItem('zerobox-tactical-store') || '';
    expect(stored).not.toContain('LINPEAS_SECRET_PAYLOAD_SHOULD_NOT_PERSIST');

    useCtfStore.getState().setReconAutomationModalOpen(false);
    expect(useCtfStore.getState().reconHandoff).toBeNull();
  });

  it('hands off LinPEAS and WinPEAS from TargetReconDropzone without triggering raw-ports or persisting rawScanOutput', () => {
    const onUpdateMachine = vi.fn();
    const target = makeTarget({ id: 'htb-drop-target', name: 'DropBox', status: 'foothold' });

    render(<TargetReconDropzone machine={target} onUpdateMachine={onUpdateMachine} soundEnabled={false} />);

    // Switch to paste mode and paste SAMPLE_LINPEAS_ANSI
    fireEvent.click(screen.getByRole('button', { name: /Paste Scan Output/i }));
    const textarea = screen.getByPlaceholderText(/Paste raw Nmap/i);
    fireEvent.change(textarea, { target: { value: SAMPLE_LINPEAS_ANSI } });
    fireEvent.click(screen.getByRole('button', { name: /Parse & Apply Scan/i }));

    expect(onUpdateMachine).not.toHaveBeenCalled();
    expect(screen.getByText(/LinPEAS Audit Output/i)).toBeInTheDocument();

    // Clicking Open PrivEsc Triage populates transient handoff
    fireEvent.click(screen.getByRole('button', { name: /Open PrivEsc Triage/i }));
    expect(useCtfStore.getState().reconAutomationModalOpen).toBe(true);
    expect(useCtfStore.getState().reconHandoff).toMatchObject({
      tab: 'privesc',
      machineId: 'htb-drop-target',
    });

    // Also verify WinPEAS hands off cleanly without calling onUpdateMachine
    useCtfStore.getState().setReconAutomationModalOpen(false);
    fireEvent.change(textarea, { target: { value: SAMPLE_WINPEAS_WHOAMI } });
    fireEvent.click(screen.getByRole('button', { name: /Parse & Apply Scan/i }));
    expect(onUpdateMachine).not.toHaveBeenCalled();
    expect(screen.getByText(/WinPEAS Audit Output/i)).toBeInTheDocument();
  });

  it('leads the vim finding with the next-step command and keeps Verify & fix closed', () => {
    let text = '';
    const onRawTextChange = vi.fn((next: string) => {
      text = next;
    });
    const props = {
      onRawTextChange,
      targetMachine: makeTarget(),
      isTargetFrozen: false,
      soundEnabled: false,
      onAddFinding: vi.fn(() => 'f-1'),
      onAddCredential: vi.fn(() => 'c-1'),
      onUpdateMachine: vi.fn(),
    };
    const { rerender, container } = render(<PrivEscTriageTab rawText={text} {...props} />);
    fireEvent.click(screen.getByRole('button', { name: /Sample LinPEAS/i }));
    rerender(<PrivEscTriageTab rawText={text} {...props} />);

    const vimCard = Array.from(container.querySelectorAll('pre')).find((el) =>
      (el.textContent ?? '').startsWith('sudo /usr/bin/vim /var/log/app/x.log')
    );
    expect(vimCard).toBeDefined();
    expect(screen.getAllByText('Next step (lab)').length).toBeGreaterThan(0);
    const disclosures = container.querySelectorAll('details');
    expect(disclosures.length).toBeGreaterThan(0);
    disclosures.forEach((d) => expect(d.open).toBe(false));
    expect(screen.getAllByText(/Verify & fix/).length).toBeGreaterThan(0);
  });
});

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { Machine } from '../../types';
import type { Credential } from '../../types/loot';
import { useCtfStore } from '../../store/useCtfStore';
import { useToastStore } from '../../store/useToastStore';
import { ThemeProvider } from '../../hooks/useTheme';
import { buildWriteupAiBrief } from '../../utils/writeupAiBrief';
import { generateWriteupTemplate, FINDING_BLOCK_SNIPPET } from '../../utils/writeupTemplates';
import { printWriteupAsPdf } from '../../utils/writeupPrintExporter';
import { WriteupStudio } from '../../components/writeup/WriteupStudio';
import { PentestReportModal } from '../../components/writeup/PentestReportModal';

vi.mock('../../utils/helpers', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../utils/helpers')>()),
  safeCopyToClipboard: vi.fn(() => Promise.resolve(true)),
}));

import { safeCopyToClipboard } from '../../utils/helpers';

const supportBox = {
  id: 'thm-support',
  name: 'Support',
  ip: '10.112.191.67',
  os: 'Linux',
  platform: 'THM',
  difficulty: 'Medium',
  status: 'completed',
  userFlag: 'THM{GOT_THE_FLAG001}',
  rootFlag: 'THM{I_AM_ADMIN999}',
  tags: ['web', 'lfi'],
  certifications: ['OSCP'],
  openPorts: [22, 80],
  timeSpentSeconds: 480,
  quickNotes: 'Quick scratchpad note',
  writeupMarkdown: [
    '---',
    'title: "THM Writeup - Support"',
    '---',
    '# Support Report',
    '',
    '## 1. Recon',
    'Run `nmap -sV {TARGET}` and check `THM{GOT_THE_FLAG001}`.',
    '',
    '> [!WARNING] Sensitive Finding',
    '> Exposed `/info.php` endpoint.',
    '',
    '![screenshot](zerobox-img://shot-1)',
  ].join('\n'),
  createdAt: '2026-11-30T00:00:00.000Z',
  updatedAt: '2026-11-30T00:00:00.000Z',
} as unknown as Machine;

const creds: Credential[] = [
  {
    id: 'c1',
    type: 'password',
    username: 'snoopy',
    secret: 'SuperSecret123!',
    sourceMachineId: 'thm-support',
    notes: 'Helpdesk login',
    createdAt: '2026-11-30T00:00:00.000Z',
  },
];

describe('buildWriteupAiBrief (offline OPSEC-safe brief builder)', () => {
  it('redacts flags and vault secrets by default and preserves zerobox-img:// instructions', () => {
    const brief = buildWriteupAiBrief({
      mode: 'draft',
      machine: supportBox,
      draft: supportBox.writeupMarkdown || '',
      credentials: creds,
      includeSecrets: false,
    });
    expect(brief).toContain('zerobox-img://');
    expect(brief).toContain('![screenshot](zerobox-img://shot-1)');
    expect(brief).not.toContain('THM{GOT_THE_FLAG001}');
    expect(brief).not.toContain('THM{I_AM_ADMIN999}');
    expect(brief).not.toContain('SuperSecret123!');
    expect(brief).toContain('[REDACTED]');
    expect(brief).toContain('snoopy');
  });

  it('includes flags and secrets only when includeSecrets is explicitly true', () => {
    const brief = buildWriteupAiBrief({
      mode: 'polish',
      machine: supportBox,
      draft: supportBox.writeupMarkdown || '',
      credentials: creds,
      includeSecrets: true,
    });
    expect(brief).toContain('THM{GOT_THE_FLAG001}');
    expect(brief).toContain('SuperSecret123!');
  });
});

describe('generateWriteupTemplate (report templates)', () => {
  it('generates distinct CTF, Exam, and Client Pentest structures', () => {
    expect(generateWriteupTemplate(supportBox, 'ctf')).toContain('Support - Writeup & Penetration Testing Report');
    expect(generateWriteupTemplate(supportBox, 'exam')).toContain('Exam Penetration Testing Report');
    expect(generateWriteupTemplate(supportBox, 'pentest')).toContain('Findings Summary Matrix');
    expect(FINDING_BLOCK_SNIPPET).toContain('### [High] Vulnerability Title');
  });
});

describe('printWriteupAsPdf (direct preview-matched PDF print portal)', () => {
  afterEach(() => {
    document.getElementById('zerobox-writeup-print-root')?.remove();
    document.body.removeAttribute('data-print-scope');
    vi.restoreAllMocks();
  });

  it('mounts scoped theme-matched print root, calls window.print(), and cleans up on afterprint', async () => {
    const printSpy = vi.spyOn(window, 'print').mockImplementation(() => {});
    const mdWithDataImg = `${supportBox.writeupMarkdown}\n\n![proof](data:image/png;base64,iVBORw0KGgo=)`;
    await printWriteupAsPdf(supportBox, mdWithDataImg, {
      themePreset: 'htb',
      colorMode: 'light',
      brandName: 'ZEROBOX',
    });

    expect(printSpy).toHaveBeenCalledTimes(1);
    const root = document.getElementById('zerobox-writeup-print-root');
    expect(root).not.toBeNull();
    expect(root?.getAttribute('data-theme')).toBe('htb');
    expect(root?.getAttribute('data-mode')).toBe('light');
    expect(document.body.getAttribute('data-print-scope')).toBe('writeup');
    expect(root?.innerHTML).toContain('18 95 46'); // HTB light accent token
    expect(root?.innerHTML).toContain('callout-warn');
    // Images must be eagerly decoded (no loading="lazy" attribute left on print imgs)
    const printImg = root?.querySelector('img');
    expect(printImg?.getAttribute('loading')).toBeNull();

    window.dispatchEvent(new Event('afterprint'));
    expect(document.getElementById('zerobox-writeup-print-root')).toBeNull();
    expect(document.body.getAttribute('data-print-scope')).toBeNull();
  });
});

describe('WriteupStudio upgraded workflows & PentestReportModal rendering', () => {
  beforeEach(() => {
    vi.mocked(safeCopyToClipboard).mockClear();
    useToastStore.setState({ toasts: [] } as never);
    useCtfStore.setState({
      machines: [supportBox],
      credentials: creds,
      writeupMachineId: 'thm-support',
      activeTargetId: null,
      themePreset: 'offsec',
      isDeepStorageLoaded: true,
      soundEnabled: false,
      currentProfileId: 'prof-1',
    } as never);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('shows Save as PDF / Print in Export menu and copies redacted AI Brief offline', async () => {
    render(
      <ThemeProvider>
        <MemoryRouter initialEntries={['/writeup/thm-support']}>
          <Routes>
            <Route path="/writeup/:id" element={<WriteupStudio />} />
          </Routes>
        </MemoryRouter>
      </ThemeProvider>,
    );

    // Export menu exposes Save as PDF / Print directly
    fireEvent.click(screen.getByRole('button', { name: 'Export writeup' }));
    expect(screen.getByRole('menuitem', { name: /Save as PDF \/ Print/i })).toBeTruthy();

    // AI Brief popover copies redacted prompt bundle
    fireEvent.click(screen.getByTestId('writeup-ai-brief-btn'));
    fireEvent.click(screen.getByTestId('ai-brief-draft'));
    await waitFor(() => expect(safeCopyToClipboard).toHaveBeenCalledTimes(1));
    const copied = vi.mocked(safeCopyToClipboard).mock.calls[0][0];
    expect(copied).toContain('ZeroBox AI Report Brief (DRAFT)');
    expect(copied).not.toContain('SuperSecret123!');
  });

  it('wraps selected text with Bold shortcut and provides clickable preview outline buttons', () => {
    render(
      <ThemeProvider>
        <MemoryRouter initialEntries={['/writeup/thm-support']}>
          <Routes>
            <Route path="/writeup/:id" element={<WriteupStudio />} />
          </Routes>
        </MemoryRouter>
      </ThemeProvider>,
    );

    // Preview outline chip is a clickable button (from supportBox's ## 1. Recon heading)
    const outlineRegion = screen.getByRole('region', { name: 'Preview outline' });
    const tocBtn = outlineRegion.querySelector('button')!;
    expect(tocBtn.textContent).toContain('1. Recon');
    // Clicking the TOC button must work safely even when CSS.escape is absent in jsdom
    fireEvent.click(tocBtn);

    const editor = screen.getByLabelText('Markdown report editor') as HTMLTextAreaElement;
    fireEvent.change(editor, { target: { value: 'hello world' } });
    editor.setSelectionRange(6, 11);
    fireEvent.keyDown(editor, { key: 'b', ctrlKey: true });
    expect(editor.value).toBe('hello **world**');
  });

  it('PentestReportModal renders writeupMarkdown (over quickNotes) as formatted HTML instead of raw text', async () => {
    render(<PentestReportModal machine={supportBox} isOpen onClose={() => {}} />);
    const report = document.getElementById('printable-pentest-report')!;
    expect(report.querySelector('h2')?.textContent).toBe('1. Executive summary');
    // Section 3 renders formatted headings & callout from writeupMarkdown rather than raw quickNotes
    expect(report.textContent).toContain('Support Report');
    expect(report.textContent).toContain('Sensitive Finding');
    expect(report.textContent).not.toContain('Quick scratchpad note');
    // Flush async image resolution state update cleanly inside act/waitFor
    await waitFor(() => expect(report.textContent).toContain('Image not found'));
  });
});

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { Machine } from '../../types';
import type { Credential } from '../../types/loot';
import { useCtfStore } from '../../store/useCtfStore';
import { useToastStore } from '../../store/useToastStore';
import { ThemeProvider } from '../../hooks/useTheme';
import {
  addSection,
  extractReportTitle,
  moveSection,
  parseWriteupDocument,
  removeSection,
  serializeWriteupDocument,
  updateFrontmatterField,
  updateReportTitle,
} from '../../utils/writeupDocumentModel';
import {
  applySmartEnter,
  applyTabIndent,
  findTextMatches,
  replaceAllMatches,
} from '../../utils/markdownEditorHelpers';
import {
  buildAutoFilledTargetReport,
  buildStructuredFindingMarkdown,
  generateWriteupTemplate,
  WRITEUP_TEMPLATES,
} from '../../utils/writeupTemplates';
import { computeWriteupReadiness } from '../../utils/writeupReadiness';
import { WriteupStudio } from '../../components/writeup/WriteupStudio';

const targetMachine = {
  id: 'htb-broker',
  name: 'Broker',
  ip: '10.10.11.243',
  os: 'Linux',
  platform: 'HTB',
  difficulty: 'Easy',
  status: 'completed',
  userFlag: 'HTB{USER_OK}',
  rootFlag: 'HTB{ROOT_OK}',
  tags: ['activemq', 'nginx'],
  certifications: ['OSCP'],
  openPorts: [22, 80, 61616],
  services: [
    { port: 22, protocol: 'tcp', state: 'open', service: 'ssh', version: 'OpenSSH 8.9p1' },
    { port: 61616, protocol: 'tcp', state: 'open', service: 'activemq', version: '5.15.15' },
  ],
  findings: [
    {
      id: 'f1',
      title: 'Apache ActiveMQ OpenWire RCE',
      severity: 'critical',
      cvssScore: 9.8,
      cweCve: 'CVE-2023-46604',
      affectedService: '61616/tcp',
      remediation: 'Upgrade ActiveMQ to 5.18.3+',
      createdAt: 1,
      updatedAt: 1,
    },
  ],
  timeSpentSeconds: 900,
  quickNotes: 'Default admin:admin on ActiveMQ console',
  createdAt: '2026-11-30T00:00:00.000Z',
  updatedAt: '2026-11-30T00:00:00.000Z',
} as unknown as Machine;

const creds: Credential[] = [
  {
    id: 'c1',
    type: 'password',
    username: 'activemq',
    secret: 'admin123',
    sourceMachineId: 'htb-broker',
    notes: 'Web console',
    createdAt: '2026-11-30T00:00:00.000Z',
  },
  {
    id: 'c2',
    type: 'password',
    username: 'other_box_user',
    secret: 'should_not_leak',
    sourceMachineId: 'other-machine',
    notes: 'Other box',
    createdAt: '2026-11-30T00:00:00.000Z',
  },
];

describe('writeupDocumentModel (lossless fence-aware Markdown <-> sections)', () => {
  it('parses and serializes templates while keeping fenced ## headings intact', () => {
    const md = [
      '---',
      'title: "Demo"',
      'author: "ZeroBox Operator"',
      '---',
      '',
      '# Demo Report',
      '**Target IP:** `10.10.10.1`',
      '',
      '---',
      '',
      '## 1. Recon',
      '```bash',
      '## 99. Not a section header',
      'nmap 10.10.10.1',
      '```',
      '',
      '---',
      '',
      '## 2. Foothold',
      'Shell obtained.',
    ].join('\n');

    const doc = parseWriteupDocument(md);
    expect(doc.hasFrontmatter).toBe(true);
    expect(doc.frontmatterFields.author).toBe('ZeroBox Operator');
    expect(extractReportTitle(doc.preamble)).toBe('Demo Report');
    expect(doc.sections).toHaveLength(2);
    expect(doc.sections[0].heading).toBe('1. Recon');
    expect(doc.sections[0].body).toContain('## 99. Not a section header');
    expect(doc.sections[1].heading).toBe('2. Foothold');

    const serialized = serializeWriteupDocument(doc);
    expect(serialized).toContain('## 99. Not a section header');
    expect(serialized).toContain('\n\n---\n\n## 2. Foothold');
    expect(serialized.trimEnd().endsWith('---')).toBe(false);
  });

  it('reorders, adds, and removes sections without orphaned --- dividers', () => {
    const base = parseWriteupDocument(generateWriteupTemplate(targetMachine, 'executive'));
    expect(base.sections.length).toBe(5);

    const moved = moveSection(base, 0, 1);
    expect(moved.sections[0].heading).toContain('Vulnerability');
    expect(moved.sections[1].heading).toContain('Executive Summary');
    const movedMd = serializeWriteupDocument(moved);
    expect(movedMd).not.toContain('---\n\n---');
    expect(movedMd.trimEnd().endsWith('---')).toBe(false);

    const added = addSection(moved, 'Appendix', 'Extra evidence');
    expect(added.sections[added.sections.length - 1].heading).toBe('6. Appendix');

    const trimmed = removeSection(added, added.sections.length - 1);
    expect(serializeWriteupDocument(trimmed).trimEnd().endsWith('---')).toBe(false);
  });

  it('updates frontmatter fields and H1 title immutably', () => {
    const doc = parseWriteupDocument(generateWriteupTemplate(targetMachine, 'ctf'));
    const nextDoc = updateFrontmatterField(doc, 'author', 'Daniel');
    expect(doc.frontmatterFields.author).toBe('ZeroBox Operator');
    expect(nextDoc.frontmatterFields.author).toBe('Daniel');
    expect(serializeWriteupDocument(nextDoc)).toContain('author: "Daniel"');

    const nextPreamble = updateReportTitle(doc.preamble, 'Broker Custom Title');
    expect(extractReportTitle(nextPreamble)).toBe('Broker Custom Title');
    expect(nextPreamble).toContain('**Target IP:**');
  });

  it('preserves trailing spaces, newlines, multi-word headings, and escaped quotes without backslash multiplication', () => {
    const start = generateWriteupTemplate(targetMachine, 'executive');
    const doc1 = parseWriteupDocument(start);

    // Trailing space and trailing newline inside a middle section and last section
    const withSpaces = {
      ...doc1,
      preamble: updateReportTitle(doc1.preamble, 'My Custom '),
      sections: doc1.sections.map((s, idx) =>
        idx === 0
          ? { ...s, heading: '1. Exec ', body: `${s.body}\nnext line \n` }
          : idx === doc1.sections.length - 1
            ? { ...s, body: `${s.body}trailing ` }
            : s,
      ),
    };
    const reparsed = parseWriteupDocument(serializeWriteupDocument(withSpaces));
    expect(extractReportTitle(reparsed.preamble)).toBe('My Custom ');
    expect(reparsed.sections[0].heading).toBe('1. Exec ');
    expect(reparsed.sections[0].body.endsWith('\nnext line \n')).toBe(true);
    expect(reparsed.sections[reparsed.sections.length - 1].body.endsWith('trailing ')).toBe(true);

    // Clearing a heading mid-edit must not inject "Untitled Section"
    const cleared = { ...reparsed, sections: reparsed.sections.map((s, i) => (i === 0 ? { ...s, heading: '' } : s)) };
    const reparsedCleared = parseWriteupDocument(serializeWriteupDocument(cleared));
    expect(reparsedCleared.sections[0].heading).toBe('');

    // Quotes and backslashes in frontmatter must not multiply across round-trips
    const quoted = updateFrontmatterField(reparsed, 'author', 'Red "Alpha" \\ Team');
    const rt1 = parseWriteupDocument(serializeWriteupDocument(quoted));
    expect(rt1.frontmatterFields.author).toBe('Red "Alpha" \\ Team');
    const rt2 = parseWriteupDocument(serializeWriteupDocument(updateFrontmatterField(rt1, 'author', rt1.frontmatterFields.author)));
    expect(rt2.frontmatterFields.author).toBe('Red "Alpha" \\ Team');
  });
});

describe('markdownEditorHelpers (Tab indent, Smart Enter, Find & Replace)', () => {
  it('indents and outdents single and multi-line selections', () => {
    const single = applyTabIndent('hello', 5, 5, false);
    expect(single.value).toBe('hello  ');

    const multi = applyTabIndent('line1\nline2', 0, 11, false);
    expect(multi.value).toBe('  line1\n  line2');

    const out = applyTabIndent(multi.value, 0, multi.value.length, true);
    expect(out.value).toBe('line1\nline2');
  });

  it('continues checklists, bullets, ordered lists, and exits cleanly on empty item', () => {
    const check = applySmartEnter('- [ ] First task', 16, 16);
    expect(check?.value).toBe('- [ ] First task\n- [ ] ');

    const ordered = applySmartEnter('2. Second step', 14, 14);
    expect(ordered?.value).toBe('2. Second step\n3. ');

    const exitEmpty = applySmartEnter('- [ ] ', 6, 6);
    expect(exitEmpty?.value).toBe('');
  });

  it('matches and replaces literal strings safely with regex metacharacters', () => {
    const text = 'Check [High] on 10.10.11.243 and [high] again';
    const matches = findTextMatches(text, '[High]');
    expect(matches).toHaveLength(2);
    const replaced = replaceAllMatches(text, '[High]', '[Critical]');
    expect(replaced.count).toBe(2);
    expect(replaced.value).toBe('Check [Critical] on 10.10.11.243 and [Critical] again');
  });
});

describe('Executive template, Structured Finding builder & Auto-fill', () => {
  it('generates Executive Report using real findings without fabricating CVSS when unscored', () => {
    expect(WRITEUP_TEMPLATES[0].id).toBe('executive');
    const scored = generateWriteupTemplate(targetMachine, 'executive');
    expect(scored).toContain('Apache ActiveMQ OpenWire RCE');
    expect(scored).toContain('Critical (9.8)');
    expect(scored).toContain('Phase 1 (< 24 hours)');
    expect(computeWriteupReadiness(scored, scored).score).toBe(0);

    const unscoredMachine = { ...targetMachine, findings: [] };
    const unscored = generateWriteupTemplate(unscoredMachine, 'executive');
    expect(unscored).toContain('**Overall Risk:** Unscored');
    expect(unscored).not.toContain('9.8');
  });

  it('builds numbered structured finding markdown and omits CVSS when empty', () => {
    const md = buildStructuredFindingMarkdown(
      {
        title: 'IDOR on /api/reports',
        severity: 'Critical',
        cweCve: 'CWE-639',
        affectedAsset: 'http://10.10.11.243/api/reports/1',
        impact: 'Read arbitrary client reports',
        pocLang: 'bash',
        pocCommand: 'curl http://10.10.11.243/api/reports/1',
        remediation: 'Verify ownership server-side.',
      },
      '## 3. Findings\n### 3.1 Existing\n',
    );
    expect(md).toContain('### 3.2 [Critical] IDOR on /api/reports');
    expect(md).toContain('**CWE/CVE:** CWE-639');
    expect(md).not.toContain('CVSS');
    expect(md).toContain('curl http://10.10.11.243/api/reports/1');
  });

  it('auto-fills only target-scoped data and refuses active HTB machines', () => {
    const res = buildAutoFilledTargetReport({
      machine: targetMachine,
      credentials: creds,
      fieldLogTitle: 'Broker — Field Log',
      fieldLogMarkdown: 'Found ActiveMQ OpenWire banner.',
    });
    expect(res.markdown).toContain('Apache ActiveMQ OpenWire RCE');
    expect(res.markdown).toContain('activemq');
    expect(res.markdown).not.toContain('should_not_leak');
    expect(res.markdown).toContain('Found ActiveMQ OpenWire banner.');
    expect(res.stats).toEqual({ ports: 2, findings: 1, creds: 1, hasNotes: true });

    const active = buildAutoFilledTargetReport({
      machine: { ...targetMachine, isActive: true },
      credentials: creds,
    });
    expect(active.markdown).toBe('');

    // Crypt hashes containing $1 / $& / $$ and multiline notes must not corrupt table output
    const hashCreds: Credential[] = [
      {
        id: 'c-hash',
        type: 'hash',
        username: 'root',
        secret: '$1$salt$hash$&$$end',
        sourceMachineId: 'htb-broker',
        notes: 'line1\nline2 | extra',
        createdAt: '2026-11-30T00:00:00.000Z',
      },
    ];
    const hashRes = buildAutoFilledTargetReport({ machine: targetMachine, credentials: hashCreds });
    expect(hashRes.markdown).toContain('`$1$salt$hash$&$$end`');
    expect(hashRes.markdown).toContain('line1 line2 \\| extra');
  });
});

describe('WriteupStudio Guided Builder & Upgraded Markdown Mode', () => {
  beforeEach(() => {
    localStorage.removeItem('zerobox_writeup_editor_mode');
    useToastStore.setState({ toasts: [] } as never);
    useCtfStore.setState({
      machines: [targetMachine],
      credentials: creds,
      writeupMachineId: 'htb-broker',
      activeTargetId: null,
      themePreset: 'offsec',
      isDeepStorageLoaded: true,
      soundEnabled: false,
      currentProfileId: 'prof-1',
      unexportedChangesCount: 0,
    } as never);
  });

  afterEach(() => {
    cleanup();
    localStorage.removeItem('zerobox_writeup_editor_mode');
    vi.restoreAllMocks();
  });

  const renderStudio = () =>
    render(
      <ThemeProvider>
        <MemoryRouter initialEntries={['/writeup/htb-broker']}>
          <Routes>
            <Route path="/writeup/:id" element={<WriteupStudio />} />
          </Routes>
        </MemoryRouter>
      </ThemeProvider>,
    );

  it('switches to Guided mode read-only, edits sections, routes Loot into active section, and adds presets', async () => {
    renderStudio();

    // Switching Markdown -> Guided must NOT save or bump unexportedChangesCount
    fireEvent.click(screen.getByTestId('editor-mode-guided'));
    expect(screen.getByTestId('writeup-guided-builder')).toBeTruthy();
    expect(useCtfStore.getState().unexportedChangesCount).toBe(0);
    expect(useCtfStore.getState().machines[0].writeupMarkdown).toBeUndefined();

    // Focus section 1 (index 0), type trailing space + newline without losing them, then click Loot
    const firstTextarea = screen.getByLabelText(/Executive Summary.*content/i) as HTMLTextAreaElement;
    fireEvent.focus(firstTextarea);
    fireEvent.change(firstTextarea, { target: { value: 'Hello world \n' } });
    expect(firstTextarea.value).toBe('Hello world \n');

    const titleInput = screen.getByLabelText('Report title') as HTMLInputElement;
    fireEvent.change(titleInput, { target: { value: 'Broker Final ' } });
    expect(titleInput.value).toBe('Broker Final ');

    fireEvent.click(screen.getByTestId('insert-vault-loot-btn'));
    await waitFor(() => expect(firstTextarea.value).toContain('activemq'));
    expect(firstTextarea.value).not.toContain('should_not_leak');

    // Add a Remediation preset section
    fireEvent.click(screen.getByTestId('add-section-remediation'));
    expect(screen.getByDisplayValue(/Remediation & Hardening Roadmap/i)).toBeTruthy();

    // Switch back to Markdown and verify lossless round-trip content
    fireEvent.click(screen.getByTestId('editor-mode-markdown'));
    const mdEditor = screen.getByLabelText('Markdown report editor') as HTMLTextAreaElement;
    expect(mdEditor.value).toContain('activemq');
    expect(mdEditor.value).toContain('## 6. Remediation & Hardening Roadmap');
  });

  it('supports Structured Finding Composer, Auto-fill, and Find & Replace in Markdown mode', async () => {
    renderStudio();
    const editor = screen.getByLabelText('Markdown report editor') as HTMLTextAreaElement;

    // Auto-fill populates Executive Report from real target data on untouched template without modal
    fireEvent.click(screen.getByTestId('writeup-autofill-btn'));
    await waitFor(() => expect(editor.value).toContain('Executive Penetration Testing Report'));
    expect(editor.value).toContain('Apache ActiveMQ OpenWire RCE');
    expect(editor.value).toContain('activemq');

    // Open Structured Finding Composer and insert a Critical finding
    fireEvent.click(screen.getByTestId('writeup-finding-btn'));
    fireEvent.change(screen.getByLabelText('Finding title'), { target: { value: 'Nginx Path Traversal' } });
    fireEvent.click(screen.getByRole('radio', { name: 'Critical' }));
    fireEvent.click(screen.getByTestId('finding-composer-submit'));
    expect(editor.value).toContain('[Critical] Nginx Path Traversal');

    // Find & Replace replaces text across the report
    fireEvent.click(screen.getByTestId('writeup-find-btn'));
    fireEvent.change(screen.getByLabelText('Find text in writeup'), { target: { value: 'Nginx Path Traversal' } });
    fireEvent.change(screen.getByLabelText('Replace text in writeup'), { target: { value: 'Nginx Root Escalation' } });
    fireEvent.click(screen.getByRole('button', { name: 'All' }));
    expect(editor.value).toContain('Nginx Root Escalation');
    expect(editor.value).not.toContain('Nginx Path Traversal');
  });
});

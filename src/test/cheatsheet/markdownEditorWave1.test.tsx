import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MarkdownEditor } from '../../components/cheatsheet/MarkdownEditor';
import { parseNmapOutputToMarkdown } from '../../components/markdown/MarkdownToolPopovers';
import { useCtfStore } from '../../store/useCtfStore';
import { interpolateCommand } from '../../utils/helpers';
import * as exporter from '../../utils/writeupHtmlExporter';

const mockVars = {
  targetIp: '10.10.11.55',
  lhost: '10.10.14.99',
  lport: '9001',
  interface: 'tun0',
  customVars: {},
};

describe('MarkdownEditor Wave 1 optimizations and accessibility', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(useCtfStore.getState(), 'updateNoteContent').mockResolvedValue(undefined as never);
  });

  it('skips parseMarkdownToHtml while Dual-Pane preview is hidden and parses once enabled', () => {
    const parseSpy = vi.spyOn(exporter, 'parseMarkdownToHtml');

    render(
      <MarkdownEditor
        noteId="wave1-perf-note"
        initialContent="# Initial"
        onContentChange={vi.fn()}
        globalVars={mockVars}
        soundEnabled={false}
      />,
    );

    expect(parseSpy).not.toHaveBeenCalled();

    const textarea = screen.getByTestId('markdown-editor-textarea');
    fireEvent.change(textarea, { target: { value: '# Typing without preview open' } });
    expect(parseSpy).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Toggle Dual-Pane Split Preview' }));
    expect(parseSpy).toHaveBeenCalled();
    expect(screen.getByTestId('markdown-split-preview')).toBeInTheDocument();
  });

  it('keeps Callout dropdown open on mouseLeave and dismisses on Escape or outside click', () => {
    render(
      <MarkdownEditor
        noteId="wave1-popover-note"
        initialContent=""
        onContentChange={vi.fn()}
        globalVars={mockVars}
        soundEnabled={false}
      />,
    );

    const calloutBtn = screen.getByRole('button', { name: 'Obsidian Callouts' });
    fireEvent.click(calloutBtn);
    const tipItem = screen.getByText(/Tip \(\[!TIP\]\)/i);
    expect(tipItem).toBeInTheDocument();

    // Mouse leaving the menu must NOT collapse it (fixes keyboard/touch regression)
    fireEvent.mouseLeave(tipItem.parentElement!);
    expect(screen.getByText(/Tip \(\[!TIP\]\)/i)).toBeInTheDocument();

    // Escape closes it cleanly
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByText(/Tip \(\[!TIP\]\)/i)).not.toBeInTheDocument();

    // Re-open and close via outside mousedown
    fireEvent.click(calloutBtn);
    expect(screen.getByText(/Tip \(\[!TIP\]\)/i)).toBeInTheDocument();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByText(/Tip \(\[!TIP\]\)/i)).not.toBeInTheDocument();
  });

  it('supports 1-click portable {LHOST} / {TARGET_IP} / {LPORT} tokens that interpolate cleanly', () => {
    const onChange = vi.fn();
    render(
      <MarkdownEditor
        noteId="wave1-vars-note"
        initialContent=""
        onContentChange={onChange}
        globalVars={mockVars}
        soundEnabled={false}
      />,
    );

    fireEvent.click(screen.getByTitle('Insert Target Variables (LHOST, RHOST, LPORT)'));
    fireEvent.click(screen.getByRole('button', { name: 'Insert portable attacker IP token' }));
    expect(onChange).toHaveBeenLastCalledWith('{LHOST}');
    expect(interpolateCommand('{LHOST}', mockVars)).toBe('10.10.14.99');

    fireEvent.click(screen.getByTitle('Insert Target Variables (LHOST, RHOST, LPORT)'));
    fireEvent.click(screen.getByRole('button', { name: 'Insert portable target IP token' }));
    expect(onChange.mock.calls[onChange.mock.calls.length - 1][0]).toContain('{TARGET_IP}');
    expect(interpolateCommand('{TARGET_IP}', mockVars)).toBe('10.10.11.55');

    fireEvent.click(screen.getByTitle('Insert Target Variables (LHOST, RHOST, LPORT)'));
    fireEvent.click(screen.getByRole('button', { name: 'Insert portable listener port token' }));
    expect(onChange.mock.calls[onChange.mock.calls.length - 1][0]).toContain('{LPORT}');
    expect(interpolateCommand('{LPORT}', mockVars)).toBe('9001');
  });

  it('parses raw Nmap output into structured Markdown rows and numeric ports', () => {
    const parsed = parseNmapOutputToMarkdown(
      'PORT STATE SERVICE VERSION\n22/tcp open ssh OpenSSH 8.9\n53/udp filtered domain\nnoise line',
    );
    expect(parsed.portNums).toEqual([22, 53]);
    expect(parsed.rows).toHaveLength(2);
    expect(parsed.tableMarkdown).toContain('| 22/tcp | ssh | OpenSSH 8.9 |');
    expect(parsed.tableMarkdown).toContain('| 53/udp | domain | - |');
  });
});

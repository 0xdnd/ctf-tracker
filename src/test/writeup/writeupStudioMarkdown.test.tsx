import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { ObsidianMarkdownBody } from '../../components/cheatsheet/ObsidianMarkdownBody';
import { computeWriteupTelemetry } from '../../components/writeup/WriteupStudio';

const mockVars = {
  targetIp: '10.10.11.200',
  lhost: '10.10.14.42',
  lport: '4444',
  interface: 'tun0',
  customVars: {},
};

const renderPreview = (content: string) =>
  render(<ObsidianMarkdownBody content={content} globalVars={mockVars} soundEnabled={false} fontSize="sm" />);

describe('WriteupStudio Preview Markdown Rendering (ObsidianMarkdownBody)', () => {
  it('renders plain text unchanged when no markdown tokens exist', () => {
    const { container } = renderPreview('Plain recon text without formatting');
    expect(container.textContent).toContain('Plain recon text without formatting');
  });

  it('renders bold text with strong element', () => {
    const { container } = renderPreview('Initial access via **EternalBlue** vulnerability');
    const strong = container.querySelector('strong');
    expect(strong).not.toBeNull();
    expect(strong?.textContent).toBe('EternalBlue');
  });

  it('renders inline code with code element', () => {
    const { container } = renderPreview('Run `nmap -sC -sV 10.10.10.10` to scan ports');
    const code = container.querySelector('code');
    expect(code).not.toBeNull();
    expect(code?.textContent).toBe('nmap -sC -sV 10.10.10.10');
  });

  it('renders combined bold and inline code correctly (**Target IP:** `10.10.x.x`)', () => {
    const { container } = renderPreview('**Target IP:** `10.10.11.200`');
    const strong = container.querySelector('strong');
    const code = container.querySelector('code');
    expect(strong).not.toBeNull();
    expect(strong?.textContent).toBe('Target IP:');
    expect(code).not.toBeNull();
    expect(code?.textContent).toBe('10.10.11.200');
  });

  it('renders Obsidian wikilinks cleanly', () => {
    const { container } = renderPreview('See [[01 - Active Directory/Kerberos|Kerberos Guide]] for escalation');
    expect(container.textContent).toContain('Kerberos Guide');
  });

  it('renders external links with target="_blank" and rel="noopener noreferrer"', () => {
    const { container } = renderPreview('Documentation: [OffSec Portal](https://portal.offsec.com)');
    const anchor = container.querySelector('a');
    expect(anchor).not.toBeNull();
    expect(anchor?.getAttribute('href')).toBe('https://portal.offsec.com');
    expect(anchor?.getAttribute('target')).toBe('_blank');
    expect(anchor?.getAttribute('rel')).toBe('noopener noreferrer');
    expect(anchor?.textContent).toBe('OffSec Portal');
  });

  it('renders italic formatting correctly', () => {
    const { container } = renderPreview('This is *crucial* for exploitation');
    const em = container.querySelector('em');
    expect(em).not.toBeNull();
    expect(em?.textContent).toBe('crucial');
  });
});

describe('WriteupStudio telemetry counts', () => {
  it('computes characters, words and lines', () => {
    expect(computeWriteupTelemetry('')).toEqual({ chars: 0, words: 0, lines: 1 });
    expect(computeWriteupTelemetry('alpha beta\ngamma')).toEqual({ chars: 16, words: 3, lines: 2 });
  });
});

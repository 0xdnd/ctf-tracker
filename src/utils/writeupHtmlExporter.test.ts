import { describe, it, expect, vi } from 'vitest';
import { 
  exportWriteupToHtml, 
  parseMarkdownToHtml, 
  escapeHtml, 
  parseInlineMarkdown,
  downloadWriteupHtml 
} from './writeupHtmlExporter';
import { Machine } from '../types';

const mockMachine: Machine = {
  id: 'htb-devel',
  name: 'Devel',
  ip: '10.10.10.5',
  platform: 'HTB',
  os: 'Windows',
  difficulty: 'Easy',
  status: 'completed',
  userFlag: 'user{mock_user_flag}',
  rootFlag: 'root{mock_root_flag}',
  timeSpentSeconds: 3600,
  tags: ['FTP', 'Anonymous', 'MS11-046'],
  certifications: ['OSCP'],
  openPorts: [21, 80],
  createdAt: '2026-01-01',
  updatedAt: '2026-01-01',
};

describe('writeupHtmlExporter', () => {
  describe('escapeHtml & XSS sanitization', () => {
    it('escapes dangerous HTML characters', () => {
      const malicious = '<script>alert("xss")</script> & "quotes" \'single\'';
      const escaped = escapeHtml(malicious);
      expect(escaped).not.toContain('<script>');
      expect(escaped).toContain('&lt;script&gt;');
      expect(escaped).toContain('&amp;');
      expect(escaped).toContain('&quot;quotes&quot;');
      expect(escaped).toContain('&#039;single&#039;');
    });

    it('sanitizes javascript: links and dangerous image src in parseInlineMarkdown', () => {
      const dangerousLink = '[Click Me](javascript:stealCookies())';
      const parsedLink = parseInlineMarkdown(dangerousLink);
      expect(parsedLink).not.toContain('javascript:');

      const safeLink = '[Safe Link](https://htb.guide)';
      const parsedSafe = parseInlineMarkdown(safeLink);
      expect(parsedSafe).toContain('href="https://htb.guide"');
      expect(parsedSafe).toContain('target="_blank"');

      const svgImage = '![Malicious SVG](data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+PC9zdmc+)';
      const parsedSvg = parseInlineMarkdown(svgImage);
      expect(parsedSvg).not.toContain('<img');
      expect(parsedSvg).toBe('[Image: Malicious SVG]');

      const pngImage = '![Proof Screenshot](data:image/png;base64,iVBORw0KGgo=)';
      const parsedPng = parseInlineMarkdown(pngImage);
      expect(parsedPng).toContain('<img src="data:image/png;base64,iVBORw0KGgo="');
    });
  });

  describe('parseMarkdownToHtml', () => {
    it('parses YAML frontmatter into a metadata HUD block', () => {
      const md = `---
title: "Devel Writeup"
os: "Windows"
author: "Specter"
---
# Content`;

      const html = parseMarkdownToHtml(md);
      expect(html).toContain('class="frontmatter-box"');
      expect(html).toContain('<dt>title</dt><dd>&quot;Devel Writeup&quot;</dd>');
      expect(html).toContain('<dt>author</dt><dd>&quot;Specter&quot;</dd>');
      expect(html).toContain('<h1 id="content">Content</h1>');
    });

    it('parses fenced codeblocks with syntax highlighting headers and copy buttons', () => {
      const md = `\`\`\`bash
# Nmap scan
nmap -sC -sV 10.10.10.5
\`\`\``;

      const html = parseMarkdownToHtml(md);
      expect(html).toContain('class="codeblock-container"');
      expect(html).toContain('class="codeblock-lang"');
      expect(html).toContain('bash');
      expect(html).toContain('class="codeblock-copy-btn"');
      expect(html).toContain('nmap -sC -sV 10.10.10.5');
    });

    it('parses markdown tables correctly', () => {
      const md = `| Port | Service | Version |
| --- | --- | --- |
| 21 | FTP | Microsoft ftpd 7.5 |
| 80 | HTTP | Microsoft IIS 7.5 |`;

      const html = parseMarkdownToHtml(md);
      expect(html).toContain('<table');
      expect(html).toContain('<th>Port</th>');
      expect(html).toContain('<th>Service</th>');
      expect(html).toContain('<td>Microsoft ftpd 7.5</td>');
    });

    it('parses blockquotes, lists, and task items', () => {
      const md = `> Important discovery: FTP anonymous login allowed.

- [x] Check anonymous FTP access
- [ ] Upload webshell via PUT
1. First step
2. Second step`;

      const html = parseMarkdownToHtml(md);
      expect(html).toContain('<blockquote>');
      expect(html).toContain('Important discovery: FTP anonymous login allowed.');
      expect(html).toContain('<li class="task-list-item"><input type="checkbox" checked disabled />');
      expect(html).toContain('<li class="task-list-item"><input type="checkbox" disabled />');
      expect(html).toContain('<ol>');
      expect(html).toContain('First step');
    });
  });

  describe('exportWriteupToHtml (Full Standalone Document)', () => {
    it('generates 100% offline, air-gapped document without external CDN links', () => {
      const sampleMarkdown = `# Executive Summary
Target Devel was compromised via Anonymous FTP write permissions leading to IIS webroot code execution.`;

      const fullHtml = exportWriteupToHtml(mockMachine, sampleMarkdown, {
        brandName: 'ZEROBOX TACTICAL',
        author: 'DND',
      });

      // Air-gapped validation: Zero external fonts or CDNs in <head>
      expect(fullHtml).not.toContain('fonts.googleapis.com');
      expect(fullHtml).not.toContain('cdnjs.cloudflare.com');
      expect(fullHtml).not.toContain('cdn.jsdelivr.net');

      // Machine metadata validation
      expect(fullHtml).toContain('<title>Devel - Penetration Testing Writeup</title>');
      expect(fullHtml).toContain('Devel');
      expect(fullHtml).toContain('10.10.10.5');
      expect(fullHtml).toContain('user{mock_user_flag}');
      expect(fullHtml).toContain('root{mock_root_flag}');
      expect(fullHtml).toContain('ZEROBOX TACTICAL');
      expect(fullHtml).toContain('DND');

      // Embedded print optimization validation
      expect(fullHtml).toContain('@media print');
      expect(fullHtml).toContain('page-break-inside: avoid');
      expect(fullHtml).toContain('.action-bar {');
      expect(fullHtml).toContain('display: none !important;');

      // Embedded client-side interactivity validation
      expect(fullHtml).toContain('window.print()');
      expect(fullHtml).toContain('toggleTheme()');
      expect(fullHtml).toContain('copyRawMarkdown');
    });
  });

  describe('downloadWriteupHtml', () => {
    it('creates a download blob and triggers click', () => {
      vi.useFakeTimers();
      const createObjectURLMock = vi.fn().mockReturnValue('blob:mock-url');
      const revokeObjectURLMock = vi.fn();
      globalThis.URL.createObjectURL = createObjectURLMock;
      globalThis.URL.revokeObjectURL = revokeObjectURLMock;

      const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

      try {
        downloadWriteupHtml(mockMachine, '# Writeup Content');

        expect(createObjectURLMock).toHaveBeenCalled();
        expect(clickSpy).toHaveBeenCalled();
        vi.advanceTimersByTime(1000);
        expect(revokeObjectURLMock).toHaveBeenCalledWith('blob:mock-url');
      } finally {
        vi.useRealTimers();
        clickSpy.mockRestore();
      }
    });
  });

  describe('preview parity: themes, callouts, inline-code protection & copy delegation', () => {
    it('does not corrupt underscores inside inline code or URLs and expands code inside links', () => {
      const line = 'Captured `THM{I_AM_ADMIN999}` and `THM{GOT_THE_FLAG001}` via [`nmap_quick.txt`](https://nmap.org)';
      const html = parseInlineMarkdown(line);
      expect(html).not.toContain('<em>');
      expect(html).not.toContain('\u0000');
      expect(html).toContain('THM{I_AM_ADMIN999}');
      expect(html).toContain('THM{GOT_THE_FLAG001}');
      expect(html).toContain('<a href="https://nmap.org"');
      expect(html).toContain('<code class="inline-code">nmap_quick.txt</code>');
    });

    it('renders Obsidian callouts, foldable callouts, wikilinks, RTL paragraphs, and unclosed fences', () => {
      const md = [
        '> [!WARNING]- Hidden Caveat',
        '> Check `nmap_scan.txt` and [[Kerberos#AS-REP|AS-REP Guide]].',
        '',
        'שלום עולם',
        '',
        '```bash',
        'id',
      ].join('\n');
      const html = parseMarkdownToHtml(md);
      expect(html).toContain('class="callout callout-warn"');
      expect(html).toContain('<details class="callout callout-warn">');
      expect(html).toContain('class="wikilink">AS-REP Guide</span>');
      expect(html).toContain('dir="rtl"');
      expect(html).toContain('class="language-bash">id</code>');
    });

    it('embeds the active theme preset and dark/light mode tokens plus delegated copy script', () => {
      const htbLight = exportWriteupToHtml(mockMachine, '# Report\n`echo {TARGET}`', {
        themePreset: 'htb',
        colorMode: 'light',
        globalVars: { targetIp: '10.10.10.5', lhost: '10.10.14.2', lport: '4444', interface: 'tun0', customVars: {} },
      });
      expect(htbLight).toContain('data-theme="htb" data-mode="light" class="light"');
      expect(htbLight).toContain('class="light-theme"');
      expect(htbLight).toContain('18 95 46');
      expect(htbLight).toContain('echo 10.10.10.5');
      expect(htbLight).toContain('.codeblock-copy-btn');
      expect(htbLight).toContain("addEventListener('click'");
      expect(htbLight).toContain('print-color-adjust:exact');

      const offsecDark = exportWriteupToHtml(mockMachine, '# Report', {
        themePreset: 'offsec',
        colorMode: 'dark',
      });
      expect(offsecDark).toContain('data-theme="offsec" data-mode="dark" class="dark"');
      expect(offsecDark).toContain('255 82 82');
    });

    it('prefers frontmatter time_spent, user_flag, and admin_flag/root_flag over stale machine fields in the HUD card', () => {
      const staleMachine = {
        ...mockMachine,
        timeSpentSeconds: 149 * 60,
        userFlag: undefined,
        rootFlag: undefined,
      };
      const md = [
        '---  ',
        'time_spent: "70 minutes"',
        'user_flag: "THM{GOT_THE_FLAG001}"',
        'root_flag: "FLAG{...}"',
        'admin_flag: "THM{I_AM_ADMIN999}"',
        'author: "Daniel"',
        '--- ',
        '# Support',
      ].join('\n');
      const html = exportWriteupToHtml(staleMachine, md);
      expect(html).toContain('<div class="target-field-val">70 minutes</div>');
      expect(html).not.toContain('149 mins');
      expect(html).toContain('<div class="target-field-val">THM{GOT_THE_FLAG001}</div>');
      expect(html).toContain('<div class="target-field-val">THM{I_AM_ADMIN999}</div>');
      expect(html).toContain('OPERATOR: Daniel');
    });
  });
});

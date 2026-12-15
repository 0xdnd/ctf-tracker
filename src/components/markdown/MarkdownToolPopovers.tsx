import React, { useEffect, useMemo } from 'react';
import { Search, X } from 'lucide-react';

export interface SnippetCommandItem {
  id: string;
  title: string;
  commandTemplate: string;
  category: string;
  tags?: string[];
}

export interface ParsedNmapMarkdown {
  rows: string[];
  portNums: number[];
  tableMarkdown: string;
}

const NMAP_PORT_HINTS: Readonly<Record<number, string>> = {
  21: 'Check anonymous login & ftp-anon',
  22: 'Test captured creds / SSH key auth',
  53: 'Run dig axfr @{TARGET} zone transfer',
  80: 'Run ffuf dir/vhost & inspect source',
  88: 'Kerberos: AS-REP Roast (GetNPUsers) & Kerberoast',
  135: 'RPC: enumdomusers / rpcdump.py',
  139: 'SMB: check null session & shares',
  389: 'LDAP: domain dump & BloodHound collection',
  443: 'Check TLS cert CN/SANs & vhosts',
  445: 'SMB: nxc smb {TARGET} --shares & RID brute',
  1433: 'MSSQL: check xp_cmdshell & service auth',
  3306: 'MySQL: check default creds / UDF / file read',
  3389: 'RDP: verify creds with nxc rdp {TARGET}',
  5985: 'WinRM: evil-winrm -i {TARGET} -u {USER} -p {PASS}',
  8080: 'Web proxy/app: ffuf & check actuator/admin',
};

const NMAP_PORT_LINE_RE = /^(\d+)\/(tcp|udp)\s+(open|filtered)\s+(\S+)(?:\s+(.*))?$/i;

export function computeMarkdownStats(text: string): { chars: number; words: number; lines: number } {
  const trimmed = text.trim();
  return {
    chars: text.length,
    words: trimmed ? trimmed.split(/\s+/).length : 0,
    lines: text ? text.split('\n').length : 1,
  };
}

function filterCheatsheetSnippets<T extends SnippetCommandItem>(
  cheatsheets: readonly T[],
  query: string,
  limit = 8,
): T[] {
  const q = query.trim().toLowerCase();
  if (!q) return cheatsheets.slice(0, limit);
  return cheatsheets
    .filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.commandTemplate.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q) ||
        c.tags?.some((t) => t.toLowerCase().includes(q)),
    )
    .slice(0, limit);
}

export function parseNmapOutputToMarkdown(
  rawInput: string,
  options?: { heading?: string; notesHeader?: string; withTacticalHints?: boolean },
): ParsedNmapMarkdown {
  const withTacticalHints = options?.withTacticalHints ?? true;
  const rows: string[] = [];
  const portNums: number[] = [];

  for (const line of rawInput.split(/\r?\n/)) {
    const match = line.trim().match(NMAP_PORT_LINE_RE);
    if (!match) continue;
    const portNum = parseInt(match[1], 10);
    const proto = match[2].toLowerCase();
    const service = match[4];
    const version = (match[5] || '-').trim();
    const note = withTacticalHints
      ? NMAP_PORT_HINTS[portNum] || 'Enumerate service banner & CVEs'
      : 'Enumerate banner & CVEs';
    portNums.push(portNum);
    rows.push(`| ${portNum}/${proto} | ${service} | ${version} | ${note} |`);
  }

  const heading = options?.heading ?? `### Parsed Nmap Scan (${portNums.length} Open Ports)`;
  const notesHeader = options?.notesHeader ?? 'Tactical Next Step';
  const tableMarkdown =
    rows.length > 0
      ? `\n${heading}\n| Port | Service | Version | ${notesHeader} |\n| :--- | :--- | :--- | :--- |\n${rows.join('\n')}\n`
      : '';

  return { rows, portNums, tableMarkdown };
}

/**
 * Closes open toolbar popovers when the user clicks outside the container or presses Escape.
 * Replaces fragile `onMouseLeave` handlers so keyboard and touch users can navigate menus safely.
 */
export function useToolbarPopoverDismiss(
  containerRef: React.RefObject<HTMLElement | null>,
  isOpen: boolean,
  onClose: () => void,
): void {
  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      const root = containerRef.current;
      if (root && e.target instanceof Node && !root.contains(e.target)) {
        onClose();
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown, { passive: true });
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [containerRef, isOpen, onClose]);
}

interface SnippetsPopoverPanelProps<T extends SnippetCommandItem> {
  cheatsheets: readonly T[];
  query: string;
  onQueryChange: (next: string) => void;
  onClose: () => void;
  onSelect: (cmd: T) => void;
  panelTestId?: string;
  align?: 'left' | 'right';
  placeholder?: string;
  showHeader?: boolean;
  showCategoryBadge?: boolean;
  limit?: number;
}

export function SnippetsPopoverPanel<T extends SnippetCommandItem>({
  cheatsheets,
  query,
  onQueryChange,
  onClose,
  onSelect,
  panelTestId,
  align = 'left',
  placeholder = 'Search nmap, ffuf, BloodHound, SUID...',
  showHeader = true,
  showCategoryBadge = true,
  limit = 8,
}: SnippetsPopoverPanelProps<T>) {
  const filtered = useMemo(
    () => filterCheatsheetSnippets(cheatsheets, query, limit),
    [cheatsheets, query, limit],
  );

  return (
    <div
      data-testid={panelTestId}
      className={`absolute ${align === 'right' ? 'right-0' : 'left-0'} top-full mt-1 ${
        showHeader ? 'w-80' : 'w-72'
      } p-2 rounded-lg bg-surface-card border border-strong shadow-2xl z-50 text-[11px] space-y-1.5`}
    >
      {showHeader && (
        <div className="flex items-center justify-between px-1">
          <span className="text-[11px] font-semibold text-muted uppercase tracking-wider">
            Command Snippets ({cheatsheets.length})
          </span>
          <button
            type="button"
            onClick={onClose}
            className="text-[11px] text-muted hover:text-primary cursor-pointer"
          >
            Esc
          </button>
        </div>
      )}
      <div className="relative">
        <Search className="w-3 h-3 text-muted absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              onClose();
            }
          }}
          placeholder={placeholder}
          aria-label="Search cheatsheet snippets"
          // eslint-disable-next-line jsx-a11y/no-autofocus -- search field opened on demand
          autoFocus
          className="control-input !h-7 !pl-6 !pr-2 !bg-surface-sunken text-[11px]"
        />
      </div>
      <div className="max-h-56 overflow-y-auto space-y-0.5 pr-0.5">
        {filtered.length === 0 ? (
          <div className="py-3 text-center text-muted text-[11px]">No matching commands</div>
        ) : (
          filtered.map((cmd) => (
            <button
              key={cmd.id}
              type="button"
              onClick={() => onSelect(cmd)}
              className="w-full px-2 py-1.5 [@media(pointer:coarse)]:min-h-11 rounded flex flex-col text-left interactive-surface transition-colors group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-accent group-hover:text-primary truncate">{cmd.title}</span>
                {showCategoryBadge && (
                  <span className="text-[11px] text-muted rounded border border-subtle px-1 flex-shrink-0">
                    {cmd.category}
                  </span>
                )}
              </div>
              <code className="text-[11px] text-secondary font-mono truncate mt-0.5">{cmd.commandTemplate}</code>
            </button>
          ))
        )}
      </div>
    </div>
  );
}

interface NmapPopoverPanelProps {
  value: string;
  onChange: (next: string) => void;
  onClose: () => void;
  onSubmit: (parsed: ParsedNmapMarkdown) => void;
  panelTestId?: string;
  title?: string;
  submitLabel?: string;
  closeStyle?: 'esc' | 'icon';
  widthClass?: string;
  parseOptions?: { heading?: string; notesHeader?: string; withTacticalHints?: boolean };
}

export const NmapPopoverPanel: React.FC<NmapPopoverPanelProps> = ({
  value,
  onChange,
  onClose,
  onSubmit,
  panelTestId,
  title = 'Paste Raw Nmap Output',
  submitLabel = 'Convert to Table & Sync Ports',
  closeStyle = 'esc',
  widthClass = 'w-80',
  parseOptions,
}) => (
  <div
    data-testid={panelTestId}
    className={`absolute left-0 top-full mt-1 ${widthClass} p-2.5 rounded-lg bg-surface-card border border-strong shadow-2xl z-50 text-[11px] space-y-2`}
  >
    <div className="flex items-center justify-between">
      <span className="text-[11px] font-semibold text-callout-success-fg uppercase tracking-wider">{title}</span>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close Nmap parser"
        className="text-[11px] text-muted hover:text-primary cursor-pointer rounded px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        {closeStyle === 'icon' ? <X className="w-3 h-3" /> : 'Esc'}
      </button>
    </div>
    <textarea
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={'22/tcp open  ssh     OpenSSH 8.9p1\n80/tcp open  http    Apache httpd 2.4.52\n445/tcp open microsoft-ds'}
      aria-label="Raw Nmap output"
      rows={4}
      className="control-textarea !bg-surface-sunken font-mono text-[11px] resize-y"
    />
    <button
      type="button"
      disabled={!value.trim()}
      onClick={() => onSubmit(parseNmapOutputToMarkdown(value, parseOptions))}
      className="w-full h-7 [@media(pointer:coarse)]:min-h-11 rounded bg-callout-success-bg hover:bg-surface-hover border border-callout-success-border text-callout-success-fg font-semibold text-[11px] cursor-pointer disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
    >
      {submitLabel}
    </button>
  </div>
);

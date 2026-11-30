import type { Machine } from '../types';
import type { Credential } from '../types/loot';
import { buildLabSummaryMarkdown } from './labMarkdownSummary';

export type AiBriefMode = 'draft' | 'polish' | 'findings';

export interface WriteupAiBriefInput {
  mode: AiBriefMode;
  machine: Machine;
  draft: string;
  fieldLog?: string;
  credentials: readonly Credential[];
  includeSecrets: boolean;
}

const PROMPTS: Record<AiBriefMode, string> = {
  draft: 'Convert this target data and notes into a complete Markdown pentest report (Executive Summary, Recon table, Exploitation PoC, PrivEsc, Findings & Remediation table).',
  polish: 'Polish this Markdown pentest report for clarity, structure, and remediation quality without inventing facts.',
  findings: 'Extract all vulnerabilities into a Markdown Findings Summary table (Finding | Severity | CWE/CVE | Asset | Remediation) plus short remediation steps.',
};

const REDACTED = '[REDACTED]';

function redact(text: string, secrets: readonly string[]): string {
  return secrets.reduce((acc, s) => (s.length >= 4 ? acc.split(s).join(REDACTED) : acc), text);
}

/** Builds a 100% offline prompt + target context bundle preserving `zerobox-img://` links. */
export function buildWriteupAiBrief({ mode, machine, draft, fieldLog, credentials, includeSecrets }: WriteupAiBriefInput): string {
  const creds = credentials.filter((c) => c.sourceMachineId === machine.id);
  const secrets = includeSecrets
    ? []
    : [machine.userFlag ?? '', machine.rootFlag ?? '', ...creds.map((c) => c.secret)].filter((v) => v && v !== 'FLAG{...}');
  const clean = (s: string) => (includeSecrets ? s : redact(s, secrets));
  const lab = buildLabSummaryMarkdown(machine);

  const out = [
    `# ZeroBox AI Report Brief (${mode.toUpperCase()})`,
    '',
    '## Instructions',
    PROMPTS[mode],
    '- Output only clean Markdown for ZeroBox Writeup Studio; preserve every `![...](zerobox-img://...)` link verbatim.',
    '- Keep YAML frontmatter, use Markdown tables, fenced code blocks, and Obsidian callouts (`> [!NOTE]`). Do not invent findings.',
    '',
    '## Target',
    `- ${machine.name} (${machine.ip || 'N/A'}) · ${machine.platform} · ${machine.os} · ${machine.difficulty} · ${machine.status}`,
    ...(machine.userFlag ? [`- User Flag: ${includeSecrets ? machine.userFlag : REDACTED}`] : []),
    ...(machine.rootFlag ? [`- Root Flag: ${includeSecrets ? machine.rootFlag : REDACTED}`] : []),
  ];

  if (lab) out.push('', '## Lab Data', clean(lab));
  if (creds.length > 0) {
    out.push(
      '',
      '## Credentials',
      '| Username | Secret | Type | Notes |',
      '| :--- | :--- | :--- | :--- |',
      ...creds.map((c) => `| \`${c.username}\` | \`${includeSecrets ? c.secret : REDACTED}\` | ${c.type} | ${c.notes || ''} |`),
    );
  }
  if (machine.quickNotes?.trim()) out.push('', '## Quick Notes', clean(machine.quickNotes.trim()));
  if (fieldLog?.trim()) out.push('', '## Field Log', clean(fieldLog.trim()));
  if (draft.trim()) out.push('', '## Draft', '````markdown', clean(draft.trim()), '````');

  return out.join('\n');
}

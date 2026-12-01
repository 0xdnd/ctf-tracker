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
  draft: 'Convert this target data and notes into a complete numbered Markdown pentest report (1.1 Scope & Methodology, 1.2 Attack Chain Overview, 2.1–2.2 Recon tables, 3.1–3.N Vulnerability Analysis with Affected Asset bullets, 4.1–4.N PrivEsc & Flags, 5.1 Captured Loot, 5.2 Findings & Remediation Matrix).',
  polish: 'Polish this Markdown pentest report using numbered sections/subsections (1.1, 2.1, 3.1, 3.2, 4.1, 5.1, 5.2) for clarity, structure, and remediation quality without inventing facts.',
  findings: 'Extract all vulnerabilities into a numbered 5.2 Findings & Remediation Matrix (Finding | Severity | CWE | Affected Asset | Recommended Fix) plus 5.1 Captured Loot (Item | Value | Source).',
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

import { isFenceLineState } from './writeupTemplates';

export interface WriteupSection {
  id: string;
  heading: string;
  body: string;
  trailingDivider: boolean;
}

export interface ParsedWriteupDocument {
  hasFrontmatter: boolean;
  frontmatterRaw: string;
  frontmatterFields: Record<string, string>;
  preamble: string;
  preambleDivider: boolean;
  sections: WriteupSection[];
}

export interface SectionPreset {
  id: string;
  label: string;
  heading: string;
  body: string;
}

export const SECTION_PRESETS: readonly SectionPreset[] = [
  {
    id: 'exec-summary',
    label: 'Executive Summary',
    heading: 'Executive Summary',
    body: '- **Scope:** Target assessment overview.\n- **Attack Chain:** `Recon` → `Foothold` → `Privilege Escalation`\n- **Impact:** Summarize key risk and business impact.',
  },
  {
    id: 'recon',
    label: 'Recon',
    heading: 'Reconnaissance & Enumeration',
    body: '```bash\nnmap -sC -sV -Pn --min-rate 2000 {TARGET}\n```\n\n| Port | Service | Version | Notes |\n| :--- | :--- | :--- | :--- |\n| 80/tcp | http | - | Enumerate endpoints |',
  },
  {
    id: 'findings',
    label: 'Findings',
    heading: 'Vulnerability Analysis & Findings',
    body: 'Document discovered vulnerabilities, root causes, and exploitation steps below.',
  },
  {
    id: 'privesc',
    label: 'PrivEsc',
    heading: 'Privilege Escalation',
    body: '- [ ] Check `sudo -l`, SUID binaries, cron jobs, and internal services.\n\n```bash\n# Escalation PoC\n```',
  },
  {
    id: 'remediation',
    label: 'Remediation',
    heading: 'Remediation & Hardening Roadmap',
    body: '- **Phase 1 (< 24 hours):** Patch exposed critical flaws, rotate compromised credentials, and disable default logins.\n- **Phase 2 (< 7 days):** Enforce least privilege, harden service permissions, and segment network tiers.\n- **Phase 3 (< 30 days):** Enable centralized audit logging, EDR/SIEM alerting, and recurring reviews.',
  },
  {
    id: 'loot',
    label: 'Loot & Flags',
    heading: 'Captured Loot & Flags',
    body: '| Item | Value | Source |\n| :--- | :--- | :--- |\n| Credentials | `user:pass` | Enumeration |\n| User Flag | `FLAG{...}` | Foothold |\n| Root Flag | `FLAG{...}` | Escalation |',
  },
  {
    id: 'blank',
    label: 'Blank Section',
    heading: 'New Section',
    body: '',
  },
];

const FRONTMATTER_RE = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/;
const DIVIDER_LINE_RE = /^[ \t]*---[ \t]*$/;

function parseFrontmatterFields(raw: string): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const line of raw.split(/\r?\n/)) {
    const idx = line.indexOf(':');
    if (idx <= 0) continue;
    const key = line.slice(0, idx).trim();
    const rawVal = line.slice(idx + 1).trim();
    let val = rawVal;
    if (rawVal.length >= 2 && rawVal.startsWith('"') && rawVal.endsWith('"')) {
      val = rawVal.slice(1, -1).replace(/\\(["\\])/g, '$1');
    } else if (rawVal.length >= 2 && rawVal.startsWith("'") && rawVal.endsWith("'")) {
      val = rawVal.slice(1, -1).replace(/''/g, "'");
    }
    if (key) fields[key] = val;
  }
  return fields;
}

/**
 * Strips ONLY the single structural separator between sections (`\n\n---\n\n` or `\n\n`),
 * preserving every user-typed trailing space and extra newline intact.
 */
function stripSectionSeparator(lines: readonly string[], isLast: boolean): { text: string; hasDivider: boolean } {
  const copy = [...lines];
  if (isLast) {
    if (copy.length > 0 && copy[copy.length - 1] === '') copy.pop();
    return { text: copy.join('\n'), hasDivider: false };
  }
  if (copy.length > 0 && copy[copy.length - 1] === '') copy.pop();
  if (copy.length > 0 && DIVIDER_LINE_RE.test(copy[copy.length - 1])) {
    copy.pop();
    if (copy.length > 0 && copy[copy.length - 1] === '') copy.pop();
    return { text: copy.join('\n'), hasDivider: true };
  }
  return { text: copy.join('\n'), hasDivider: false };
}

/**
 * Losslessly splits a writeup Markdown string into frontmatter, preamble, and top-level `## ` sections.
 * Respects CommonMark fenced code blocks so `## ` lines inside code snippets never split sections,
 * and preserves live user-typed trailing spaces and newlines during Guided editing.
 */
export function parseWriteupDocument(markdown: string): ParsedWriteupDocument {
  const fmMatch = FRONTMATTER_RE.exec(markdown);
  const hasFrontmatter = Boolean(fmMatch);
  const frontmatterRaw = fmMatch ? fmMatch[1] : '';
  const frontmatterFields = hasFrontmatter ? parseFrontmatterFields(frontmatterRaw) : {};
  const rest = fmMatch ? markdown.slice(fmMatch[0].length) : markdown;

  const preambleLines: string[] = [];
  const rawSections: { heading: string; lines: string[] }[] = [];
  let fence = { char: '', len: 0 };

  const allLines = rest.split(/\r?\n/);
  if (hasFrontmatter && allLines.length > 0 && allLines[0] === '') {
    allLines.shift();
  }

  for (const line of allLines) {
    const nextFence = isFenceLineState(line, fence);
    if (nextFence !== fence) {
      fence = nextFence;
      if (rawSections.length > 0) rawSections[rawSections.length - 1].lines.push(line);
      else preambleLines.push(line);
      continue;
    }
    if (!fence.char) {
      const h2 = /^## (.*)$/.exec(line);
      if (h2) {
        rawSections.push({ heading: h2[1], lines: [] });
        continue;
      }
    }
    if (rawSections.length > 0) rawSections[rawSections.length - 1].lines.push(line);
    else preambleLines.push(line);
  }

  const preambleSplit =
    rawSections.length > 0
      ? stripSectionSeparator(preambleLines, false)
      : { text: hasFrontmatter ? stripSectionSeparator(preambleLines, true).text : preambleLines.join('\n'), hasDivider: false };

  const sections: WriteupSection[] = rawSections.map((sec, idx) => {
    const split = stripSectionSeparator(sec.lines, idx === rawSections.length - 1);
    return {
      id: `sec-${idx}`,
      heading: sec.heading,
      body: split.text,
      trailingDivider: split.hasDivider,
    };
  });

  return {
    hasFrontmatter,
    frontmatterRaw,
    frontmatterFields,
    preamble: preambleSplit.text,
    preambleDivider: preambleSplit.hasDivider,
    sections,
  };
}

/** Serializes a parsed document back to clean Markdown, preserving spaces, newlines, frontmatter, and dividers. */
export function serializeWriteupDocument(doc: ParsedWriteupDocument): string {
  const chunks: string[] = [];

  if (doc.hasFrontmatter && doc.frontmatterRaw.trim().length > 0) {
    chunks.push(`---\n${doc.frontmatterRaw.replace(/\r?\n+$/, '')}\n---`);
  }

  if (doc.preamble.length > 0) {
    chunks.push(doc.preamble);
  }

  const hasSections = doc.sections.length > 0;
  let result = chunks.join('\n\n');

  if (hasSections) {
    if (result.length > 0) {
      result += doc.preambleDivider ? '\n\n---\n\n' : '\n\n';
    }
    doc.sections.forEach((sec, idx) => {
      const headingLine = `## ${sec.heading.replace(/\r?\n/g, ' ')}`;
      result += sec.body.length > 0 ? `${headingLine}\n${sec.body}` : headingLine;
      if (idx < doc.sections.length - 1) {
        result += sec.trailingDivider ? '\n\n---\n\n' : '\n\n';
      }
    });
  }

  return hasSections || doc.hasFrontmatter ? `${result}\n` : result;
}

function formatYamlValue(key: string, value: string): string {
  if (key === 'tags') {
    const clean = value.replace(/\r?\n/g, ' ');
    if (clean.startsWith('[') && clean.endsWith(']')) return clean;
    return `[${clean}]`;
  }
  const safe = value.replace(/\r?\n/g, ' ');
  return `"${safe.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

/** Immutably updates or appends a YAML frontmatter field without disturbing unrelated fields. */
export function updateFrontmatterField(
  doc: ParsedWriteupDocument,
  key: string,
  value: string,
): ParsedWriteupDocument {
  const formatted = `${key}: ${formatYamlValue(key, value)}`;
  const lines = doc.hasFrontmatter && doc.frontmatterRaw ? doc.frontmatterRaw.split(/\r?\n/) : [];
  let replaced = false;
  const nextLines = lines.map((line) => {
    const idx = line.indexOf(':');
    if (idx > 0 && line.slice(0, idx).trim() === key) {
      replaced = true;
      return formatted;
    }
    return line;
  });
  if (!replaced) nextLines.push(formatted);
  const frontmatterRaw = nextLines.join('\n');
  return {
    ...doc,
    hasFrontmatter: true,
    frontmatterRaw,
    frontmatterFields: { ...doc.frontmatterFields, [key]: value },
  };
}

/** Reads the first `# H1` report title from the preamble (outside code fences), preserving spaces. */
export function extractReportTitle(preamble: string): string {
  let fence = { char: '', len: 0 };
  for (const line of preamble.split(/\r?\n/)) {
    const nextFence = isFenceLineState(line, fence);
    if (nextFence !== fence) {
      fence = nextFence;
      continue;
    }
    if (!fence.char) {
      const m = /^# (.*)$/.exec(line);
      if (m) return m[1];
    }
  }
  return '';
}

/** Immutably updates (or prepends) the `# H1` title line inside the preamble without eating trailing spaces. */
export function updateReportTitle(preamble: string, nextTitle: string): string {
  const cleanTitle = nextTitle.replace(/\r?\n/g, ' ');
  const lines = preamble ? preamble.split(/\r?\n/) : [];
  let fence = { char: '', len: 0 };
  let found = false;
  const updated = lines.map((line) => {
    const nextFence = isFenceLineState(line, fence);
    if (nextFence !== fence) {
      fence = nextFence;
      return line;
    }
    if (!fence.char && !found && /^# /.test(line)) {
      found = true;
      return `# ${cleanTitle}`;
    }
    return line;
  });
  if (!found && cleanTitle.length > 0) {
    return lines.length > 0 ? `# ${cleanTitle}\n${preamble}` : `# ${cleanTitle}`;
  }
  return updated.join('\n');
}

export function updateSection(
  doc: ParsedWriteupDocument,
  index: number,
  patch: Partial<Pick<WriteupSection, 'heading' | 'body'>>,
): ParsedWriteupDocument {
  if (index < 0 || index >= doc.sections.length) return doc;
  return {
    ...doc,
    sections: doc.sections.map((sec, idx) => (idx === index ? { ...sec, ...patch } : sec)),
  };
}

export function moveSection(
  doc: ParsedWriteupDocument,
  index: number,
  direction: -1 | 1,
): ParsedWriteupDocument {
  const target = index + direction;
  if (index < 0 || index >= doc.sections.length || target < 0 || target >= doc.sections.length) {
    return doc;
  }
  const usesDividers = doc.preambleDivider || doc.sections.some((s) => s.trailingDivider);
  const reordered = [...doc.sections];
  const [moved] = reordered.splice(index, 1);
  reordered.splice(target, 0, moved);
  return {
    ...doc,
    sections: reordered.map((sec, idx) => ({
      ...sec,
      trailingDivider: idx < reordered.length - 1 ? usesDividers : false,
    })),
  };
}

function nextSectionNumber(sections: readonly WriteupSection[]): number | null {
  let maxNum = 0;
  for (const s of sections) {
    const m = /^(\d+)\.\s+/.exec(s.heading);
    if (m) maxNum = Math.max(maxNum, Number(m[1]));
  }
  return maxNum > 0 ? maxNum + 1 : null;
}

export function addSection(
  doc: ParsedWriteupDocument,
  heading: string,
  body: string,
): ParsedWriteupDocument {
  const usesDividers = doc.preambleDivider || doc.sections.some((s) => s.trailingDivider);
  const nextNum = nextSectionNumber(doc.sections);
  const numberedHeading =
    nextNum !== null && !/^\d+\.\s+/.test(heading) ? `${nextNum}. ${heading}` : heading;
  const prevSections = doc.sections.map((sec, idx) =>
    idx === doc.sections.length - 1 && usesDividers ? { ...sec, trailingDivider: true } : sec,
  );
  const newSection: WriteupSection = {
    id: `sec-${doc.sections.length}`,
    heading: numberedHeading,
    body,
    trailingDivider: false,
  };
  return {
    ...doc,
    preambleDivider: doc.sections.length === 0 ? doc.preambleDivider || Boolean(doc.preamble.trim()) : doc.preambleDivider,
    sections: [...prevSections, newSection],
  };
}

export function removeSection(doc: ParsedWriteupDocument, index: number): ParsedWriteupDocument {
  if (index < 0 || index >= doc.sections.length) return doc;
  const remaining = doc.sections.filter((_, idx) => idx !== index);
  return {
    ...doc,
    sections: remaining.map((sec, idx) =>
      idx === remaining.length - 1 ? { ...sec, trailingDivider: false } : sec,
    ),
  };
}

/** Returns all document markdown text preceding the end (or cursor offset) of section `index`, for auto-numbering. */
export function getMarkdownBeforeSectionOffset(
  doc: ParsedWriteupDocument,
  sectionIndex: number,
  bodyOffset?: number,
): string {
  const target = doc.sections[sectionIndex];
  if (!target) return serializeWriteupDocument(doc);
  const slicedBody = bodyOffset !== undefined ? target.body.slice(0, bodyOffset) : target.body;
  const partial: ParsedWriteupDocument = {
    ...doc,
    sections: [
      ...doc.sections.slice(0, sectionIndex),
      { ...target, body: slicedBody, trailingDivider: false },
    ],
  };
  return serializeWriteupDocument(partial);
}

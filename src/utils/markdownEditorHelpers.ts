export interface TextEditResult {
  value: string;
  selectionStart: number;
  selectionEnd: number;
}

export interface TextMatchRange {
  start: number;
  end: number;
}

const INDENT = '  ';

/** Indents (`Tab`) or outdents (`Shift+Tab`) the current line or all lines spanning a selection. */
export function applyTabIndent(
  value: string,
  start: number,
  end: number,
  outdent: boolean,
): TextEditResult {
  if (!outdent && start === end) {
    return {
      value: value.slice(0, start) + INDENT + value.slice(end),
      selectionStart: start + INDENT.length,
      selectionEnd: start + INDENT.length,
    };
  }

  const lineStart = value.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
  const lineEndIdx = value.indexOf('\n', end);
  const blockEnd = lineEndIdx === -1 ? value.length : lineEndIdx;
  const block = value.slice(lineStart, blockEnd);
  const lines = block.split('\n');

  let firstDelta = 0;
  let totalDelta = 0;
  const nextLines = lines.map((line, idx) => {
    if (!outdent) {
      if (idx === 0) firstDelta = INDENT.length;
      totalDelta += INDENT.length;
      return INDENT + line;
    }
    const stripped = line.startsWith(INDENT) ? INDENT.length : line.startsWith('\t') || line.startsWith(' ') ? 1 : 0;
    if (idx === 0) firstDelta = -stripped;
    totalDelta -= stripped;
    return line.slice(stripped);
  });

  const nextStart = Math.max(lineStart, start + firstDelta);
  const nextEnd = Math.max(nextStart, end + totalDelta);
  return {
    value: value.slice(0, lineStart) + nextLines.join('\n') + value.slice(blockEnd),
    selectionStart: nextStart,
    selectionEnd: nextEnd,
  };
}

const CHECKLIST_RE = /^([ \t]*)([-*])[ \t]+\[[ xX]\][ \t]+(.*)$/;
const BULLET_RE = /^([ \t]*)([-*+])[ \t]+(.*)$/;
const ORDERED_RE = /^([ \t]*)(\d+)\.[ \t]+(.*)$/;
const QUOTE_RE = /^([ \t]*>[ \t]*)(.*)$/;

/** Continues Markdown lists, checklists, and blockquotes on Enter; exits cleanly on an empty item. */
export function applySmartEnter(
  value: string,
  start: number,
  end: number,
): TextEditResult | null {
  if (start !== end) return null;
  const lineStart = value.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
  const beforeCaret = value.slice(lineStart, start);
  const afterCaret = value.slice(start);

  const checkMatch = CHECKLIST_RE.exec(beforeCaret);
  if (checkMatch) {
    if (!checkMatch[3].trim()) {
      return { value: value.slice(0, lineStart) + afterCaret, selectionStart: lineStart, selectionEnd: lineStart };
    }
    const prefix = `\n${checkMatch[1]}${checkMatch[2]} [ ] `;
    return { value: value.slice(0, start) + prefix + afterCaret, selectionStart: start + prefix.length, selectionEnd: start + prefix.length };
  }

  const bulletMatch = BULLET_RE.exec(beforeCaret);
  if (bulletMatch) {
    if (!bulletMatch[3].trim()) {
      return { value: value.slice(0, lineStart) + afterCaret, selectionStart: lineStart, selectionEnd: lineStart };
    }
    const prefix = `\n${bulletMatch[1]}${bulletMatch[2]} `;
    return { value: value.slice(0, start) + prefix + afterCaret, selectionStart: start + prefix.length, selectionEnd: start + prefix.length };
  }

  const orderedMatch = ORDERED_RE.exec(beforeCaret);
  if (orderedMatch) {
    if (!orderedMatch[3].trim()) {
      return { value: value.slice(0, lineStart) + afterCaret, selectionStart: lineStart, selectionEnd: lineStart };
    }
    const prefix = `\n${orderedMatch[1]}${Number(orderedMatch[2]) + 1}. `;
    return { value: value.slice(0, start) + prefix + afterCaret, selectionStart: start + prefix.length, selectionEnd: start + prefix.length };
  }

  const quoteMatch = QUOTE_RE.exec(beforeCaret);
  if (quoteMatch) {
    if (!quoteMatch[2].trim()) {
      return { value: value.slice(0, lineStart) + afterCaret, selectionStart: lineStart, selectionEnd: lineStart };
    }
    const prefix = `\n${quoteMatch[1].replace(/[ \t]+$/, '')} `;
    return { value: value.slice(0, start) + prefix + afterCaret, selectionStart: start + prefix.length, selectionEnd: start + prefix.length };
  }

  return null;
}

/** Case-insensitive literal search (safe from regex metacharacters / ReDoS). */
export function findTextMatches(text: string, query: string): TextMatchRange[] {
  if (!query) return [];
  const lowerText = text.toLowerCase();
  const lowerQuery = query.toLowerCase();
  const matches: TextMatchRange[] = [];
  let pos = 0;
  while (pos <= lowerText.length - lowerQuery.length) {
    const idx = lowerText.indexOf(lowerQuery, pos);
    if (idx === -1) break;
    matches.push({ start: idx, end: idx + lowerQuery.length });
    pos = idx + Math.max(1, lowerQuery.length);
  }
  return matches;
}

/** Replaces all case-insensitive literal matches of `query` with `replacement`. */
export function replaceAllMatches(text: string, query: string, replacement: string): { value: string; count: number } {
  const matches = findTextMatches(text, query);
  if (matches.length === 0) return { value: text, count: 0 };
  let out = '';
  let cursor = 0;
  for (const m of matches) {
    out += text.slice(cursor, m.start) + replacement;
    cursor = m.end;
  }
  out += text.slice(cursor);
  return { value: out, count: matches.length };
}

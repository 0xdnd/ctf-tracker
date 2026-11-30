import type { GlobalVariables } from '../types';
import { interpolateCommand } from './helpers';
import { isPlaceholderIp } from './ipInput';

export interface MarkdownParseOptions {
  globalVars?: GlobalVariables;
  targetIp?: string;
}

const RTL_RE = /[\u0590-\u05FF]/;
const CALLOUT_HEADER_RE = /^>\s*\[!([a-zA-Z_-]+)\]([+-])?\s*(.*)$/;

const CALLOUT_VARIANT_MAP: Record<string, string> = {
  note: 'callout-info',
  info: 'callout-info',
  abstract: 'callout-info',
  tip: 'callout-tip',
  hint: 'callout-tip',
  warning: 'callout-warn',
  caution: 'callout-warn',
  attention: 'callout-warn',
  important: 'callout-warn',
  danger: 'callout-danger',
  bug: 'callout-danger',
  failure: 'callout-danger',
  error: 'callout-danger',
  success: 'callout-success',
  check: 'callout-success',
  done: 'callout-success',
  cite: 'callout-cite',
  quote: 'callout-cite',
  question: 'callout-info',
  example: 'callout-info',
  meta: 'callout-info',
};

/** Escapes HTML special characters to neutralize XSS injection payloads. */
export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function resolveVars(opts?: MarkdownParseOptions): GlobalVariables | null {
  if (!opts?.globalVars) return null;
  if (opts.targetIp === undefined) return opts.globalVars;
  const clean = isPlaceholderIp(opts.targetIp) ? '' : opts.targetIp.trim();
  return clean === opts.globalVars.targetIp ? opts.globalVars : { ...opts.globalVars, targetIp: clean };
}

function interpolateText(raw: string, vars: GlobalVariables | null): string {
  return vars ? interpolateCommand(raw, vars) : raw;
}

/**
 * Parses inline markdown (images, links, wikilinks, inline code, bold, italic, strikethrough).
 * Tokenizes code/links/images before running emphasis regexes so underscores or asterisks inside
 * code spans (e.g. `THM{I_AM_ADMIN999}`, `nmap_quick.txt`) or URLs are never corrupted.
 */
export function parseInlineMarkdown(text: string, opts?: MarkdownParseOptions): string {
  const vars = resolveVars(opts);
  const tokens: string[] = [];
  const stash = (html: string) => {
    const idx = tokens.length;
    tokens.push(html);
    return `\u0000T${idx}\u0000`;
  };

  let out = escapeHtml(text);

  // 1. Inline code FIRST so contents are immune to emphasis/link regexes
  if (out.includes('`')) {
    out = out.replace(/`([^`\n]+)`/g, (_m, code: string) => {
      const display = vars ? escapeHtml(interpolateCommand(unescapeBasic(code), vars)) : code;
      return stash(`<code class="inline-code">${display}</code>`);
    });
  }

  // 2. Images: air-gapped zero-egress (disallows remote http/https and svg+xml)
  if (out.includes('![')) {
    out = out.replace(/!\[([^[\]\n]*)\]\(([^)\n]+)\)/g, (_m, alt: string, src: string) => {
      // eslint-disable-next-line no-control-regex -- intentionally strips ASCII control characters from the URL
      const cleanSrc = src.trim().replace(/[\0\x00-\x1f]/g, '');
      if (/^(\/(?![/\\])|\.\/|data:image\/(png|jpeg|jpg|gif|webp);base64,)/i.test(cleanSrc)) {
        return stash(`<img src="${cleanSrc}" alt="${alt}" class="writeup-img" loading="lazy" />`);
      }
      return stash(`[Image: ${alt}]`);
    });
  }

  // 3. Links: safe schemes only
  if (out.includes('](')) {
    out = out.replace(/\[([^[\]\n]+)\]\(([^)\n]+)\)/g, (_m, title: string, href: string) => {
      // eslint-disable-next-line no-control-regex -- intentionally strips ASCII control characters from the URL
      const cleanHref = href.trim().replace(/[\0\x00-\x1f]/g, '');
      if (/^(https?:\/\/|mailto:|#|\/|\.\/)/i.test(cleanHref)) {
        return stash(`<a href="${cleanHref}" target="_blank" rel="noopener noreferrer" class="writeup-link">${title}</a>`);
      }
      return stash(title);
    });
  }

  // 4. Obsidian wikilinks: [[Target#Anchor|Alias]] (non-backtracking: excludes '[' to prevent ReDoS)
  if (out.includes('[[') && out.includes(']]')) {
    out = out.replace(/\[\[([^[\]|#\n]+)(?:#([^[\]|\n]+))?(?:\|([^[\]\n]+))?\]\]/g, (_m, target: string, anchor?: string, alias?: string) => {
      const base = target.trim().split('/').pop() || target.trim();
      const label = alias ? alias.trim() : anchor ? `${base} › ${anchor.trim()}` : base;
      return stash(`<span class="wikilink">${label}</span>`);
    });
  }

  // 5. Emphasis & strikethrough on remaining prose only
  out = out.replace(/\*\*\*([^*\n]+)\*\*\*/g, '<strong><em>$1</em></strong>');
  out = out.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/__([^_\n]+)__/g, '<strong>$1</strong>');
  out = out.replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
  out = out.replace(/(?<![A-Za-z0-9])_([^_\n]+)_(?![A-Za-z0-9])/g, '<em>$1</em>');
  out = out.replace(/~~([^~\n]+)~~/g, '<del>$1</del>');

  // Restore stashed HTML tokens (loop handles nested tokens like [`code`](url) or [[`code`]])
  if (tokens.length > 0) {
    for (let pass = 0; pass < 4 && out.includes('\u0000T'); pass++) {
      // eslint-disable-next-line no-control-regex -- internal placeholder sentinel created above
      const next = out.replace(/\u0000T(\d+)\u0000/g, (_m, idx) => tokens[Number(idx)] ?? '');
      if (next === out) break;
      out = next;
    }
  }
  return out;
}

function unescapeBasic(str: string): string {
  return str
    .replace(/&#039;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&gt;/g, '>')
    .replace(/&lt;/g, '<')
    .replace(/&amp;/g, '&');
}

function buildFrontmatterHtml(frontmatterLines: string[]): string {
  const items: string[] = [];
  for (const fLine of frontmatterLines) {
    const colonIdx = fLine.indexOf(':');
    if (colonIdx > 0) {
      const key = fLine.slice(0, colonIdx).trim();
      const val = fLine.slice(colonIdx + 1).trim();
      items.push(`<div class="frontmatter-item"><dt>${escapeHtml(key)}</dt><dd>${escapeHtml(val)}</dd></div>`);
    }
  }
  const count = items.length;
  return (
    `<details class="frontmatter-box">` +
    `<summary class="frontmatter-title">Frontmatter (${count} ${count === 1 ? 'field' : 'fields'})</summary>` +
    `<dl class="frontmatter-grid">${items.join('')}</dl></details>`
  );
}

function buildCodeBlockHtml(codeLang: string, codeLines: string[], vars: GlobalVariables | null): string {
  const rawCode = codeLines.join('\n');
  const displayCode = codeLang.toLowerCase() === 'mermaid' ? rawCode : interpolateText(rawCode, vars);
  const langDisplay = codeLang || 'text';
  return (
    `<div class="codeblock-container">` +
    `<div class="codeblock-header">` +
    `<span class="codeblock-lang">${escapeHtml(langDisplay)}</span>` +
    `<button type="button" class="codeblock-copy-btn">Copy</button>` +
    `</div>` +
    `<pre><code class="language-${escapeHtml(langDisplay)}">${escapeHtml(displayCode)}</code></pre>` +
    `</div>`
  );
}

function buildTableHtml(tableRows: string[][], opts?: MarkdownParseOptions): string {
  if (tableRows.length === 0) return '';
  let html = '<div class="table-wrapper"><table><thead><tr>';
  for (const cell of tableRows[0]) html += `<th>${parseInlineMarkdown(cell, opts)}</th>`;
  html += '</tr></thead><tbody>';
  for (let i = 1; i < tableRows.length; i++) {
    html += '<tr>';
    for (const cell of tableRows[i]) html += `<td>${parseInlineMarkdown(cell, opts)}</td>`;
    html += '</tr>';
  }
  return `${html}</tbody></table></div>`;
}

function renderCalloutBlock(
  rawType: string,
  foldChar: string | undefined,
  rawTitle: string,
  bodyLines: string[],
  opts?: MarkdownParseOptions,
): string {
  const typeKey = rawType.toLowerCase();
  const variant = CALLOUT_VARIANT_MAP[typeKey] ?? 'callout-info';
  const title = rawTitle.trim() || rawType.toUpperCase();
  const bodyMarkdown = bodyLines.join('\n');
  const isRtl = RTL_RE.test(`${title} ${bodyMarkdown}`);
  const dirAttr = isRtl ? ' dir="rtl"' : '';
  const bodyHtml = bodyMarkdown.trim() ? parseMarkdownToHtml(bodyMarkdown, opts) : '';
  const titleHtml = parseInlineMarkdown(title, opts);

  if (foldChar === '+' || foldChar === '-') {
    const openAttr = foldChar === '-' ? '' : ' open';
    return (
      `<details class="callout ${variant}"${openAttr}${dirAttr}>` +
      `<summary class="callout-header">${titleHtml}</summary>` +
      `<div class="callout-body">${bodyHtml}</div></details>`
    );
  }
  return (
    `<div class="callout ${variant}"${dirAttr}>` +
    `<div class="callout-header">${titleHtml}</div>` +
    `${bodyHtml ? `<div class="callout-body">${bodyHtml}</div>` : ''}</div>`
  );
}

/**
 * Pure offline markdown-to-HTML parser matching ObsidianMarkdownBody features:
 * frontmatter, fenced code blocks, tables, Obsidian callouts, blockquotes, lists,
 * checklists, wikilinks, RTL paragraphs, and optional variable interpolation.
 */
export function parseMarkdownToHtml(markdown: string, opts?: MarkdownParseOptions): string {
  const vars = resolveVars(opts);
  const lines = markdown.split(/\r?\n/);
  const output: string[] = [];

  let inFrontmatter = false;
  const frontmatterLines: string[] = [];
  let inCodeBlock = false;
  let codeLang = '';
  const codeLines: string[] = [];
  let inTable = false;
  const tableRows: string[][] = [];
  let inList: 'ul' | 'ol' | null = null;
  let inBlockquote = false;
  const blockquoteLines: string[] = [];

  const flushBlockquote = () => {
    if (!inBlockquote) return;
    output.push(`<blockquote>${blockquoteLines.map((l) => `<p>${parseInlineMarkdown(l, opts)}</p>`).join('')}</blockquote>`);
    blockquoteLines.length = 0;
    inBlockquote = false;
  };
  const flushList = () => {
    if (!inList) return;
    output.push(`</${inList}>`);
    inList = null;
  };
  const flushTable = () => {
    if (!inTable) return;
    if (tableRows.length > 0) output.push(buildTableHtml(tableRows, opts));
    tableRows.length = 0;
    inTable = false;
  };
  const flushAll = () => {
    flushBlockquote();
    flushList();
    flushTable();
  };

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    // 1. YAML Frontmatter at start of document
    if (i === 0 && trimmed === '---') {
      inFrontmatter = true;
      continue;
    }
    if (inFrontmatter) {
      if (trimmed === '---') {
        inFrontmatter = false;
        output.push(buildFrontmatterHtml(frontmatterLines));
        frontmatterLines.length = 0;
        continue;
      }
      frontmatterLines.push(rawLine);
      continue;
    }

    // 2. Fenced Code Blocks
    if (trimmed.startsWith('```')) {
      flushAll();
      if (!inCodeBlock) {
        inCodeBlock = true;
        codeLang = trimmed.replace(/^```/, '').trim();
        codeLines.length = 0;
      } else {
        inCodeBlock = false;
        output.push(buildCodeBlockHtml(codeLang, codeLines, vars));
        codeLines.length = 0;
      }
      continue;
    }
    if (inCodeBlock) {
      codeLines.push(rawLine);
      continue;
    }

    // 3. Markdown Tables
    if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
      flushBlockquote();
      flushList();
      if (/^\|[-:| ]+\|$/.test(trimmed)) continue;
      inTable = true;
      tableRows.push(trimmed.slice(1, -1).split('|').map((c) => c.trim()));
      continue;
    } else if (inTable) {
      flushTable();
    }

    // 4. Obsidian Callouts (> [!TYPE][+-]? Title)
    const calloutMatch = trimmed.match(CALLOUT_HEADER_RE);
    if (calloutMatch) {
      flushAll();
      const bodyLines: string[] = [];
      let j = i + 1;
      while (j < lines.length) {
        const nextTrim = lines[j].trim();
        if (CALLOUT_HEADER_RE.test(nextTrim)) break;
        if (nextTrim.startsWith('>')) {
          bodyLines.push(lines[j].replace(/^\s*>\s?/, ''));
          j++;
        } else if (nextTrim === '' && j + 1 < lines.length && lines[j + 1].trim().startsWith('>') && !CALLOUT_HEADER_RE.test(lines[j + 1].trim())) {
          bodyLines.push('');
          j++;
        } else {
          break;
        }
      }
      output.push(renderCalloutBlock(calloutMatch[1], calloutMatch[2], calloutMatch[3], bodyLines, opts));
      i = j - 1;
      continue;
    }

    // 5. Plain Blockquotes
    if (trimmed.startsWith('>')) {
      flushList();
      flushTable();
      inBlockquote = true;
      blockquoteLines.push(trimmed.replace(/^>\s?/, ''));
      continue;
    } else if (inBlockquote) {
      flushBlockquote();
    }

    // 6. Horizontal Rule
    if (trimmed === '---' || trimmed === '***' || trimmed === '___') {
      flushAll();
      output.push('<hr />');
      continue;
    }

    // 7. Headings (# .. ######)
    const headerMatch = trimmed.match(/^(#{1,6})\s+(.*)$/);
    if (headerMatch) {
      flushAll();
      const level = headerMatch[1].length;
      const text = headerMatch[2];
      const anchorId = text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
      output.push(`<h${level} id="${anchorId}">${parseInlineMarkdown(text, opts)}</h${level}>`);
      continue;
    }

    // 8. Unordered & Task Lists
    const ulMatch = trimmed.match(/^[-*]\s+(.*)$/);
    if (ulMatch) {
      flushBlockquote();
      flushTable();
      if (inList !== 'ul') {
        flushList();
        inList = 'ul';
        output.push('<ul>');
      }
      const content = ulMatch[1];
      if (content.startsWith('[ ] ')) {
        output.push(`<li class="task-list-item"><input type="checkbox" disabled /> <span>${parseInlineMarkdown(content.slice(4), opts)}</span></li>`);
      } else if (content.startsWith('[x] ') || content.startsWith('[X] ')) {
        output.push(`<li class="task-list-item"><input type="checkbox" checked disabled /> <span class="task-done">${parseInlineMarkdown(content.slice(4), opts)}</span></li>`);
      } else {
        output.push(`<li>${parseInlineMarkdown(content, opts)}</li>`);
      }
      continue;
    }

    // 9. Ordered Lists
    const olMatch = trimmed.match(/^\d+\.\s+(.*)$/);
    if (olMatch) {
      flushBlockquote();
      flushTable();
      if (inList !== 'ol') {
        flushList();
        inList = 'ol';
        output.push('<ol>');
      }
      output.push(`<li>${parseInlineMarkdown(olMatch[1], opts)}</li>`);
      continue;
    }

    // 10. Blank line
    if (trimmed === '') {
      flushAll();
      continue;
    }

    // 11. Paragraph (with RTL auto-detection)
    flushAll();
    const dirAttr = RTL_RE.test(rawLine) ? ' dir="rtl"' : '';
    output.push(`<p${dirAttr}>${parseInlineMarkdown(rawLine, opts)}</p>`);
  }

  // Flush any unclosed code fence or block at EOF
  if (inCodeBlock && codeLines.length > 0) {
    output.push(buildCodeBlockHtml(codeLang, codeLines, vars));
  }
  flushAll();

  return output.join('\n');
}

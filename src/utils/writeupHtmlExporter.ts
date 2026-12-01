import type { GlobalVariables, Machine } from '../types';
import { normalizeThemePreset, type ThemePreset } from '../store/ctfTheme';
import { sanitizeHtml } from './securityUtils';
import { sanitizeFilename } from './workspaceStorage';
import { escapeHtml, parseInlineMarkdown, parseMarkdownToHtml } from './writeupMarkdownParser';
import { getPreviewParityCss, type ExportColorMode } from './writeupThemeTokens';

export { escapeHtml, parseInlineMarkdown, parseMarkdownToHtml };
export type { ExportColorMode };

export interface WriteupExportOptions {
  brandName?: string;
  author?: string;
  themePreset?: ThemePreset | string;
  colorMode?: ExportColorMode;
  globalVars?: GlobalVariables;
  targetIp?: string;
}

function getEmbeddedScript(rawMarkdown: string): string {
  let encoded = '';
  try {
    if (typeof btoa !== 'undefined') encoded = btoa(unescape(encodeURIComponent(rawMarkdown)));
  } catch {
    encoded = '';
  }
  return (
    `const RAW_MARKDOWN="${encoded}";` +
    `function copyRawMarkdown(b){try{navigator.clipboard.writeText(decodeURIComponent(escape(atob(RAW_MARKDOWN)))).then(()=>{const o=b.innerText;b.innerText="✓ Copied!";setTimeout(()=>{b.innerText=o},2e3)})}catch(e){console.error(e)}}` +
    `function toggleTheme(){const r=document.documentElement,b=document.body,l=!b.classList.contains('light-theme');b.classList.toggle('light-theme',l);b.classList.toggle('dark-theme',!l);r.classList.toggle('light',l);r.classList.toggle('dark',!l);r.setAttribute('data-mode',l?'light':'dark');const t=document.getElementById('themeToggleBtn');if(t)t.innerText=l?"🌙 Dark Mode":"☀️ Light Mode"}` +
    `function copyCode(b){const c=b.closest('.codeblock-container'),p=c&&c.querySelector('pre code');if(!p)return;navigator.clipboard.writeText(p.innerText).then(()=>{const o=b.innerText;b.innerText="Copied!";setTimeout(()=>{b.innerText=o},1800)})}` +
    `document.addEventListener('click',function(e){const b=e.target&&e.target.closest?e.target.closest('.codeblock-copy-btn'):null;if(b)copyCode(b)});`
  );
}

const field = (label: string, val: string) =>
  `<div class="target-field"><div class="target-field-label">${label}</div><div class="target-field-val">${escapeHtml(val)}</div></div>`;

function parseFrontmatterMap(md: string): Record<string, string> {
  const m = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(md);
  if (!m) return {};
  const map: Record<string, string> = {};
  for (const line of m[1].split(/\r?\n/)) {
    const idx = line.indexOf(':');
    if (idx <= 0) continue;
    const key = line.slice(0, idx).trim().toLowerCase();
    const raw = line.slice(idx + 1).trim();
    const unquoted = raw.replace(/^(['"])(.*)\1$/, '$2').trim();
    if (key && unquoted) map[key] = unquoted;
  }
  return map;
}

const isPlaceholderFlag = (v?: string) => !v || v === 'FLAG{...}';

/** Renders the shared report body markup reused by HTML export and direct PDF print. */
export function buildWriteupReportBodyHtml(
  machine: Machine,
  markdownContent: string,
  options: WriteupExportOptions = {},
): string {
  const fm = parseFrontmatterMap(markdownContent);
  const brand = options.brandName || 'ZEROBOX';
  const author = options.author || fm.author || 'ZeroBox Operator';
  const generatedDate = fm.date || new Date().toISOString().slice(0, 10);
  const targetIp = fm.target_ip || machine.ip || 'N/A';
  const platform = fm.platform || machine.platform;
  const os = fm.os || machine.os;
  const difficulty = fm.difficulty || machine.difficulty;
  const status = fm.status || machine.status || 'todo';
  const timeSpent = fm.time_spent || `${Math.round((machine.timeSpentSeconds || 0) / 60)} mins`;
  const fmUserFlag = fm.user_flag;
  const fmRootFlag = [fm.root_flag, fm.admin_flag, fm.system_flag].find((v) => !isPlaceholderFlag(v));
  const userFlag = !isPlaceholderFlag(fmUserFlag) ? fmUserFlag : machine.userFlag || 'FLAG{...}';
  const rootFlag = fmRootFlag || machine.rootFlag || 'FLAG{...}';

  const bodyHtml = sanitizeHtml(
    parseMarkdownToHtml(markdownContent, {
      globalVars: options.globalVars,
      targetIp: options.targetIp ?? (fm.target_ip || machine.ip),
    }),
  );
  const ports = machine.openPorts && machine.openPorts.length > 0 ? machine.openPorts.join(', ') : 'None recorded';

  return (
    `<main class="container"><div class="report-sheet">` +
    `<section class="target-card"><div class="target-header">` +
    `<div><div class="target-title">${escapeHtml(machine.name)}</div><div class="target-sub">Target Host Assessment &amp; Exploit Walkthrough</div></div>` +
    `<div class="badge-group"><span class="badge badge-accent">${escapeHtml(platform)}</span><span class="badge">${escapeHtml(os)}</span><span class="badge">${escapeHtml(difficulty)}</span></div>` +
    `</div><div class="target-grid">` +
    field('Target IP', targetIp) +
    field('Status', status) +
    field('Time Spent', timeSpent) +
    field('Open Ports', ports) +
    field('User Flag', userFlag) +
    field('Root Flag', rootFlag) +
    `</div></section>` +
    `<article class="writeup-body">\n${bodyHtml}\n</article>` +
    `<footer class="writeup-footer"><div>OPERATOR: ${escapeHtml(author)} // CLASSIFICATION: CONFIDENTIAL</div><div>EXPORTED: ${escapeHtml(generatedDate)} via ${escapeHtml(brand)}</div></footer>` +
    `</div></main>`
  );
}

/** Generates a complete, air-gapped standalone HTML writeup report matching the active preview theme. */
export function exportWriteupToHtml(
  machine: Machine,
  markdownContent: string,
  options: WriteupExportOptions = {},
): string {
  const brand = options.brandName || 'ZEROBOX';
  const preset = normalizeThemePreset(options.themePreset);
  const mode: ExportColorMode = options.colorMode ?? 'dark';
  const toggleLabel = mode === 'light' ? '🌙 Dark Mode' : '☀️ Light Mode';

  return (
    `<!DOCTYPE html><html lang="en" data-theme="${preset}" data-mode="${mode}" class="${mode}"><head>` +
    `<meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">` +
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' blob:; media-src 'self' data: blob:;">` +
    `<title>${escapeHtml(machine.name)} - Penetration Testing Writeup</title>` +
    `<style>\n${getPreviewParityCss(preset)}\n</style></head>` +
    `<body class="${mode === 'light' ? 'light-theme' : 'dark-theme'}">` +
    `<header class="action-bar"><div class="action-bar-brand"><span>${escapeHtml(brand)} <span class="brand-accent">// TACTICAL REPORT</span></span></div>` +
    `<div class="action-bar-controls">` +
    `<button type="button" class="btn" id="themeToggleBtn" onclick="toggleTheme()">${toggleLabel}</button>` +
    `<button type="button" class="btn" onclick="copyRawMarkdown(this)">Copy Raw .md</button>` +
    `<button type="button" class="btn btn-primary" onclick="window.print()">Print / Save PDF</button>` +
    `</div></header>` +
    buildWriteupReportBodyHtml(machine, markdownContent, options) +
    `<script>\n${getEmbeddedScript(markdownContent)}\n</script></body></html>`
  );
}

/** Triggers a browser download for the standalone offline HTML writeup report. */
export function downloadWriteupHtml(
  machine: Machine,
  markdownContent: string,
  options: WriteupExportOptions = {},
): void {
  const blob = new Blob([exportWriteupToHtml(machine, markdownContent, options)], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${sanitizeFilename((machine.name || 'target').toLowerCase().replace(/[^a-z0-9]/g, '-'), 'target')}-writeup.html`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

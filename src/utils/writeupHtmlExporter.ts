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

/** Renders the shared report body markup reused by HTML export and direct PDF print. */
export function buildWriteupReportBodyHtml(
  machine: Machine,
  markdownContent: string,
  options: WriteupExportOptions = {},
): string {
  const brand = options.brandName || 'ZEROBOX';
  const author = options.author || 'ZeroBox Operator';
  const generatedDate = new Date().toISOString().slice(0, 10);
  const bodyHtml = sanitizeHtml(
    parseMarkdownToHtml(markdownContent, {
      globalVars: options.globalVars,
      targetIp: options.targetIp ?? machine.ip,
    }),
  );
  const ports = machine.openPorts && machine.openPorts.length > 0 ? machine.openPorts.join(', ') : 'None recorded';

  return (
    `<main class="container"><div class="report-sheet">` +
    `<section class="target-card"><div class="target-header">` +
    `<div><div class="target-title">${escapeHtml(machine.name)}</div><div class="target-sub">Target Host Assessment &amp; Exploit Walkthrough</div></div>` +
    `<div class="badge-group"><span class="badge badge-accent">${escapeHtml(machine.platform)}</span><span class="badge">${escapeHtml(machine.os)}</span><span class="badge">${escapeHtml(machine.difficulty)}</span></div>` +
    `</div><div class="target-grid">` +
    field('Target IP', machine.ip || 'N/A') +
    field('Status', machine.status || 'todo') +
    field('Time Spent', `${Math.round((machine.timeSpentSeconds || 0) / 60)} mins`) +
    field('Open Ports', ports) +
    field('User Flag', machine.userFlag || 'FLAG{...}') +
    field('Root Flag', machine.rootFlag || 'FLAG{...}') +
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

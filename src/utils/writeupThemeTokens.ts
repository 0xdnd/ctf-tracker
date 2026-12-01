import { normalizeThemePreset, type ThemePreset } from '../store/ctfTheme';

export type ExportColorMode = 'dark' | 'light';

// Var order: b=base c=card s=sunken h=hover d=border g=borderStrong a=accent f=accentFg
// p=textPrimary y=textSecondary m=textMuted i=inverse e=inverseElev o=onInverse u=onInverseMuted
// Only `a` and `c` keep bare RGB triplets so rules can apply alpha (rgb(var(--a)/.15)); all others serialize as rgb(...).
const VAR_KEYS = ['b', 'c', 's', 'h', 'd', 'g', 'a', 'f', 'p', 'y', 'm', 'i', 'e', 'o', 'u'] as const;

const PALETTES: Record<ThemePreset, Record<ExportColorMode, string>> = {
  obsidian: {
    light: '244 244 245|255 255 255|228 228 231|228 228 231|228 228 231|180 180 188|7 89 133|255 255 255|9 9 11|51 65 85|82 82 91|15 15 18|28 28 33|244 244 245|161 161 170',
    dark: '9 9 11|18 18 21|12 12 15|30 30 35|39 39 42|63 63 70|14 165 233|9 9 11|244 244 245|228 228 231|161 161 170|5 5 8|20 20 24|244 244 245|161 161 170',
  },
  htb: {
    light: '241 245 249|255 255 255|226 232 240|226 232 240|203 213 225|148 163 184|18 95 46|255 255 255|15 23 42|51 65 85|71 85 105|15 23 42|30 41 59|248 250 252|148 163 184',
    dark: '0 0 0|11 16 21|5 7 10|22 32 44|28 38 51|42 58 78|159 239 0|9 9 11|255 255 255|228 228 231|148 163 184|3 6 10|14 20 28|255 255 255|148 163 184',
  },
  offsec: {
    light: '248 250 252|255 255 255|226 232 240|226 232 240|203 213 225|148 163 184|153 27 27|255 255 255|15 23 42|51 65 85|71 85 105|15 23 42|30 41 59|248 250 252|148 163 184',
    dark: '9 9 12|16 16 21|5 5 8|24 24 30|39 39 48|63 63 76|255 82 82|0 0 0|244 244 245|228 228 231|161 161 170|5 5 8|18 18 24|244 244 245|161 161 170',
  },
};

const CO_KEYS = ['wf', 'wb', 'wd', 'df', 'db', 'dd', 'sf', 'sb', 'sd'] as const;
const CO: Record<ExportColorMode, string> = {
  light: '146 64 14|254 243 199|252 211 77|185 28 28|254 226 226|252 165 165|21 115 56|220 252 231|134 239 172',
  dark: '252 211 77|50 32 8|180 83 9|252 165 165|58 16 20|185 28 28|134 239 172|14 45 28|21 128 61',
};

const FONTS = "--fs:'Inter',system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;--fm:'JetBrains Mono','Fira Code',ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;";

function serializeVars(preset: ThemePreset, mode: ExportColorMode): string {
  const vals = PALETTES[preset][mode].split('|');
  const coVals = CO[mode].split('|');
  const base = VAR_KEYS.map((k, idx) => `--${k}:${k === 'a' || k === 'c' ? vals[idx] : `rgb(${vals[idx]})`}`);
  const co = CO_KEYS.map((k, idx) => `--${k}:rgb(${coVals[idx]})`);
  return base.concat(co).join(';') + ';';
}

const B = '.writeup-body';
const D = '1px solid var(--d)';
const PBI = 'page-break-inside: avoid';
const FW = 'font-weight:600';
const BR = 'border-radius:';
const DF = 'display:flex;';
const A = 'rgb(var(--a)';

const RULES =
  '*{box-sizing:border-box;margin:0;padding:0}' +
  '.container{max-width:920px;margin:0 auto;padding:28px 24px 56px}' +
  `.report-sheet{background:rgb(var(--c));border:${D};${BR}12px;padding:24px 28px}` +
  `.target-card{background:var(--s);border:${D};${BR}12px;padding:18px 20px;margin-bottom:20px;${PBI}}` +
  `.target-header{${DF}flex-wrap:wrap;justify-content:space-between;align-items:flex-start;gap:12px;padding-bottom:14px;border-bottom:${D}}` +
  `.target-title{font-size:22px;${FW};color:var(--p);letter-spacing:-.02em;line-height:1.25}` +
  '.target-sub{font:11px var(--fm);color:var(--m);margin-top:4px}' +
  `.badge-group{${DF}flex-wrap:wrap;gap:6px}` +
  `.badge{font:600 11px var(--fm);padding:3px 9px;${BR}6px;border:${D};background:rgb(var(--c));color:var(--y)}` +
  `.badge-accent{background:${A}/.15);border-color:${A}/.4);color:${A})}` +
  '.target-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin-top:14px;font:12px var(--fm)}' +
  `.target-field{background:rgb(var(--c));border:${D};${BR}8px;padding:8px 11px}` +
  `.target-field-label{font-size:10px;color:var(--m);text-transform:uppercase;${FW};letter-spacing:.04em;margin-bottom:2px}` +
  `.target-field-val{color:var(--p);${FW};word-break:break-all}` +
  `.frontmatter-box{margin:0 0 18px;${BR}8px;border:${D};background:var(--s);font-size:12px;overflow:hidden}` +
  `.frontmatter-title{${DF}align-items:center;gap:6px;min-height:32px;padding:6px 12px;cursor:pointer;${FW};color:var(--y);list-style:none}` +
  '.frontmatter-title::-webkit-details-marker{display:none}' +
  '.frontmatter-title::before{content:"▸";font-size:10px;color:var(--m)}' +
  'details.frontmatter-box[open]>.frontmatter-title::before{content:"▾"}' +
  `.frontmatter-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:5px 16px;padding:10px 12px;border-top:${D};font:11px var(--fm)}` +
  `.frontmatter-item{${DF}gap:6px}` +
  `.frontmatter-item dt{color:var(--m);${FW}}` +
  '.frontmatter-item dd{color:var(--y);word-break:break-all}' +
  `${B}{font-size:14px;line-height:1.65;color:var(--y)}` +
  `${B} h1,${B} h2,${B} h3,${B} h4,${B} h5,${B} h6{${FW};line-height:1.25;page-break-after:avoid}` +
  `${B} h1{font-size:22px;letter-spacing:-.02em;color:var(--p);margin:24px 0 8px;padding-bottom:6px;border-bottom:1px solid ${A}/.3)}` +
  `${B} h2{font-size:18px;letter-spacing:-.015em;color:${A});margin:20px 0 8px}` +
  `${B} h3{font-size:15px;letter-spacing:-.01em;color:${A});margin:16px 0 6px}` +
  `${B} h4,${B} h5,${B} h6{font-size:14px;color:var(--y);margin:12px 0 4px}` +
  `${B} p{margin:8px 0}${B} strong{${FW};color:var(--p)}${B} em{font-style:italic;color:var(--y)}` +
  `${B} hr{border:none;border-top:1px solid ${A}/.3);margin:18px 0}` +
  `${B} a.writeup-link,${B} .wikilink{color:${A});font-weight:500;text-decoration:underline;text-underline-offset:2px;text-decoration-color:${A}/.5)}` +
  `${B} img.writeup-img{display:block;max-width:100%;height:auto;${BR}8px;border:${D};margin:10px 0;${PBI}}` +
  `.inline-code{font-family:var(--fm);font-variant-numeric:tabular-nums;background:var(--s);color:var(--p);border:${D};padding:1px 5px;${BR}4px;font-size:.9em}` +
  `.codeblock-container{margin:12px 0;${BR}12px;background:var(--i);color:var(--o);border:${D};overflow:hidden;${PBI}}` +
  `.codeblock-header{${DF}align-items:center;justify-content:space-between;padding:6px 12px;background:var(--e);font:500 11px var(--fm);color:var(--u)}` +
  `.codeblock-copy-btn{background:transparent;border:1px solid rgb(255 255 255/.14);${BR}5px;color:var(--u);cursor:pointer;font:11px var(--fs);padding:2px 8px}` +
  '.codeblock-copy-btn:hover{background:var(--i);color:var(--o)}' +
  '.codeblock-container pre{padding:14px;overflow-x:auto;margin:0;font:13px/1.6 var(--fm);font-variant-numeric:tabular-nums;color:var(--o);white-space:pre-wrap;word-break:break-word}' +
  `${B} blockquote{margin:10px 0;padding:4px 0 4px 14px;border-left:2px solid ${A}/.5);font-style:italic;color:var(--y)}${B} blockquote p{margin:4px 0}` +
  `.callout{margin:12px 0;${BR}8px;border:${D};border-left-width:2px;background:var(--s);overflow:hidden;${PBI}}` +
  `.callout-header{${DF}align-items:center;justify-content:space-between;padding:8px 14px;font-size:12px;${FW};color:var(--y);list-style:none}` +
  'summary.callout-header{cursor:pointer}summary.callout-header::-webkit-details-marker{display:none}' +
  `.callout-body{padding:6px 16px 12px;border-top:${D};font-size:14px;color:var(--y)}` +
  '.callout-warn{border-color:var(--wd);background:var(--wb)}.callout-warn>.callout-header{color:var(--wf)}' +
  '.callout-danger{border-color:var(--dd);background:var(--db)}.callout-danger>.callout-header{color:var(--df)}' +
  '.callout-success{border-color:var(--sd);background:var(--sb)}.callout-success>.callout-header{color:var(--sf)}' +
  '.callout-cite{border-color:var(--g)}' +
  `${B} ul,${B} ol{margin:8px 0 8px 20px}${B} li{margin:4px 0;color:var(--y);line-height:1.6}` +
  `${B} li.task-list-item{list-style:none;margin-left:-20px;${DF}align-items:baseline;gap:8px;padding:3px 6px;${BR}6px}` +
  `${B} li.task-list-item .task-done{text-decoration:line-through;color:var(--m)}` +
  `.table-wrapper{margin:16px 0;overflow-x:auto;${BR}12px;border:1px solid ${A}/.4);background:var(--s);${PBI}}` +
  `${B} table{width:100%;border-collapse:collapse;font-size:13px;text-align:left;${PBI}}` +
  `${B} thead{background:${A}/.15);color:${A});border-bottom:1px solid ${A}/.5)}` +
  `${B} th{padding:10px 16px;${FW}}${B} th:first-child{white-space:nowrap}` +
  `${B} tbody tr{border-top:${D}}${B} tbody tr:first-child{border-top:none}` +
  `${B} td{padding:10px 16px;color:var(--p)}${B} td:first-child{white-space:nowrap;${FW};color:${A})}` +
  `.writeup-footer{margin-top:28px;padding-top:16px;border-top:${D};${DF}flex-wrap:wrap;justify-content:space-between;gap:8px;font:11px var(--fm);color:var(--m)}`;

/** Generates standalone offline CSS matching Writeup Studio's live preview for the chosen preset. */
export function getPreviewParityCss(presetInput?: ThemePreset | string): string {
  const preset = normalizeThemePreset(presetInput);
  const darkVars = serializeVars(preset, 'dark');
  const lightVars = serializeVars(preset, 'light');

  return (
    `:root{${FONTS}${darkVars}}html.light,body.light-theme{${lightVars}}html.dark,body.dark-theme{${darkVars}}` +
    `html,body{background:var(--b);color:var(--p);font:14px/1.65 var(--fs);min-height:100vh;-webkit-font-smoothing:antialiased;font-variant-numeric:tabular-nums}` +
    `.action-bar {position:sticky;top:0;z-index:100;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;padding:10px 24px;background:rgb(var(--c)/.94);backdrop-filter:blur(8px);border-bottom:1px solid var(--d)}` +
    `.action-bar-brand{font:700 12px var(--fm);letter-spacing:.04em;color:var(--p);display:flex;align-items:center;gap:8px}` +
    `.brand-accent{color:rgb(var(--a))}.action-bar-controls{display:flex;flex-wrap:wrap;gap:8px}` +
    `.btn{display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border-radius:8px;font:600 12px var(--fs);cursor:pointer;border:1px solid var(--d);background:var(--s);color:var(--p)}` +
    `.btn:hover{border-color:var(--g);background:var(--h)}` +
    `.btn-primary{background:rgb(var(--a));color:var(--f);border-color:rgb(var(--a))}.btn-primary:hover{opacity:.9}` +
    RULES +
    `@media print{@page{margin:0}html,body{-webkit-print-color-adjust:exact!important;print-color-adjust:exact!important;background:var(--b)!important;color:var(--p)!important}` +
    `.action-bar { display: none !important; }.codeblock-copy-btn{display:none!important}` +
    `.container{max-width:100%!important;padding:14mm!important;margin:0!important}.report-sheet{border-radius:10px!important}` +
    `.target-card,.codeblock-container,.callout,.table-wrapper,table,img.writeup-img{page-break-inside: avoid !important;break-inside:avoid!important}` +
    `.writeup-body h1,.writeup-body h2,.writeup-body h3,.writeup-body h4{page-break-after:avoid!important;break-after:avoid!important}}`
  );
}

/** Generates scoped CSS for the in-document `#zerobox-writeup-print-root` PDF print portal. */
export function getScopedPrintCss(presetInput: ThemePreset | string | undefined, mode: ExportColorMode): string {
  const preset = normalizeThemePreset(presetInput);
  const vars = serializeVars(preset, mode);
  const scoped = RULES.replace(
    /(^|\})([^{}]+)\{/g,
    (_m, lead: string, sel: string) =>
      `${lead}${sel
        .split(',')
        .map((s) => `#zerobox-writeup-print-root ${s.trim()}`)
        .join(',')}{`,
  );
  return (
    `#zerobox-writeup-print-root{${FONTS}${vars}background:var(--b);color:var(--p);font:14px/1.65 var(--fs);min-height:100vh;-webkit-print-color-adjust:exact!important;print-color-adjust:exact!important}` +
    scoped +
    `@media print{@page{margin:0}#zerobox-writeup-print-root .container{max-width:100%!important;padding:12mm 14mm!important;margin:0!important}#zerobox-writeup-print-root .codeblock-copy-btn{display:none!important}}`
  );
}

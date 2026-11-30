import { normalizeThemePreset, type ThemePreset } from '../store/ctfTheme';

export type ExportColorMode = 'dark' | 'light';

// Var order: b=base c=card s=sunken h=hover d=border g=borderStrong a=accent f=accentFg
// p=textPrimary y=textSecondary m=textMuted i=inverse e=inverseElev o=onInverse u=onInverseMuted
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

const CO: Record<ExportColorMode, string> = {
  light: '--wf:146 64 14;--wb:254 243 199;--wd:252 211 77;--df:185 28 28;--db:254 226 226;--dd:252 165 165;--sf:21 115 56;--sb:220 252 231;--sd:134 239 172;',
  dark: '--wf:252 211 77;--wb:50 32 8;--wd:180 83 9;--df:252 165 165;--db:58 16 20;--dd:185 28 28;--sf:134 239 172;--sb:14 45 28;--sd:21 128 61;',
};

const FONTS = "--fs:'Inter',system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;--fm:'JetBrains Mono','Fira Code',ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;";

function serializeVars(preset: ThemePreset, mode: ExportColorMode): string {
  const vals = PALETTES[preset][mode].split('|');
  return VAR_KEYS.map((k, idx) => `--${k}:${vals[idx]}`).join(';') + ';' + CO[mode];
}

const RULES =
  '*{box-sizing:border-box;margin:0;padding:0}' +
  '.container{max-width:920px;margin:0 auto;padding:28px 24px 56px}' +
  '.report-sheet{background:rgb(var(--c));border:1px solid rgb(var(--d));border-radius:12px;padding:24px 28px}' +
  '.target-card{background:rgb(var(--s));border:1px solid rgb(var(--d));border-radius:12px;padding:18px 20px;margin-bottom:20px;page-break-inside: avoid}' +
  '.target-header{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-start;gap:12px;padding-bottom:14px;border-bottom:1px solid rgb(var(--d))}' +
  '.target-title{font-size:22px;font-weight:600;color:rgb(var(--p));letter-spacing:-.02em;line-height:1.25}' +
  '.target-sub{font:11px var(--fm);color:rgb(var(--m));margin-top:4px}' +
  '.badge-group{display:flex;flex-wrap:wrap;gap:6px}' +
  '.badge{font:600 11px var(--fm);padding:3px 9px;border-radius:6px;border:1px solid rgb(var(--d));background:rgb(var(--c));color:rgb(var(--y))}' +
  '.badge-accent{background:rgb(var(--a)/.15);border-color:rgb(var(--a)/.4);color:rgb(var(--a))}' +
  '.target-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin-top:14px;font:12px var(--fm)}' +
  '.target-field{background:rgb(var(--c));border:1px solid rgb(var(--d));border-radius:8px;padding:8px 11px}' +
  '.target-field-label{font-size:10px;color:rgb(var(--m));text-transform:uppercase;font-weight:600;letter-spacing:.04em;margin-bottom:2px}' +
  '.target-field-val{color:rgb(var(--p));font-weight:600;word-break:break-all}' +
  '.frontmatter-box{margin:0 0 18px;border-radius:8px;border:1px solid rgb(var(--d));background:rgb(var(--s));font-size:12px;overflow:hidden}' +
  '.frontmatter-title{display:flex;align-items:center;gap:6px;min-height:32px;padding:6px 12px;cursor:pointer;font-weight:600;color:rgb(var(--y));list-style:none}' +
  '.frontmatter-title::-webkit-details-marker{display:none}' +
  '.frontmatter-title::before{content:"▸";font-size:10px;color:rgb(var(--m))}' +
  'details.frontmatter-box[open]>.frontmatter-title::before{content:"▾"}' +
  '.frontmatter-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:5px 16px;padding:10px 12px;border-top:1px solid rgb(var(--d));font:11px var(--fm)}' +
  '.frontmatter-item{display:flex;gap:6px}' +
  '.frontmatter-item dt{color:rgb(var(--m));font-weight:600}' +
  '.frontmatter-item dd{color:rgb(var(--y));word-break:break-all}' +
  '.writeup-body{font-size:14px;line-height:1.65;color:rgb(var(--y))}' +
  '.writeup-body h1,.writeup-body h2,.writeup-body h3,.writeup-body h4,.writeup-body h5,.writeup-body h6{font-weight:600;line-height:1.25;page-break-after:avoid}' +
  '.writeup-body h1{font-size:22px;letter-spacing:-.02em;color:rgb(var(--p));margin:24px 0 8px;padding-bottom:6px;border-bottom:1px solid rgb(var(--a)/.3)}' +
  '.writeup-body h2{font-size:18px;letter-spacing:-.015em;color:rgb(var(--a));margin:20px 0 8px}' +
  '.writeup-body h3{font-size:15px;letter-spacing:-.01em;color:rgb(var(--a));margin:16px 0 6px}' +
  '.writeup-body h4,.writeup-body h5,.writeup-body h6{font-size:14px;color:rgb(var(--y));margin:12px 0 4px}' +
  '.writeup-body p{margin:8px 0}' +
  '.writeup-body strong{font-weight:600;color:rgb(var(--p))}' +
  '.writeup-body em{font-style:italic;color:rgb(var(--y))}' +
  '.writeup-body hr{border:none;border-top:1px solid rgb(var(--a)/.3);margin:18px 0}' +
  '.writeup-body a.writeup-link,.writeup-body .wikilink{color:rgb(var(--a));font-weight:500;text-decoration:underline;text-underline-offset:2px;text-decoration-color:rgb(var(--a)/.5)}' +
  '.writeup-body img.writeup-img{display:block;max-width:100%;height:auto;border-radius:8px;border:1px solid rgb(var(--d));margin:10px 0;page-break-inside: avoid}' +
  '.inline-code{font-family:var(--fm);font-variant-numeric:tabular-nums;background:rgb(var(--s));color:rgb(var(--p));border:1px solid rgb(var(--d));padding:1px 5px;border-radius:4px;font-size:.9em}' +
  '.codeblock-container{margin:12px 0;border-radius:12px;background:rgb(var(--i));color:rgb(var(--o));border:1px solid rgb(var(--d));overflow:hidden;page-break-inside: avoid}' +
  '.codeblock-header{display:flex;align-items:center;justify-content:space-between;padding:6px 12px;background:rgb(var(--e));font:500 11px var(--fm);color:rgb(var(--u))}' +
  '.codeblock-copy-btn{background:transparent;border:1px solid rgb(255 255 255/.14);border-radius:5px;color:rgb(var(--u));cursor:pointer;font:11px var(--fs);padding:2px 8px}' +
  '.codeblock-copy-btn:hover{background:rgb(var(--i));color:rgb(var(--o))}' +
  '.codeblock-container pre{padding:14px;overflow-x:auto;margin:0;font:13px/1.6 var(--fm);font-variant-numeric:tabular-nums;color:rgb(var(--o));white-space:pre-wrap;word-break:break-word}' +
  '.writeup-body blockquote{margin:10px 0;padding:4px 0 4px 14px;border-left:2px solid rgb(var(--a)/.5);font-style:italic;color:rgb(var(--y))}' +
  '.writeup-body blockquote p{margin:4px 0}' +
  '.callout{margin:12px 0;border-radius:8px;border:1px solid rgb(var(--d));border-left-width:2px;background:rgb(var(--s));overflow:hidden;page-break-inside: avoid}' +
  '.callout-header{display:flex;align-items:center;justify-content:space-between;padding:8px 14px;font-size:12px;font-weight:600;color:rgb(var(--y));list-style:none}' +
  'summary.callout-header{cursor:pointer}summary.callout-header::-webkit-details-marker{display:none}' +
  '.callout-body{padding:6px 16px 12px;border-top:1px solid rgb(var(--d));font-size:14px;color:rgb(var(--y))}' +
  '.callout-warn{border-color:rgb(var(--wd));background:rgb(var(--wb))}.callout-warn>.callout-header{color:rgb(var(--wf))}' +
  '.callout-danger{border-color:rgb(var(--dd));background:rgb(var(--db))}.callout-danger>.callout-header{color:rgb(var(--df))}' +
  '.callout-success{border-color:rgb(var(--sd));background:rgb(var(--sb))}.callout-success>.callout-header{color:rgb(var(--sf))}' +
  '.callout-cite{border-color:rgb(var(--g))}' +
  '.writeup-body ul,.writeup-body ol{margin:8px 0 8px 20px}' +
  '.writeup-body li{margin:4px 0;color:rgb(var(--y));line-height:1.6}' +
  '.writeup-body li.task-list-item{list-style:none;margin-left:-20px;display:flex;align-items:baseline;gap:8px;padding:3px 6px;border-radius:6px}' +
  '.writeup-body li.task-list-item .task-done{text-decoration:line-through;color:rgb(var(--m))}' +
  '.table-wrapper{margin:16px 0;overflow-x:auto;border-radius:12px;border:1px solid rgb(var(--a)/.4);background:rgb(var(--s));page-break-inside: avoid}' +
  '.writeup-body table{width:100%;border-collapse:collapse;font-size:13px;text-align:left;page-break-inside: avoid}' +
  '.writeup-body thead{background:rgb(var(--a)/.15);color:rgb(var(--a));border-bottom:1px solid rgb(var(--a)/.5)}' +
  '.writeup-body th{padding:10px 16px;font-weight:600}.writeup-body th:first-child{white-space:nowrap}' +
  '.writeup-body tbody tr{border-top:1px solid rgb(var(--d))}.writeup-body tbody tr:first-child{border-top:none}' +
  '.writeup-body td{padding:10px 16px;color:rgb(var(--p))}.writeup-body td:first-child{white-space:nowrap;font-weight:600;color:rgb(var(--a))}' +
  '.writeup-footer{margin-top:28px;padding-top:16px;border-top:1px solid rgb(var(--d));display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px;font:11px var(--fm);color:rgb(var(--m))}';

/** Generates standalone offline CSS matching Writeup Studio's live preview for the chosen preset. */
export function getPreviewParityCss(presetInput?: ThemePreset | string): string {
  const preset = normalizeThemePreset(presetInput);
  const darkVars = serializeVars(preset, 'dark');
  const lightVars = serializeVars(preset, 'light');

  return (
    `:root{${FONTS}${darkVars}}html.light,body.light-theme{${lightVars}}html.dark,body.dark-theme{${darkVars}}` +
    `html,body{background:rgb(var(--b));color:rgb(var(--p));font:14px/1.65 var(--fs);min-height:100vh;-webkit-font-smoothing:antialiased;font-variant-numeric:tabular-nums}` +
    `.action-bar {position:sticky;top:0;z-index:100;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;padding:10px 24px;background:rgb(var(--c)/.94);backdrop-filter:blur(8px);border-bottom:1px solid rgb(var(--d))}` +
    `.action-bar-brand{font:700 12px var(--fm);letter-spacing:.04em;color:rgb(var(--p));display:flex;align-items:center;gap:8px}` +
    `.brand-accent{color:rgb(var(--a))}.action-bar-controls{display:flex;flex-wrap:wrap;gap:8px}` +
    `.btn{display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border-radius:8px;font:600 12px var(--fs);cursor:pointer;border:1px solid rgb(var(--d));background:rgb(var(--s));color:rgb(var(--p))}` +
    `.btn:hover{border-color:rgb(var(--g));background:rgb(var(--h))}` +
    `.btn-primary{background:rgb(var(--a));color:rgb(var(--f));border-color:rgb(var(--a))}.btn-primary:hover{opacity:.9}` +
    RULES +
    `@media print{@page{margin:0}html,body{-webkit-print-color-adjust:exact!important;print-color-adjust:exact!important;background:rgb(var(--b))!important;color:rgb(var(--p))!important}` +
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
    `#zerobox-writeup-print-root{${FONTS}${vars}background:rgb(var(--b));color:rgb(var(--p));font:14px/1.65 var(--fs);min-height:100vh;-webkit-print-color-adjust:exact!important;print-color-adjust:exact!important}` +
    scoped +
    `@media print{@page{margin:0}#zerobox-writeup-print-root .container{max-width:100%!important;padding:12mm 14mm!important;margin:0!important}#zerobox-writeup-print-root .codeblock-copy-btn{display:none!important}}`
  );
}

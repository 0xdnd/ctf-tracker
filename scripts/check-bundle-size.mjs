#!/usr/bin/env node
// Bundle-size budget. Run after `vite build`.
// Fails if the largest entry chunk (index-*.js) exceeds MAX_ENTRY_BYTES, or if the
// total JS under dist/assets (minus the lazy vendor-mermaid-* chunks, which have their own
// limit) exceeds the recorded baseline + 10%.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const KB = 1024;
// Entry measured at 514.8 KB on 2026-10-18 (after v2.0 tactical HUD & offline suite); limit = +10%, rounded up.
// 2026-11-14: the mobile menu sheet, the header settings menu and the Tauri API glue moved to lazy chunks; entry measured
// 538.7 KB (was 559.4 KB), so the limit dropped from 560 KB to 549 KB (measured + 10 KB) to lock the saving in.
// 2026-11-22 (Phase E): KanbanBoard went lazy and the store split landed; entry measured 476.0 KB, so the limit
// dropped from 549 KB to 486 KB (measured + 10 KB, owner decision). New UI goes behind React.lazy (AGENTS.md).
const MAX_ENTRY_BYTES = 486 * KB;
// Total JS measured on 2026-10-18 (56 files). Update deliberately when the app grows.
// 2026-11-05 (import panel): measured 3,315,889 B total; baseline raised so limit = 3,316,500 B (baseline * 1.10).
// 2026-11-05: +30 KB covers the OSCP points calculator, pass card and first-run tour features.
// 2026-11-06 (desktop updater UI): measured 3,350,930 B total; baseline raised +30 KB (3_015_000 + 60 KB) so limit = 3,384,084 B (~1% headroom).
// 2026-11-08 (notes Mermaid diagrams): measured 3,384,229 B total (145 B over: ~400 B lazy-import glue in
// ObsidianMarkdownBody plus ~20 B from an unrelated GridView edit); baseline +1 KB so limit = 3,385,210 B.
// user-approved 2026-11-08: +50 KB for notes dock upgrade (baseline +50 KB; entry limit unchanged).
// user-approved 2026-11-12: +25 KB for CSV machine import (lazy) and OSCP vs CPTS guide; measured 3,366.5 KB total vs 3,360.9 KB limit (entry limit unchanged).
// user-approved 2026-11-16: +14 KB baseline (~+15 KB limit) for the page UX-100 plan (empty/error states, show-more lists, export menu).
// user-approved 2026-11-17: +30 KB for THM catalog refresh (559 THM rows); measured ~3,415 KB total vs 3,388.4 KB limit (entry limit unchanged).
// user-approved 2026-11-30: +15 KB for preview-matched HTML/PDF writeup exports (all 6 theme presets x modes), report templates, and offline AI Brief (entry limit unchanged).
// user-approved 2026-12-01: +60 KB for Writeup Guided Builder, Finding Composer, and Inline Timer Editor (entry limit unchanged).
// user-approved 2026-12-01: +75 KB for lazy PrivEsc & PEAS Triage (LinPEAS, WinPEAS, sudo -l, SUID, capabilities) + Full-Path Unix Binary Reference (entry limit unchanged).
// plan-approved 2026-12-10: +15 KB baseline (~+16.5 KB limit) for PrivEsc "Next step (lab)" cards (privescNextSteps.ts); measured 3,616.4 KB total vs 3,601.8 KB limit (entry limit unchanged).
// 2026-12-10: +10 KB more for per-binary wrapper/reader recipes that replace broken generic commands (measured 3,624.3 KB vs 3,618.3 KB limit).
// 2026-12-10: +5 KB more for the audited wildcard/reader recipes (measured 3,631.0 KB vs 3,629.3 KB limit).
// plan-approved 2026-12-11: +20 KB baseline for the command-accuracy plan (cheatsheet runsOn + fixes, pivoting, checklist); measured 3,635.0 KB vs 3,634.8 KB at the cheatsheet step. Lazy-loading would not lower this total; entry limit unchanged.
// user-approved 2026-12-15: +15 KB baseline (~+16.5 KB limit) for Dependabot PR #40 runtime dep bumps (@tanstack/react-virtual +7.05 kB, dompurify +2.05 kB, react-router-dom +0.44 kB, lucide-react -1.05 kB) and catalog-sync headroom; entry limit unchanged.
const BASELINE_TOTAL_BYTES = 3_015_000 + 150 * 1024 + 30 * 1024 + 15 * 1024 + 60 * 1024 + 75 * 1024 + 15 * 1024 + 10 * 1024 + 5 * 1024 + 20 * 1024 + 15 * 1024;
const MAX_TOTAL_BYTES = Math.floor(BASELINE_TOTAL_BYTES * 1.10);
// Mermaid (notes diagrams) loads only when a note with a mermaid block is read, so its chunks
// are budgeted on their own. Measured 3,421,491 B (57 files) on 2026-11-08; limit = +10%.
const MAX_MERMAID_BYTES = Math.floor(3_421_491 * 1.10);
const isMermaidChunk = (name) => name.startsWith('vendor-mermaid-');

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const assetsDir = path.join(root, 'dist', 'assets');

if (!fs.existsSync(assetsDir)) {
  console.error('dist/assets not found. Run `npx vite build` first.');
  process.exit(1);
}

const files = fs
  .readdirSync(assetsDir)
  .filter((f) => f.endsWith('.js'))
  .map((f) => ({ name: f, bytes: fs.statSync(path.join(assetsDir, f)).size }))
  .sort((a, b) => b.bytes - a.bytes);

const appFiles = files.filter((f) => !isMermaidChunk(f.name));
const mermaidFiles = files.filter((f) => isMermaidChunk(f.name));
const total = appFiles.reduce((sum, f) => sum + f.bytes, 0);
const mermaidTotal = mermaidFiles.reduce((sum, f) => sum + f.bytes, 0);
const entries = files.filter((f) => /^index-.*\.js$/.test(f.name));
const largestEntry = entries[0];
const fmt = (n) => `${(n / KB).toFixed(1)} KB`;

console.log('Largest JS chunks');
console.log('| File | Size |');
console.log('| --- | ---: |');
for (const f of appFiles.slice(0, 10)) console.log(`| ${f.name} | ${fmt(f.bytes)} |`);
console.log('');
console.log('| Check | Actual | Limit | Result |');
console.log('| --- | ---: | ---: | --- |');

let failed = false;
const row = (label, actual, limit) => {
  const ok = actual <= limit;
  if (!ok) failed = true;
  console.log(`| ${label} | ${fmt(actual)} | ${fmt(limit)} | ${ok ? 'PASS' : 'FAIL'} |`);
};

if (!largestEntry) {
  console.error('No index-*.js entry chunk found in dist/assets.');
  process.exit(1);
}
row(`entry ${largestEntry.name}`, largestEntry.bytes, MAX_ENTRY_BYTES);
row(`total JS (${appFiles.length} files, excl. mermaid)`, total, MAX_TOTAL_BYTES);
row(`mermaid lazy JS (${mermaidFiles.length} files)`, mermaidTotal, MAX_MERMAID_BYTES);

if (failed) {
  console.error('\nBundle size budget exceeded.');
  process.exit(1);
}

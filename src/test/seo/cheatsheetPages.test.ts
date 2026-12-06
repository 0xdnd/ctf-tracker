import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';

const ROOT = path.resolve(__dirname, '..', '..', '..');

type Topic = { slug: string; items: { id: string }[] };
type Guide = { intro: string[]; groups: { heading: string; prose: string[]; items: string[] }[] };

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { getModel } = require('../../../scripts/lib/content-model.cjs');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { CHEATSHEET_GUIDES } = require('../../../scripts/lib/cheatsheet-guides.cjs') as { CHEATSHEET_GUIDES: Record<string, Guide> };

const SNAPSHOTS: Record<string, { title: string; h1: string; desc: string }> = {
  web: {
    title: 'Web &amp; Directory Fuzzing Cheatsheet: OSCP &amp; CTF Commands',
    h1: 'Web &amp; Directory Fuzzing cheatsheet',
    desc: 'Web &amp; Directory Fuzzing cheatsheet: 12 tested commands for OSCP, CPTS and CTF labs, including ffuf Directory &amp; Endpoint Fuzzing.',
  },
  pivoting: {
    title: 'Pivoting &amp; Tunnels Cheatsheet: OSCP &amp; CTF Commands | ZeroBox',
    h1: 'Pivoting &amp; Tunnels cheatsheet',
    desc: 'Pivoting &amp; Tunnels cheatsheet: 9 tested commands for OSCP, CPTS and CTF labs, including Chisel Attacker Reverse Tunnel Server.',
  },
  network: {
    title: 'Recon &amp; Port Scanning Cheatsheet: OSCP &amp; CTF Commands',
    h1: 'Recon &amp; Port Scanning cheatsheet',
    desc: 'Recon &amp; Port Scanning cheatsheet: 11 tested commands for OSCP, CPTS and CTF labs, including Fast SYN Scan (Top 1000 Ports), All-Port TCP Exhaustive Scan.',
  },
  'file-transfer': {
    title: 'File Transfers Cheatsheet: OSCP &amp; CTF Commands | ZeroBox',
    h1: 'File Transfers cheatsheet',
    desc: 'File Transfers cheatsheet: 10 tested commands for OSCP, CPTS and CTF labs, including Python 3 Quick HTTP Server, PowerShell In-Memory Download &amp; Execute.',
  },
  'linux-privesc': {
    title: 'Linux PrivEsc &amp; TTY Cheatsheet: OSCP &amp; CTF Commands',
    h1: 'Linux PrivEsc &amp; TTY cheatsheet',
    desc: 'Linux PrivEsc &amp; TTY cheatsheet: 12 tested commands for OSCP, CPTS and CTF labs, including TTY Interactive Shell Stabilization (Python + stty).',
  },
  exploitation: {
    title: 'Exploitation &amp; Payloads Cheatsheet: OSCP &amp; CTF Commands',
    h1: 'Exploitation &amp; Payloads cheatsheet',
    desc: 'Exploitation &amp; Payloads cheatsheet: 14 tested commands for OSCP, CPTS and CTF labs, including SQLmap Automated Injection &amp; Database Dump.',
  },
  'active-directory': {
    title: 'Windows &amp; Active Directory Cheatsheet: OSCP &amp; CTF Commands',
    h1: 'Windows &amp; Active Directory cheatsheet',
    desc: 'Windows &amp; Active Directory cheatsheet: 17 tested commands for OSCP, CPTS and CTF labs, including SharpHound AD Collector Execution.',
  },
};

let dist: string;
const topics: Topic[] = getModel().topics;

const read = (urlPath: string) => fs.readFileSync(path.join(dist, urlPath.replace(/^\/|\/$/g, ''), 'index.html'), 'utf8');
const title = (html: string) => (/<title>([^<]*)<\/title>/.exec(html) || [])[1] || '';
const h1 = (html: string) => (/<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html) || [])[1] || '';
const desc = (html: string) => (/<meta name="description" content="([^"]*)"/.exec(html) || [])[1] || '';
const count = (html: string, needle: string) => html.split(needle).length - 1;

describe('SEO generator: cheatsheet topic pages', () => {
  beforeAll(() => {
    // Stand-in for what vite build + prerender leave in dist/ before the generator runs.
    dist = fs.mkdtempSync(path.join(os.tmpdir(), 'zerobox-gen-'));
    fs.writeFileSync(path.join(dist, 'index.html'), '<!doctype html><title>shell</title>');
    const routes: { path: string }[] = JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'seo', 'routeMeta.json'), 'utf8'));
    for (const r of routes) {
      const dir = path.join(dist, r.path.replace(/^\/|\/$/g, ''));
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'index.html'), '<!doctype html><title>route</title>');
    }
    const shots: { srcset?: { src: string }[] }[] = JSON.parse(
      fs.readFileSync(path.join(ROOT, 'scripts', 'templates', 'landing-shots.json'), 'utf8')
    );
    for (const s of shots) for (const v of s.srcset || []) {
      const f = path.join(dist, v.src.replace(/^\//, ''));
      fs.mkdirSync(path.dirname(f), { recursive: true });
      fs.writeFileSync(f, '');
    }

    execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'gen-content-pages.cjs')], {
      cwd: ROOT,
      env: { ...process.env, GEN_CONTENT_DIST: dist },
      stdio: 'pipe',
    });
  }, 120000);

  afterAll(() => {
    if (dist) fs.rmSync(dist, { recursive: true, force: true });
  });

  it('guides cover every item of every topic exactly once', () => {
    expect(topics.map((t) => t.slug).sort()).toEqual(Object.keys(SNAPSHOTS).sort());
    for (const t of topics) {
      const guide = CHEATSHEET_GUIDES[t.slug];
      expect(guide, t.slug).toBeTruthy();
      const listed = guide.groups.flatMap((g) => g.items);
      expect([...listed].sort(), t.slug).toEqual(t.items.map((i) => i.id).sort());
      expect(new Set(listed).size, t.slug).toBe(listed.length);
    }
  });

  for (const slug of Object.keys(SNAPSHOTS)) {
    describe(`/cheatsheets/${slug}/`, () => {
      it('has grouped h2 sections and each item exactly once as an h3', () => {
        const html = read(`/cheatsheets/${slug}/`);
        expect(count(html, '<h2 id="group-')).toBeGreaterThanOrEqual(2);
        const t = topics.find((x) => x.slug === slug)!;
        for (const i of t.items) expect(count(html, `<h3 id="${i.id}"`), i.id).toBe(1);
      });

      it('keeps title, h1 and meta description unchanged', () => {
        const html = read(`/cheatsheets/${slug}/`);
        expect(title(html)).toBe(SNAPSHOTS[slug].title);
        expect(h1(html)).toBe(SNAPSHOTS[slug].h1);
        expect(desc(html)).toBe(SNAPSHOTS[slug].desc);
      });
    });
  }
});

#!/usr/bin/env node
/**
 * Standalone verifier for the built static site in dist/ (Node + Playwright).
 *
 * Usage:
 *   npm run build && node scripts/verify-site.mjs [--shots <dir>] [--html-validate] [--dist <dir>] [--verbose]
 *
 * Serves dist/ with a tiny node:http static server (dir -> index.html, real MIME types,
 * no SPA fallback), then for each page x variant checks CSP violations, console errors,
 * horizontal overflow, <img> attrs, heading structure, inline style="" (non-landing pages),
 * axe-core, and (once per page) internal link resolution. Exit 1 on any failure.
 * The landing page "/" is exempt from the style="" rule.
 *
 * .htmlvalidate.json disabled rules (each is an intentional pattern):
 *  no-inline-style: landing page uses style="" deliberately (other pages are checked by this script)
 *  void-style / attribute-*-style / no-trailing-whitespace / long-title: stylistic output of generators
 *  prefer-native-element / no-redundant-role: explicit ARIA roles kept for older AT
 *  no-raw-characters: code samples contain literal & < > " in prose
 *  require-sri: only same-origin assets are loaded
 */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const flag = (n) => argv.includes(n);
const opt = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; };
const DIST = path.resolve(ROOT, opt('--dist') || 'dist');
const SHOTS = flag('--shots') ? path.resolve(opt('--shots') || 'reports/site-shots') : null;
const VERBOSE = flag('--verbose');
const HTML_VALIDATE_VERSION = '11.16.2';

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.avif': 'image/avif', '.gif': 'image/gif', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml', '.mp4': 'video/mp4', '.webm': 'video/webm', '.map': 'application/json',
};

function resolveFile(urlPath) {
  let p;
  try { p = decodeURIComponent(urlPath.split('#')[0].split('?')[0]); } catch { return null; }
  const abs = path.normalize(path.join(DIST, p));
  if (abs !== DIST && !abs.startsWith(DIST + path.sep)) return null;
  const cands = p.endsWith('/') ? [path.join(abs, 'index.html')]
    : [abs, abs + '.html', path.join(abs, 'index.html')];
  for (const c of cands) {
    try { if (fs.statSync(c).isFile()) return c; } catch { /* next */ }
  }
  return null;
}

function startServer() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const f = resolveFile(req.url || '/');
      if (!f) {
        const nf = path.join(DIST, '404.html');
        res.writeHead(404, { 'content-type': MIME['.html'] });
        return res.end(fs.existsSync(nf) ? fs.readFileSync(nf) : 'Not found');
      }
      res.writeHead(200, { 'content-type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream' });
      fs.createReadStream(f).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
}

// Not content pages: /machines/all/ and /machines/page/<n>/ are the machines list.
const LIST_DIRS = new Set(['all', 'page']);
function firstSub(dir) {
  const d = path.join(DIST, dir);
  if (!fs.existsSync(d)) return null;
  const sub = fs.readdirSync(d, { withFileTypes: true })
    .filter((e) => e.isDirectory() && !LIST_DIRS.has(e.name) && fs.existsSync(path.join(d, e.name, 'index.html')))
    .map((e) => e.name).sort()[0];
  return sub ? `/${dir}/${sub}/` : null;
}

function pageList() {
  const want = [
    ['home', '/'], ['machines', '/machines/'], ['machine', firstSub('machines')],
    ['revshells', '/revshells/'], ['cheatsheet', firstSub('cheatsheets')],
    ['methodology', '/methodology-guide/'], ['techniques', '/techniques/'],
  ];
  const pages = want.map(([name, url]) => ({ name, url, status: 200, missing: !url || !resolveFile(url) }));
  // The 404 page is served for any unknown path, with status 404 (as GitHub Pages does).
  pages.push({ name: 'not-found', url: '/this-page-does-not-exist/', status: 404, missing: !fs.existsSync(path.join(DIST, '404.html')) });
  return pages;
}

if (flag('--html-validate')) {
  const files = [];
  for (const p of pageList()) {
    if (p.missing) { console.log(`[html-validate] skipping missing ${p.name} ${p.url || ''}`); continue; }
    files.push(path.relative(DIST, resolveFile(p.url)).replace(/\\/g, '/'));
  }
  const args = ['--yes', `html-validate@${HTML_VALIDATE_VERSION}`, '-c', path.join(ROOT, '.htmlvalidate.json'),
    ...files.map((f) => path.join(DIST, f))];
  console.log(`[html-validate] ${files.join(', ')}`);
  const r = spawnSync('npx', args.map((a) => (a.includes(' ') ? `"${a}"` : a)), { stdio: 'inherit', shell: true, cwd: ROOT });
  console.log(`[html-validate] ${r.status === 0 ? 'PASS' : 'FAIL'}`);
  process.exit(r.status === 0 ? 0 : 1);
}

if (!fs.existsSync(path.join(DIST, 'index.html'))) {
  console.error(`dist/index.html not found at ${DIST}. Run: npm run build`);
  process.exit(2);
}

const { chromium } = await import('playwright');
let axeSrc = null;
try { axeSrc = fs.readFileSync(path.join(ROOT, 'node_modules/axe-core/axe.min.js'), 'utf8'); } catch { /* skipped */ }
if (!axeSrc) console.log('axe-core: SKIPPED (node_modules/axe-core/axe.min.js not found)');

// Runs inside the page: returns failure strings (axe / CSP / console handled outside).
function inPageChecks(isLanding) {
  const out = [];
  const de = document.documentElement;
  if (de.scrollWidth > window.innerWidth) out.push(`overflow: scrollWidth ${de.scrollWidth} > innerWidth ${window.innerWidth}`);
  document.querySelectorAll('img').forEach((img) => {
    const id = (img.getAttribute('src') || '?').slice(-50);
    if (!img.hasAttribute('width') || !img.hasAttribute('height')) out.push(`img missing width/height: ${id}`);
    const alt = img.getAttribute('alt');
    if (alt === null) out.push(`img missing alt: ${id}`);
    else if (alt.trim() === '' && !(img.getAttribute('role') === 'presentation' || img.getAttribute('aria-hidden') === 'true'))
      out.push(`img empty alt without role=presentation/aria-hidden: ${id}`);
  });
  const hs = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')];
  const h1s = hs.filter((h) => h.tagName === 'H1').length;
  if (h1s !== 1) out.push(`expected exactly 1 h1, found ${h1s}`);
  let prev = 0;
  for (const h of hs) {
    const l = Number(h.tagName[1]);
    if (prev && l > prev + 1) out.push(`heading skip h${prev} -> h${l}: "${h.textContent.trim().slice(0, 40)}"`);
    prev = l;
  }
  if (!isLanding) {
    const n = document.querySelectorAll('[style]').length;
    if (n) out.push(`${n} element(s) with style="" attribute (CSP)`);
  }
  return out;
}

const srv = await startServer();
const base = `http://127.0.0.1:${srv.address().port}`;
const browser = await chromium.launch();
const pages = pageList();
const variants = [];
for (const scheme of ['dark', 'light']) for (const w of [375, 768, 1440]) variants.push({ w, scheme, rm: false });
variants.push({ w: 1440, scheme: 'dark', rm: true });
const vkey = (v) => `${v.w}/${v.scheme}${v.rm ? '/reduced' : ''}`;

const results = [];
const resolveCache = new Map();
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

for (const v of variants) {
  const vname = vkey(v);
  const ctx = await browser.newContext({
    viewport: { width: v.w, height: 900 }, colorScheme: v.scheme,
    reducedMotion: v.rm ? 'reduce' : 'no-preference',
  });
  // Cloudflare's beacon script and RUM endpoint fail on offline/DNS-filtered localhost runs and strip
  // ephemeral localhost ports from Access-Control-Allow-Origin; mock both locally so CSP still validates
  // without polluting prod analytics or depending on third-party DNS.
  await ctx.route('https://static.cloudflareinsights.com/beacon.min.js*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/javascript; charset=utf-8',
      body: '/* mocked cloudflare beacon for local verify-site */',
    })
  );
  await ctx.route('https://cloudflareinsights.com/cdn-cgi/rum*', (route) =>
    route.fulfill({
      status: route.request().method() === 'OPTIONS' ? 200 : 204,
      headers: {
        'access-control-allow-origin': base,
        'access-control-allow-credentials': 'true',
        'access-control-allow-methods': 'POST, OPTIONS',
        'access-control-allow-headers': 'Content-Type',
      },
    })
  );
  if (v.scheme === 'light') await ctx.addInitScript(() => { try { localStorage.setItem('zb-site-theme', 'light'); } catch { /* theme not storable */ } });
  await ctx.addInitScript(() => {
    window.__csp = [];
    document.addEventListener('securitypolicyviolation', (e) =>
      window.__csp.push(`${e.violatedDirective} blocked ${String(e.blockedURI).slice(0, 60)}`));
  });
  for (const pg of pages) {
    const fails = [];
    if (pg.missing) { fails.push(`page not found in dist (${pg.url || 'no candidate'})`); results.push({ page: pg.name, vname, fails }); continue; }
    const page = await ctx.newPage();
    const consoleErrs = [];
    page.on('console', (m) => { if (m.type() === 'error') consoleErrs.push(m.text().slice(0, 140)); });
    page.on('pageerror', (e) => consoleErrs.push('pageerror: ' + String(e.message).slice(0, 140)));
    // Chrome logs the 404 document itself as a console error; judge the 404 page by its subresources instead.
    const badRes = [];
    page.on('response', (r) => { if (r.status() >= 400 && r.request().resourceType() !== 'document') badRes.push(`${r.status()} ${r.url().replace(base, '')}`); });
    try {
      const resp = await page.goto(base + pg.url, { waitUntil: 'load' });
      if (!resp || resp.status() !== pg.status) fails.push(`HTTP ${resp && resp.status()} (expected ${pg.status})`);
      await page.waitForTimeout(300);
      if (pg.name === 'not-found') {
        const shown = await page.evaluate(() => [...document.querySelectorAll('[data-nf-path]')].map((e) => e.textContent));
        if (!shown.length || shown.some((t) => t !== '/this-page-does-not-exist/')) fails.push(`404 page does not show the requested path: ${JSON.stringify(shown)}`);
      }
      fails.push(...await page.evaluate(inPageChecks, pg.name === 'home'));
      (await page.evaluate(() => window.__csp)).forEach((c) => fails.push('CSP violation: ' + c));
      consoleErrs.filter((c) => !(pg.status === 404 && c.startsWith('Failed to load resource'))).forEach((c) => fails.push('console error: ' + c));
      badRes.forEach((c) => fails.push('failed subresource: ' + c));
      if (axeSrc) {
        try {
          await page.evaluate(axeSrc); // evaluate bypasses page CSP
          const r = await page.evaluate(() => window.axe.run(document, { resultTypes: ['violations'] }));
          r.violations.forEach((a) => fails.push(`axe ${a.id} (${a.impact}) x${a.nodes.length}`));
        } catch (e) { fails.push('axe run error: ' + String(e.message).slice(0, 100)); }
      }
      if (v.w === 1440 && v.scheme === 'dark' && !v.rm) {
        const hrefs = await page.evaluate(() => [...document.querySelectorAll('a[href]')]
          .map((a) => a.getAttribute('href')).filter((h) => h && h.startsWith('/') && !h.startsWith('//')));
        const broken = [...new Set(hrefs)].filter((h) => {
          if (!resolveCache.has(h)) resolveCache.set(h, !!resolveFile(h));
          return !resolveCache.get(h);
        });
        if (broken.length) fails.push(`${broken.length} broken internal link(s): ${broken.slice(0, 5).join(', ')}${broken.length > 5 ? ', ...' : ''}`);
      }
      if (SHOTS && !v.rm) {
        const shot = path.join(SHOTS, `${pg.name}-${v.w}-${v.scheme}.png`);
        try { await page.screenshot({ path: shot, fullPage: true }); } catch {
          // very tall pages (e.g. revshells) exceed the GPU texture limit: cap at 12000px
          await page.screenshot({ path: shot, fullPage: true, clip: { x: 0, y: 0, width: v.w, height: 12000 } });
        }
      }
    } catch (e) {
      fails.push('navigation/check error: ' + String(e.message).slice(0, 120));
    }
    results.push({ page: pg.name, vname, fails });
    await page.close();
  }
  await ctx.close();
}
// Deep links GitHub Pages serves through 404.html: /404.js must boot the app shell and leave the URL alone.
const deepLinks = ['/target/abc-123', '/target/abc-123/focus', '/writeup/xyz', '/Target/abc-123'];
const deepResults = [];
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark' });
  await ctx.addInitScript(() => {
    window.__csp = [];
    document.addEventListener('securitypolicyviolation', (e) =>
      window.__csp.push(`${e.violatedDirective} blocked ${String(e.blockedURI).slice(0, 60)}`));
  });
  for (const url of deepLinks) {
    const fails = [];
    const page = await ctx.newPage();
    const errs = [];
    page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 140)); });
    page.on('pageerror', (e) => errs.push('pageerror: ' + String(e.message).slice(0, 140)));
    try {
      const resp = await page.goto(base + url, { waitUntil: 'load' });
      if (!resp || resp.status() !== 404) fails.push(`HTTP ${resp && resp.status()} (expected 404)`);
      try { await page.waitForFunction(() => { const r = document.getElementById('root'); return r && r.children.length > 0; }, null, { timeout: 8000 }); }
      catch { fails.push('React app did not mount (#root has no children)'); }
      await page.waitForTimeout(300);
      const st = await page.evaluate(() => ({
        path: location.pathname,
        nf: [...document.querySelectorAll('h1')].some((h) => /isn['’]t on the board/.test(h.textContent || '')),
        csp: window.__csp || [],
      }));
      if (st.path !== url) fails.push(`pathname changed to ${st.path}`);
      if (st.nf) fails.push('404 page h1 is showing');
      st.csp.forEach((c) => fails.push('CSP violation: ' + c));
      errs.filter((c) => !c.startsWith('Failed to load resource')).forEach((c) => fails.push('console error: ' + c));
    } catch (e) { fails.push('navigation/check error: ' + String(e.message).slice(0, 120)); }
    deepResults.push({ url, fails });
    await page.close();
  }
  await ctx.close();
}

await browser.close();
srv.close();

// Static checks on the built HTML (no browser): content rules the page-level checks above cannot see.
const decodeText = (s) => s.replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const staticFails = [];
const staticNotes = [];
{
  // /revshells/: every entry has a real code block (non-empty, not just its own heading) or the "Unavailable" note, and the visible counts add up.
  const f = resolveFile('/revshells/');
  if (!f) staticFails.push('revshells: /revshells/ not found in dist');
  else {
    const html = fs.readFileSync(f, 'utf8');
    const start = html.indexOf('<!--email_off-->');
    const end = html.indexOf('<!--/email_off-->');
    const region = start >= 0 ? html.slice(start, end > start ? end : undefined) : html;
    const entries = region.split(/(?=<h3>)/).filter((c) => c.startsWith('<h3>'));
    let withCode = 0;
    let unavailable = 0;
    for (const e of entries) {
      const name = decodeText(e.match(/^<h3>([\s\S]*?)<\/h3>/)[1]);
      const body = e.replace(/^<h3>[\s\S]*?<\/h3>/, '').split(/<h2[ >]/)[0];
      const pres = [...body.matchAll(/<pre[^>]*>([\s\S]*?)<\/pre>/g)].map((m) => decodeText(m[1]));
      const note = /class="[^"]*\bshell-unavailable\b[^"]*"/.test(body);
      if (note) {
        unavailable++;
        if (pres.length) staticFails.push(`revshells: "${name}" is marked Unavailable but has a code block`);
        continue;
      }
      if (!pres.length) staticFails.push(`revshells: "${name}" has no code block and no Unavailable note`);
      else if (pres.some((p) => !p)) staticFails.push(`revshells: "${name}" has an empty code block`);
      else if (pres[0] === name) staticFails.push(`revshells: "${name}" code block is just its heading`);
      else withCode++;
    }
    if (!entries.length) staticFails.push('revshells: no entries found');
    const lead = Number((html.match(/<p class="lead">(\d+) reverse shell/) || [])[1]);
    if (lead !== withCode) staticFails.push(`revshells: lead says ${lead} one-liners, ${withCode} entries have code`);
    staticNotes.push(`revshells: ${entries.length} entries, ${withCode} with code, ${unavailable} unavailable`);
  }

  // Machine pages: the technique hubs named in the intro (lead and Overview) are exactly those under "Techniques explained".
  const hubs = (s) => [...s.matchAll(/href="\/techniques\/([^/"]+)\/"/g)].map((m) => m[1]);
  const machinesDir = path.join(DIST, 'machines');
  let checked = 0;
  for (const e of fs.existsSync(machinesDir) ? fs.readdirSync(machinesDir, { withFileTypes: true }) : []) {
    const file = path.join(machinesDir, e.name, 'index.html');
    if (!e.isDirectory() || LIST_DIRS.has(e.name) || !fs.existsSync(file)) continue;
    const html = fs.readFileSync(file, 'utf8');
    // The lead plus the plain paragraph right after it (a long lead keeps its first sentence and the rest follows as a paragraph).
    const lead = (html.match(/<p class="lead">([\s\S]*?)<\/p>(?:\s*<p>([\s\S]*?)<\/p>)?/) || []).slice(1).join(' ') || undefined;
    if (lead === undefined) continue;
    const overview = (html.match(/<h2>Overview<\/h2>([\s\S]*?)(?=<h2|<table)/) || [])[1] || '';
    const explained = (html.match(/<h2>Techniques explained<\/h2>([\s\S]*?)(?=<h2|$)/) || [])[1] || '';
    const intro = new Set([...hubs(lead), ...hubs(overview)]);
    const section = new Set(hubs(explained));
    const onlyIntro = [...intro].filter((h) => !section.has(h));
    const onlySection = [...section].filter((h) => !intro.has(h));
    if (onlyIntro.length || onlySection.length)
      staticFails.push(`machines/${e.name}: intro vs Techniques explained differ (only in intro: ${onlyIntro.join(', ') || '-'}; only in section: ${onlySection.join(', ') || '-'})`);
    checked++;
  }
  if (!checked) staticFails.push('machine pages: none found to check intro vs Techniques explained');

  // Every page's lead paragraph and every list must have balanced tags (a lead shortened mid-element would break the markup).
  const VOID = /^(?:br|img|hr|wbr|input|meta|link)$/i;
  const balanced = (frag) => {
    const stack = [];
    for (const m of frag.matchAll(/<(\/?)([a-z0-9]+)[^>]*?(\/?)>/gi)) {
      if (m[3] || VOID.test(m[2])) continue;
      if (!m[1]) stack.push(m[2].toLowerCase());
      else if (stack.pop() !== m[2].toLowerCase()) return false;
    }
    return stack.length === 0;
  };
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : e.name === 'index.html' ? [path.join(d, e.name)] : []));
  let balancedChecked = 0;
  for (const file of fs.existsSync(DIST) ? walk(DIST) : []) {
    const html = fs.readFileSync(file, 'utf8');
    if (!html.includes('class="lead"')) continue;
    const frags = [...html.matchAll(/<p class="lead">[\s\S]*?<\/p>/g), ...html.matchAll(/<(ul|ol)\b[^>]*>[\s\S]*?<\/\1>/g)].map((m) => m[0]);
    balancedChecked++;
    for (const f of frags) {
      if (!balanced(f)) { staticFails.push(`${path.relative(DIST, file)}: unbalanced tags in a lead or list: ${f.slice(0, 90)}`); break; }
    }
  }
  staticNotes.push(`lead/list tag balance: ${balancedChecked} pages checked`);
  staticNotes.push(`machine pages: ${checked} checked, intro hubs = Techniques explained hubs`);
}

{
  // Tag links (technique hub or /machines/all/?tag=): one displayed label always goes to one destination, across every page,
  // and only the filtered-list links carry rel="nofollow".
  const dests = new Map();
  let links = 0;
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.html')) {
        const html = fs.readFileSync(p, 'utf8');
        for (const m of html.matchAll(/<a (?:class="tag" )?href="(\/techniques\/[^"?]+\/|\/machines\/all\/\?tag=[^"]+)"( rel="nofollow")?>([^<]+)<\/a>/g)) {
          links++;
          const isList = m[1].startsWith('/machines/all/?tag=');
          if (isList && !m[2]) staticFails.push(`tag links: ${m[1]} on ${path.relative(DIST, p)} has no rel="nofollow"`);
          if (!isList && m[2]) staticFails.push(`tag links: hub link ${m[1]} on ${path.relative(DIST, p)} has rel="nofollow"`);
          const label = decodeText(m[3]);
          if (!dests.has(label)) dests.set(label, new Set());
          dests.get(label).add(m[1]);
        }
      }
    }
  };
  walk(DIST);
  const split = [...dests].filter(([, s]) => s.size > 1);
  for (const [label, s] of split) staticFails.push(`tag links: "${label}" goes to ${s.size} destinations (${[...s].join(', ')})`);
  staticNotes.push(`tag links: ${links} links, ${dests.size} labels, ${split.length} with two destinations`);
}

const pad = (s, n) => String(s).padEnd(n);
console.log(`\nverify-site: ${DIST}`);
console.log(pad('page', 12) + variants.map((v) => pad(`${v.w}${v.scheme[0]}${v.rm ? 'R' : ''}`, 7)).join('') + 'fails');
let total = 0;
for (const pg of pages) {
  const rs = results.filter((r) => r.page === pg.name);
  const cells = variants.map((v) => {
    const r = rs.find((x) => x.vname === vkey(v));
    return pad(r && r.fails.length ? `F${r.fails.length}` : 'ok', 7);
  });
  const n = rs.reduce((a, r) => a + r.fails.length, 0);
  total += n;
  console.log(pad(pg.name, 12) + cells.join('') + n);
}
console.log('\nFailure details (unique per page; variants where seen):');
for (const pg of pages) {
  const m = new Map();
  for (const r of results.filter((x) => x.page === pg.name))
    for (const f of r.fails) { if (!m.has(f)) m.set(f, []); m.get(f).push(r.vname); }
  if (!m.size) continue;
  console.log(`- ${pg.name} ${pg.url || ''}`);
  let i = 0;
  for (const [f, vs] of m) {
    if (!VERBOSE && ++i > 12) { console.log(`    ... ${m.size - 12} more (use --verbose)`); break; }
    console.log(`    ${f}  [${vs.length === variants.length ? 'all' : vs.join(' ')}]`);
  }
}
for (const d of deepResults) { total += d.fails.length; console.log(`deep-link ${d.url}: ${d.fails.length ? d.fails.join("; ") : "ok"}`); }
staticNotes.forEach((n) => console.log(`static ${n}`));
staticFails.slice(0, 20).forEach((f) => console.log(`static FAIL: ${f}`));
if (staticFails.length > 20) console.log(`static FAIL: ... ${staticFails.length - 20} more`);
total += staticFails.length;
console.log(`\n${total ? 'FAIL' : 'PASS'}: ${total} failure(s) across ${results.length} page/variant runs + ${deepResults.length} deep-link boots + ${staticNotes.length} static check groups${axeSrc ? '' : ' (axe SKIPPED)'}`);
process.exit(total ? 1 : 0);

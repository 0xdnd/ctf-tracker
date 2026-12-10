// Post-build static content pages for the WEB build only (runs after prerender).
// Generates indexable HTML from the app's own data: machines, cheatsheets, methodology,
// reverse shells, pentest methodology notes, plus dist/static.css and dist/sitemap.xml.
// Old URLs that moved get small noindex redirect stubs (meta refresh + canonical); they stay out of the sitemap.
const fs = require('fs');
const path = require('path');
const { TRACK_TO_CERT, getModel, getGuides, getWriteups, isNoindexMachine, hasOwnerWriteup, slugify, isRealSummary, isStartingPointHub } = require('./lib/content-model.cjs');
const TECH = require('./lib/techniques.cjs');
const { CHEATSHEET_GUIDES } = require('./lib/cheatsheet-guides.cjs');
const { normTag, tagKey, HEAD_GENERIC_TAGS, createTagCleaner } = require('./lib/tags.cjs');
const { injectBeacon } = require('./lib/site.cjs');
const { ORIGIN, esc, renderPage, render404Page, STATIC_CSS, ICON, ctaBox, ctaStrip, statRow, coffeeNote, fitTitle, truncate, techArticleLd, stampArticle } = require('./lib/layout.cjs');
const { SITEMAP_EXCLUDE, NOINDEX_HUBS, KEEP_INDEXED_NOTES } = require('./lib/sitemap-policy.cjs');
const {
  CHEATSHEET_REFS,
  PHASE_REFS,
  NOTE_REFS,
  TECH_REFS,
  CERT_REFS,
  REVSHELLS_REFS,
  renderTrackChips,
  renderRefList,
} = require('./lib/topic-refs.cjs');
const TOPIC_REFS_FILE = 'scripts/lib/topic-refs.cjs';

const rootDir = path.resolve(__dirname, '..');
// GEN_CONTENT_DIST points the generator at another output dir (used by tests); then public/sitemap.xml is left alone.
const distOverride = process.env.GEN_CONTENT_DIST ? path.resolve(process.env.GEN_CONTENT_DIST) : null;
const distDir = distOverride || path.join(rootDir, 'dist');
if (!fs.existsSync(path.join(distDir, 'index.html'))) {
  console.error('gen-content-pages: dist/index.html missing; run vite build + prerender first.');
  process.exit(1);
}

fs.rmSync(path.join(distDir, 'machines'), { recursive: true, force: true });
const model = getModel();
getWriteups(); // marks machines with an on-site writeup (hasSiteWriteup); throws on an invalid writeup file
const routes = require(path.join(rootDir, 'src', 'seo', 'routeMeta.json'));
const { execFileSync } = require('child_process');
const lmCache = new Map();
// Last resort when not even the generator has a git date (no git at all): a fixed epoch-style date, not the build day.
const FALLBACK_DATE = '2026-01-01';
const git = (args) => execFileSync('git', args, { cwd: rootDir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
// Date a source file last changed: its last git commit date (cached, one git call per distinct path). Never the build date:
// when git or history is unavailable (or the file is untracked) it falls back to the generator's own last commit date.
const GEN_FILE = 'scripts/gen-content-pages.cjs';
function gitDate(rel) {
  if (!lmCache.has(rel)) {
    let v = '';
    try {
      v = git(['log', '-1', '--format=%cs', '--', rel]);
    } catch {
      v = '';
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) v = rel === GEN_FILE ? FALLBACK_DATE : gitDate(GEN_FILE);
    lmCache.set(rel, v);
  }
  return lmCache.get(rel);
}
// Date a source file was first committed (its earliest git commit); '' when git or history is unavailable.
const firstCache = new Map();
function firstGitDate(rel) {
  if (!firstCache.has(rel)) {
    let v = '';
    try {
      v = git(['log', '--reverse', '--format=%cs', '--', rel]).split(/\r?\n/)[0] || '';
    } catch {
      v = '';
    }
    firstCache.set(rel, /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '');
  }
  return firstCache.get(rel);
}
const minFirstDate = (...rels) => rels.map(firstGitDate).filter(Boolean).sort()[0] || '';
const maxDate = (...ds) => ds.filter(Boolean).sort().pop();
const SRC = {
  machines: 'src/data/machinesCatalog.ts',
  cheatsheet: 'src/data/cheatsheetsData.ts',
  methodology: 'src/data/methodologyFramework.ts',
  revshells: 'src/data/revshellsData.ts',
  notes: 'scripts/content/methodology-notes.json',
};
const TYPE_SRC = {
  'machine-detail': 'machines', 'machines-hub': 'machines', cheatsheet: 'cheatsheet', 'cheatsheet-hub': 'cheatsheet',
  'methodology-phase': 'methodology', 'methodology-hub': 'methodology', revshells: 'revshells', 'pentest-note': 'notes', 'pentest-hub': 'notes',
};
const maxDateOf = (...rels) => maxDate(...rels.map(gitDate));
const MACHINE_SRC = [SRC.machines, 'src/data/retiredHtb.json', 'scripts/data/machine-notes.json', 'scripts/lib/techniques.cjs'];
const pages = []; // { loc, type, lastmod }
const counts = {};
const seenMeta = { title: new Map(), description: new Map() };

// priority stays in the signature for the callers but is no longer written anywhere (Google ignores it).
// srcs: the page's source files, for datePublished (defaults to the type's source). lastmod is the page's dateModified and sitemap lastmod.
function emit(type, urlPath, html, priority, lastmodOverride, srcs) {
  const lastmod = lastmodOverride !== undefined ? lastmodOverride : gitDate(SRC[TYPE_SRC[type]]);
  html = stampArticle(html, { byline: type === 'guide' || type === 'machine-detail', modified: lastmod, published: minFirstDate(...(srcs || [SRC[TYPE_SRC[type]]]).filter(Boolean)) });
  const dir = path.join(distDir, urlPath.replace(/^\/|\/$/g, ''));
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), injectBeacon(html), 'utf8');
  for (const [k, re] of [['title', /<title>([^<]*)<\/title>/], ['description', /<meta name="description" content="([^"]*)"/]]) {
    const v = (re.exec(html) || [])[1];
    if (v && seenMeta[k].has(v)) console.warn(`DUPLICATE ${k}: ${urlPath} and ${seenMeta[k].get(v)}`);
    else if (v) seenMeta[k].set(v, urlPath);
  }
  pages.push({ loc: urlPath, type, priority, lastmod });
  counts[type] = (counts[type] || 0) + 1;
}

// Moved page: a tiny noindex stub with a canonical to the new URL and a meta refresh (no inline script, so the
// CSP step has nothing to hash). Never added to `pages`, so it stays out of the sitemap.
const redirects = [];
function writeRedirectStub(fromPath, toPath) {
  const target = ORIGIN + toPath;
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self'; img-src 'self' data:;" />
  <title>Page moved | ZeroBox</title>
  <meta name="robots" content="noindex" />
  <link rel="canonical" href="${esc(target)}" />
  <meta http-equiv="refresh" content="0; url=${esc(toPath)}" />
</head>
<body>
  <main>
    <h1>This page has moved</h1>
    <p>It now lives at <a href="${esc(toPath)}">${esc(target)}</a>.</p>
  </main>
</body>
</html>
`;
  const dir = path.join(distDir, fromPath.replace(/^\/|\/$/g, ''));
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), html, 'utf8');
  redirects.push([fromPath, toPath]);
}

// Prefix plus as many items as fit in a 155-char description, ending in a period.
function listFit(prefix, items, max = 155) {
  let out = prefix.replace(/\s+$/, ' ');
  const used = [];
  for (const it of items) {
    const next = out + (used.length ? ', ' : '') + it;
    if (next.length + 1 > max) continue;
    out = next;
    used.push(it);
  }
  return used.length ? out + '.' : prefix.replace(/[\s,]*including\s*$/, '.');
}

const card = (href, title, desc) =>
  `<a class="card" href="${href}"><h2>${esc(title)}</h2><p>${esc(desc)}</p></a>`;

// Hub cards (cheatsheet and methodology hubs): the whole card is one link; item titles are muted one-line text, never code.
const hubItems = (titles) => (titles.length ? `<span class="hc-items">${titles.slice(0, 3).map((t) => `<span class="hc-item">${esc(t)}</span>`).join('')}</span>` : '');
const hubArrow = `<span class="hc-arrow" aria-hidden="true">${ICON.arrow}</span>`;
const countLabel = (n, one, many) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
const topicSvg = (paths) =>
  `<span class="hc-ico" aria-hidden="true"><svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" focusable="false">${paths}</svg></span>`;
const TOPIC_ICONS = {
  network: '<path d="M21 12h-8a1 1 0 1 0 -1 1v8a9 9 0 0 0 9 -9"/><path d="M16 9a5 5 0 1 0 -7 7"/><path d="M20.486 9a9 9 0 1 0 -11.482 11.495"/>',
  web: '<path d="M3 12a9 9 0 1 0 18 0a9 9 0 0 0 -18 0"/><path d="M3.6 9h16.8"/><path d="M3.6 15h16.8"/><path d="M11.5 3a17 17 0 0 0 0 18"/><path d="M12.5 3a17 17 0 0 1 0 18"/>',
  exploitation: '<path d="M13 3l0 7l6 0l-8 11l0 -7l-6 0l8 -11"/>',
  'linux-privesc': '<path d="M5 7l5 5l-5 5"/><path d="M12 19l7 0"/>',
  'active-directory': '<path d="M3 5a1 1 0 0 1 1 -1h16a1 1 0 0 1 1 1v4a1 1 0 0 1 -1 1h-16a1 1 0 0 1 -1 -1z"/><path d="M3 15a1 1 0 0 1 1 -1h16a1 1 0 0 1 1 1v4a1 1 0 0 1 -1 1h-16a1 1 0 0 1 -1 -1z"/><path d="M7 7v.01"/><path d="M7 17v.01"/>',
  pivoting: '<path d="M6 12m-3 0a3 3 0 1 0 6 0a3 3 0 1 0 -6 0"/><path d="M18 6m-3 0a3 3 0 1 0 6 0a3 3 0 1 0 -6 0"/><path d="M18 18m-3 0a3 3 0 1 0 6 0a3 3 0 1 0 -6 0"/><path d="M8.7 10.7l6.6 -3.4"/><path d="M8.7 13.3l6.6 3.4"/>',
  'file-transfer': '<path d="M7 10h14l-4 -4"/><path d="M17 14h-14l4 4"/>',
  revshells: '<path d="M8 9l3 3l-3 3"/><path d="M13 15l3 0"/><path d="M3 4m0 2a2 2 0 0 1 2 -2h14a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2z"/>',
};
const topicIcon = (slug) => topicSvg(TOPIC_ICONS[slug] || TOPIC_ICONS['linux-privesc']);
const topicCard = (href, title, count, names, iconSlug = '') =>
  `<a class="hubcard hubcard-topic" href="${href}" data-q="${esc(names.join(' '))}"><div class="hc-top">${topicIcon(iconSlug)}${hubArrow}</div><div class="hc-main"><h2 class="hc-title">${esc(title)}</h2><span class="hc-count">${esc(count)}</span>${hubItems(names)}</div></a>`;
const phaseCard = (href, num, title, subtitle, count, names) =>
  `<li><a class="hubcard hubcard-phase" href="${href}"><span class="hc-num" aria-hidden="true">${String(num).padStart(2, '0')}</span><div class="hc-main"><h2 class="hc-title">${esc(title)}</h2><span class="hc-sub">${esc(subtitle)}</span><span class="hc-count">${esc(count)}</span>${hubItems(names)}</div>${hubArrow}</a></li>`;

const code = (s) => `<pre><code>${esc(s)}</code></pre>`;

// Technique intro: the first two sentences stay as the lead, the rest become a short bullet list (one sentence each).
const techIntro = (text) => {
  const s = String(text).split(/(?<=[.!?])\s+(?=[A-Z0-9$"'])/);
  if (s.length <= 1 || (s.length <= 3 && String(text).length <= 240)) return `<p class="lead">${esc(text)}</p>`;
  // Keep two sentences in the lead only while they stay short; otherwise the first sentence leads and the rest become bullets.
  const n = s.slice(0, 2).join(' ').length > 240 ? 1 : 2;
  const rest = s.slice(n);
  if (!rest.length) return `<p class="lead">${esc(text)}</p>`;
  return `<p class="lead">${esc(s.slice(0, n).join(' '))}</p>\n${rest.length === 1 ? `<p>${esc(rest[0])}</p>` : `<ul>${rest.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`}`;
};

function inline(s) {
  return esc(s)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
}

// ===================== Machines =====================
const withPage = model.machines.filter((m) => m.hasPage);
// Pages whose catalog hint is a clean but generic sentence and whose writeup lives off-site (no on-site writeup or owner notes in the repo):
// the summary stays pending until the owner supplies text (Recruit, per the content brief). Head output still uses the raw hint.
const PENDING_SUMMARY = new Set(['thm-recruit']);
// Displayed tags: junk and generic words dropped, spelling variants merged (see lib/tags.cjs). Rendering only; hub membership uses the raw tags.
// Track names (exam tracks and the certification ids the catalog files machines under) are tracks, not topics: a certification id that
// is also a technique hub (Active-Directory) stays a topic.
const TRACK_KEYS = new Set(
  [...model.examTracks, ...model.machines.flatMap((m) => m.certifications || [])]
    .filter((c) => !TECH.GROUPS.some((g) => TECH.matchesTag(g, c)))
    .map(tagKey)
);
const tagCleaner = createTagCleaner(model.machines.map((m) => m.tags), { isTrack: (t) => TRACK_KEYS.has(tagKey(t)) });
const shownTags = (m) => tagCleaner.clean(m.tags);
const tagIndex = new Map();
for (const m of withPage) {
  for (const { label } of shownTags(m)) {
    const k = tagKey(label);
    if (!tagIndex.has(k)) tagIndex.set(k, []);
    tagIndex.get(k).push(m);
  }
}

// Tags cell for the list tables: first `max` cleaned tags as links (hub tables put the matching tags first); a row with no tag renders an empty cell.
// data-* on a list row for public/table-filter.js (search, filter, sort): name, OS, difficulty, platform and the cleaned tags joined by "|".
// lean: the OS and Difficulty columns are in the row anyway, so the script reads them from the cells (public/table-filter.js) and the page ships them once (/machines/all/, the largest list).
const rowData = (m, lean = false) => ` data-name="${esc(m.name)}"${lean ? '' : ` data-os="${esc(m.os)}" data-difficulty="${esc(m.difficulty)}"`} data-platform="${esc(m.platform)}" data-tags="${esc(shownTags(m).map((e) => e.label).join('|'))}"`;
// An empty cell reads as "No tags" to screen readers (the dash itself is hidden from them).
const NO_TAGS = '<span aria-hidden="true">—</span><span class="sr-only">No tags</span>';
const tagsCell = (entries, max = 4) => (entries.length ? entries.slice(0, max).map(tagLink).join(', ') : NO_TAGS);
// Narrow screens hide the Tags column; these chips (plain text, hidden from 640px up) show the same tags under the machine name. Nothing for a row without tags.
const tagChipsSm = (entries, max = 4) => (entries.length ? `<span class="tags-sm">${entries.slice(0, max).map((e) => `<span class="tag">${esc(e.label)}</span>`).join('')}</span>` : '');

function related(m) {
  const indexableOnly = !isNoindexMachine(m);
  const allowed = (o) => o !== m && (!indexableOnly || !isNoindexMachine(o));
  const pool = indexableOnly ? withPage.filter((o) => !isNoindexMachine(o)) : withPage;
  const score = new Map();
  for (const { label } of shownTags(m)) {
    const list = tagIndex.get(tagKey(label));
    if (!list) continue;
    for (const o of list) if (allowed(o)) score.set(o, (score.get(o) || 0) + 1 + (o.platform === m.platform ? 0.1 : 0) + (o.os === m.os ? 0.1 : 0));
  }
  const picked = [...score.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].name.localeCompare(b[0].name))
    .slice(0, 6)
    .map((e) => e[0]);
  // Few tag matches: top up to RELATED_MIN with other eligible solved machines on the same practice list or technique hub (catalog facts only).
  if (picked.length < RELATED_MIN) {
    const myHubs = new Set(machineTech(m).map((e) => e.g.slug));
    const fill = new Map();
    for (const o of pool) {
      if (o === m || picked.includes(o)) continue;
      const lists = (o.certifications || []).filter((c) => (m.certifications || []).includes(c)).length;
      const hubs = machineTech(o).filter((e) => myHubs.has(e.g.slug)).length;
      if (!lists && !hubs) continue;
      fill.set(o, lists * 2 + hubs + (o.platform === m.platform ? 0.3 : 0) + (o.os === m.os ? 0.2 : 0) + (o.difficulty === m.difficulty ? 0.2 : 0));
    }
    picked.push(...[...fill.entries()].sort((a, b) => b[1] - a[1] || (fillUsed.get(a[0]) || 0) - (fillUsed.get(b[0]) || 0) || spread(m, a[0]) - spread(m, b[0]) || a[0].name.localeCompare(b[0].name)).slice(0, RELATED_MIN - picked.length).map((e) => e[0]));
    for (const o of picked) fillUsed.set(o, (fillUsed.get(o) || 0) + 1);
  }
  // Indexable writeups cross-link other indexable writeups even if tags/tracks differ, never noindex stubs.
  if (indexableOnly && picked.length < RELATED_MIN) {
    for (const o of pool) {
      if (o !== m && !picked.includes(o) && picked.length < RELATED_MIN) picked.push(o);
    }
  }
  return picked;
}
const RELATED_MIN = 4;
const fillUsed = new Map(); // how often a machine was chosen as a fallback so far, to spread links evenly
// Stable pseudo-random tie-break so equally good fallback machines are spread across pages instead of the same few collecting every link.
const spread = (m, o) => { let x = 7; for (const c of m.slug + ":" + o.slug) x = (x * 31 + c.charCodeAt(0)) >>> 0; return x; };
// Why a fallback machine is listed when it shares no displayed tag: a practice list or a technique hub both machines have.
function relatedWhy(m, r) {
  const list = (r.certifications || []).find((c) => (m.certifications || []).includes(c));
  if (list) return `both are on the ${CERT_NAME[list] || list} list`;
  const myHubs = new Set(machineTech(m).map((e) => e.g.slug));
  const hub = machineTech(r).find((e) => myHubs.has(e.g.slug));
  if (hub) return `both map to ${hub.g.name}`;
  return !isNoindexMachine(r) ? 'another full writeup on this site' : '';
}

const wordCounts = [];
// ---- Hub data (certification + technique groups), computed early so machine pages and the machines hub can link to them ----
const CERT_MIN = 10;
const TECH_MIN = 5;
const certCountsAll = {};
for (const m of model.machines) for (const c of m.certifications || []) certCountsAll[c] = (certCountsAll[c] || 0) + 1;
const CERT_NAME = {
  'HTB-Starting-Point': 'HTB Starting Point',
  'IppSec-CPTS': 'Unofficial IppSec CPTS',
  'Active-Directory': 'HTB Active Directory',
};
const CERT_SLUG = {
  'HTB-Starting-Point': 'htb-starting-point-machines',
  'IppSec-CPTS': 'ippsec-cpts-machines',
  'Active-Directory': 'active-directory-machines',
};
const certHubs = Object.entries(certCountsAll)
  .filter(([, n]) => n >= CERT_MIN)
  .sort((a, b) => b[1] - a[1])
  .map(([cert]) => ({
    cert,
    name: CERT_NAME[cert] || cert,
    slug: CERT_SLUG[cert] || (slugify(cert) + '-like-machines'),
    machines: model.machines.filter((m) => (m.certifications || []).includes(cert)),
  }));
// Low-traffic lists stay live (HTTP 200) but are noindex,follow, out of the sitemap, llms files and every link list.
for (const h of certHubs) h.noindex = NOINDEX_HUBS.includes(`/${h.slug}/`);
const linkHubs = certHubs.filter((h) => !h.noindex);
const techGroups = TECH.GROUPS.map((g) => ({ ...g, machines: model.machines.filter((m) => TECH.matchesMachine(g, m)) })).filter((g) => g.machines.length >= TECH_MIN);
const PLATFORM_NAME = { HTB: 'Hack The Box', THM: 'TryHackMe', PG: 'Proving Grounds', VulnHub: 'VulnHub' };
// Platform cell: full name on wide screens; under 480px the short form (HTB, THM, ...) keeps the row to one line and the full name stays in the DOM for screen readers (30-content.css .pl-f / .pl-s).
const platCell = (p) => { const full = PLATFORM_NAME[p] || p; return `<span class="plat-cell" data-plat="${esc(String(p || '').toLowerCase())}"><span class="pl-f">${esc(full)}</span><span class="pl-s" aria-hidden="true" title="${esc(full)}">${esc(p)}</span></span>`; };
const DIFF_ORDER = ['Very Easy', 'Easy', 'Medium', 'Hard', 'Insane'];
const DIFF_CLASS = { 'Very Easy': 'veasy', Easy: 'easy', Medium: 'med', Hard: 'hard', Insane: 'ins' };
// Difficulty cell: semantic color token badge matching the app's DifficultyBadge while keeping exact textContent for table-filter.js.
const diffCell = (d) => `<span class="diff diff-${DIFF_CLASS[d] || 'easy'}">${esc(d)}</span>`;
const diffDot = (d) => `<span class="diff-dot diff-dot-${DIFF_CLASS[d] || 'easy'}" aria-hidden="true"></span>`;
const mUrl = (m) => `/machines/${m.slug}/`;
const SAFE_ROOM = /^https:\/\/(www\.)?(app\.hackthebox\.com|tryhackme\.com)\//;

// Guide pages (scripts/lib/guides.cjs); empty when the file is absent. Chips only render for guides that exist.
const guides = getGuides();
const guideByPath = new Map(guides.map((g) => [g.path, g]));
const GUIDE_LABEL = {
  '/oscp-exam-scoring-and-time-budget/': 'OSCP exam scoring and time budget',
  '/tj-null-list/': 'TJ Null OSCP list',
  '/oscp-report-template/': 'OSCP report template',
  '/htb-progress-tracker/': 'HTB progress tracker',
  '/cpts-exam-guide/': 'HTB CPTS exam guide',
  '/htb-vs-tryhackme/': 'HTB vs TryHackMe',
  '/htb-pro-labs-guide/': 'HTB Pro Labs guide',
  '/oscp-vs-cpts/': 'OSCP vs CPTS',
};
const guideChips = (paths) => paths.filter((p) => guideByPath.has(p)).map((p) => `<a href="${p}">${esc(GUIDE_LABEL[p] || guideByPath.get(p).title)}</a>`).join('');
// Guides that belong on a certification hub.
const CERT_GUIDES = {
  OSCP: ['/tj-null-list/', '/oscp-exam-scoring-and-time-budget/', '/oscp-vs-cpts/', '/oscp-report-template/', '/htb-vs-tryhackme/', '/htb-pro-labs-guide/'],
  CPTS: ['/cpts-exam-guide/', '/oscp-vs-cpts/', '/htb-pro-labs-guide/', '/htb-vs-tryhackme/'],
  'IppSec-CPTS': ['/cpts-exam-guide/', '/oscp-vs-cpts/', '/htb-pro-labs-guide/'],
  CRTO: ['/htb-pro-labs-guide/'],
  'Active-Directory': ['/htb-pro-labs-guide/', '/cpts-exam-guide/'],
  OSEP: ['/htb-pro-labs-guide/'],
};

// Guide links for a page: the guides of its certifications (in the order given), then the general platform guides, deduped and capped.
const DEFAULT_GUIDES = ['/htb-vs-tryhackme/', '/htb-progress-tracker/'];
const guideLinks = (certs, max = 5) =>
  [...new Set([...certs.flatMap((c) => CERT_GUIDES[c] || []), ...DEFAULT_GUIDES])]
    .filter((p) => guideByPath.has(p))
    .slice(0, max)
    .map((p) => `<a href="${p}">${esc(GUIDE_LABEL[p] || guideByPath.get(p).title)}</a>`);

// Where a displayed tag links, the same rule everywhere (machine pages and list tables): the technique hub if any source spelling of
// that label, across every machine that shows it, matches one (the first matching hub in techGroups order), else the machine list
// filtered by the tag (public/table-filter.js reads ?tag= on load; the canonical stays /machines/). One label, one destination.
let hubByLabel;
function tagHub(label) {
  if (!hubByLabel) {
    const raws = new Map(); // tagKey(label) -> every raw spelling behind it, on any machine
    for (const m of [...model.machines, ...model.extraMachines]) {
      for (const e of shownTags(m)) {
        const k = tagKey(e.label);
        if (!raws.has(k)) raws.set(k, new Set());
        for (const r of e.raws) raws.get(k).add(r);
      }
    }
    hubByLabel = new Map();
    for (const [k, set] of raws) {
      const tech = techGroups.find((g) => [...set].some((r) => TECH.matchesTag(g, r)));
      if (tech) hubByLabel.set(k, tech);
    }
  }
  return hubByLabel.get(tagKey(label));
}
function tagHref({ label }) {
  const tech = tagHub(label);
  return tech ? `/techniques/${tech.slug}/` : `/machines/all/?tag=${encodeURIComponent(label)}`;
}
// The filtered-list links are internal search states of /machines/, not pages of their own: they carry rel="nofollow" (hub links do not).
const tagRel = (e) => (tagHref(e).startsWith('/machines/all/?tag=') ? ' rel="nofollow"' : '');
const tagLink = (e) => `<a href="${esc(tagHref(e))}"${tagRel(e)}>${esc(e.label)}</a>`;
const tagChip = (e) => `<a class="tag" href="${esc(tagHref(e))}"${tagRel(e)}>${esc(e.label)}</a>`;
const ROOM_REL = 'nofollow noopener';
// The room URL of Starting Point rows is the generic hub page, not a page of that machine, so the link says so.
const STARTING_POINT_HUB_LABEL = 'Open the Hack The Box Starting Point hub (general page)';
// In lists the link text stays the machine name; its title says where a hub row really goes.
const hubTitle = (m) => (isStartingPointHub(m.roomUrl) ? ` title="${esc(STARTING_POINT_HUB_LABEL)}"` : '');
// "a" or "an" by the first letter of the word that follows (an easy, an insane, a medium).
const article = (word) => (/^[aeiou]/i.test(String(word).trim()) ? 'an' : 'a');

// Meta description for a machine page: the hint's first sentence when it fits as a complete sentence, else a facts-based sentence.
function machineDesc(m, summary) {
  const kindWord = (m.ownWriteupHref || m.hasSiteWriteup) ? 'writeup' : 'attack path';
  const first = String(summary).replace(/\s+/g, ' ').trim().split(/(?<=[.!?])\s+/)[0];
  const lead = `${m.name} ${m.platform} ${kindWord}: `;
  // A usable hint is a real sentence (not a stub like "Hack The Box Linux machine." or the generated "Solved ..." line).
  if (first && first.length >= 45 && !/^Solved /.test(first) && !/[{}]/.test(first) && /[.!?]$/.test(first) && lead.length + first.length <= 155) return lead + first;
  const techs = machineTech(m).slice(0, 3).map((e) => e.g.name);
  const diff = m.difficulty.toLowerCase();
  return `${m.name} is ${article(diff)} ${diff} ${m.os} machine on ${m.platform}. ${techs.length ? `My ${kindWord} covers ${techs.join(', ')}.` : `Read my ${kindWord} and the techniques it trains.`}`;
}

// Technique hubs a machine belongs to: tag matches first (most hits first), then the explicit per-machine fallbacks.
function machineTech(m) {
  const fallback = TECH.overrideSlugs(m);
  return techGroups
    .map((g) => ({ g, hits: (m.tags || []).filter((t) => TECH.matchesTag(g, t)) }))
    .filter((e) => e.hits.length || fallback.includes(e.g.slug))
    .sort((a, b) => b.hits.length - a.hits.length || a.g.name.localeCompare(b.g.name));
}

// The one list of technique hubs a machine page may name: the lead, the Overview tags, "Techniques explained" and "Related" all read it,
// so they cannot name different topics. scripts/verify-site.mjs checks the lead against "Techniques explained" on every machine page.
// (machineDesc keeps its own top three: the meta description is frozen until 2026-11-15.)
const HUBS_SHOWN = 5;
const machineHubs = (m) => machineTech(m).slice(0, HUBS_SHOWN);

// "Related" block on a machine page: its certification hubs and the technique hubs its tags match.
function relatedHubs(m) {
  const certLinks = (m.certifications || [])
    .map((c) => linkHubs.find((h) => h.cert === c))
    .filter(Boolean)
    .map((h) => `<li>${h.cert === 'HTB-Starting-Point' ? 'Track' : 'Certification'}: <a href="/${h.slug}/">${esc(h.name)} machines (${h.machines.length})</a></li>`);
  const techLinks = machineHubs(m)
    .map(({ g }) => `<li>Technique: <a href="/techniques/${g.slug}/">${esc(g.name)} (${g.machines.length} machines)</a></li>`);
  const guideLine = guideLinks(m.certifications || []);
  const links = [...certLinks, ...techLinks, ...(guideLine.length ? [`<li>Guides: ${guideLine.join(', ')}</li>`] : []), '<li>All machines: <a href="/machines/">Hack The Box and TryHackMe directory</a></li>'];
  return `<h2>Related</h2><ul>${links.join('')}</ul>`;
}

// "Tags" block on a machine page: every cleaned tag as a link (same order as the cleaned tag list); empty when there is none.
const tagsBlock = (entries) => (entries.length ? `<h2>Tags</h2><p>${entries.map(tagChip).join(' ')}</p>` : '');

// First sentence of a technique explainer, used as the one-line explanation on a machine page.
const firstSentence = (t) => String(t).replace(/\s+/g, ' ').trim().split(/(?<=[.!?])\s+/)[0];
const joinList = (a) => (a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : a[0] || '');
const solvedAll = (list) => list.filter((x) => x.hasPage).length;

// Second lead sentence: the technique hubs this machine maps to (from its own tags and overrides); empty when it maps to none.
function leadTech(m) {
  const hubs = machineHubs(m);
  return hubs.length ? ` It maps to the ${hubs.length > 1 ? 'technique hubs' : 'technique hub'} ${joinList(hubs.map(({ g }) => `<a href="/techniques/${g.slug}/">${esc(g.name)}</a>`))}.` : '';
}

// Tags the Overview names: the cleaned tags, those that put the machine on a named hub first (same hubs as the lead), then the rest.
function introTags(m) {
  const shown = shownTags(m);
  const hitKeys = new Set(machineHubs(m).flatMap(({ hits }) => hits.map((t) => tagCleaner.label(t))).filter(Boolean).map(tagKey));
  return [...shown.filter((e) => hitKeys.has(tagKey(e.label))), ...shown.filter((e) => !hitKeys.has(tagKey(e.label)))].map((e) => e.label);
}

// "Overview" paragraph built only from catalog fields (tags, certifications, walkthrough availability) without restating the lead verbatim.
function machineOverview(m, plat, tagList) {
  const sentences = [];
  if (tagList.length) {
    sentences.push(`This target covers ${esc(joinList(tagList.slice(0, 6)))}.`);
  } else {
    sentences.push(`${esc(m.name)} sits in the ${esc(m.difficulty.toLowerCase())} ${esc(m.os)} tier on ${esc(plat)}.`);
  }
  const certs = m.certifications || [];
  if (certs.length) sentences.push(`It counts toward the ${esc(joinList(certs.map((c) => CERT_NAME[c] || c)))} practice ${certs.length > 1 ? 'lists' : 'list'} in the ZeroBox catalog.`);
  if (m.hasIppsec) sentences.push(`An IppSec video walkthrough is available for post-solve review.`);
  return `<h2>Overview</h2><p>${sentences.join(' ')}</p>`;
}

// "Techniques explained": each technique hub the machine's tags match, with the hub's first explainer sentence and the matching tags.
function techniqueExplained(m) {
  const items = machineHubs(m)
    .map(({ g, hits }, i) => ({ g, hit: [...new Set(hits.map((t) => tagCleaner.label(t) || t))], i }))
    .map(({ g, hit, i }) => `<li><a href="/techniques/${g.slug}/">${esc(g.name)}</a>: ${i === 0 ? `${esc(firstSentence(g.explainer))} ` : ''}${hit.length ? `${esc(m.name)} matches it by the ${hit.length > 1 ? 'tags' : 'tag'} ${esc(joinList(hit))}; ` : `The catalog files ${esc(m.name)} under it; `}${g.machines.length} catalog machines practice it, ${solvedAll(g.machines)} of them solved by me.</li>`);
  return items.length ? `<h2>Techniques explained</h2><ul>${items.join('')}</ul>` : '';
}

// "Where it fits": its certification lists and its place among catalog machines of the same platform and difficulty.
function machinePlace(m, plat) {
  const same = model.machines.filter((o) => o.platform === m.platform && o.difficulty === m.difficulty);
  const sameOs = same.filter((o) => o.os === m.os);
  const items = (m.certifications || [])
    .map((c) => linkHubs.find((h) => h.cert === c))
    .filter(Boolean)
    .map((h) => {
      const sameDiff = h.machines.filter((o) => o.difficulty === m.difficulty);
      return `<li><a href="/${h.slug}/">${esc(h.name)} machine list</a>: ${esc(m.name)} is one of ${sameDiff.length} ${esc(m.difficulty.toLowerCase())} machines on a list of ${h.machines.length}, and I solved ${solvedAll(h.machines)} of the ${h.machines.length}.</li>`;
    });
  items.push(`<li>${esc(m.name)} is one of ${same.length} ${esc(m.difficulty.toLowerCase())} ${esc(plat)} machines in the catalog, ${sameOs.length} of them on ${esc(m.os)}, and I solved ${solvedAll(same)} of the ${same.length}.</li>`);
  return `<h2>Where it fits</h2><ul>${items.join('')}</ul>`;
}

// On-site writeup (content/writeups/<slug>.md, rendered by lib/writeups.cjs). Takeaway, meta strip, time table and TOC come from the frontmatter (stampArticle adds the byline and Updated date).
const fmtMin = (n) => (n >= 60 ? `${Math.floor(n / 60)} h${n % 60 ? ` ${n % 60} min` : ''}` : `${n} min`);
function writeupSection(m, w) {
  const fm = w.fm;
  const toc = [...w.toc, { id: 'w-time-breakdown', text: 'Time breakdown' }];
  const time = `<h2 id="w-time-breakdown">Time breakdown</h2><table class="wu-time"><caption>Where the ${esc(fmtMin(Math.round(fm.time * 60)))} on ${esc(m.name)} went</caption><thead><tr><th scope="col">Phase</th><th scope="col">Time</th></tr></thead><tbody>${fm.timeBreakdown.map(([k, v]) => `<tr><th scope="row">${esc(k)}</th><td>${esc(fmtMin(v))}</td></tr>`).join('')}</tbody></table>`;
  return `<section id="writeup" class="writeup">
<div class="wu-takeaway"><h2>Key takeaway</h2><p>${esc(fm.takeaway)}</p></div>
<ul class="wu-meta"><li><span>Time spent</span> ${esc(fmtMin(Math.round(fm.time * 60)))}</li><li><span>Solved</span> <time datetime="${fm.solved}">${fm.solved}</time></li></ul>
<div class="wu-layout"><nav class="wu-toc" aria-label="On this page"><p>On this page</p><ul>${toc.map((t) => `<li><a href="#${t.id}">${esc(t.text)}</a></li>`).join('')}</ul></nav>
<div class="wu-body">${w.html}${time}</div></div>
</section>`;
}

// Snippet wording for two writeup pages (search query wording), used only while the page has a reachable writeup. Facts only: platform, OS, difficulty and the catalog hint's own topic.
const SNIPPET_OVERRIDES = {
  'thm-recruit': {
    title: 'TryHackMe Recruit Writeup (Linux, Medium) | ZeroBox',
    description: 'TryHackMe Recruit writeup and attack path (Linux, Medium): web component and credential analysis for the foothold, then service permissions to escalate.',
    h1: 'TryHackMe Recruit writeup and attack path',
  },
  'thm-neighbour': {
    title: 'TryHackMe Neighbour Writeup (Linux, Easy) | ZeroBox',
    description: 'TryHackMe Neighbour writeup and attack path (Linux, Easy): inspect the user parameter in login requests to find an IDOR, then track the room offline.',
    h1: 'TryHackMe Neighbour writeup and attack path',
  },
};
for (const m of withPage) {
  const w = m.hasSiteWriteup ? m.siteWriteup : null;
  const srcs = w ? [...MACHINE_SRC, w.relPath] : MACHINE_SRC;
  const lastmod = maxDateOf(...srcs);
  const plat = PLATFORM_NAME[m.platform] || m.platform;
  const hasWriteup = Boolean(w || m.ownWriteupHref);
  const kind = hasWriteup ? 'Writeup & Attack Path' : 'Attack Path & Techniques';
  const kindShort = hasWriteup ? 'Writeup' : 'Attack Path';
  const title = fitTitle(
    `${m.name} (${m.platform} ${m.os} ${m.difficulty}) ${kind} | ZeroBox`,
    `${m.name} (${m.platform} ${m.os} ${m.difficulty}) ${kindShort} | ZeroBox`,
    `${m.name} (${m.platform} ${m.os}) ${kindShort} | ZeroBox`,
    `${m.name} ${m.platform} ${kindShort} | ZeroBox`,
    `${m.name} ${m.platform} ${kindShort}`
  );
  // tagList keeps the original filter: it feeds the meta description fallback and the JSON-LD (frozen until 2026-11-15). The page body shows `shown`.
  const tagList = (m.tags || []).filter((t) => !HEAD_GENERIC_TAGS.has(t.toLowerCase()));
  const shown = shownTags(m);
  const rel = related(m);
  const template = truncate(`Solved ${m.difficulty.toLowerCase()} ${m.os} target covering ${tagList.slice(0, 4).join(', ') || 'core pentest techniques'}.`, 300);
  // The page body shows a hint only when it is a real summary (a full sentence, not a stub); otherwise a marked "pending" state.
  // The meta description keeps its own rules (machineDesc, fed with the raw hint or `template`), so the SEO baseline does not move.
  const summaryHtml = isRealSummary(m.hint) && !PENDING_SUMMARY.has(m.slug)
    ? `<p>${esc(String(m.hint).replace(/\s+/g, ' ').trim())}</p>`
    : '<p class="summary-pending"><span class="pending-label">Summary pending.</span> No verified summary has been written for this machine yet.</p>';
  const facts = [
    ['Platform', esc(plat)],
    ['Operating system', esc(m.os)],
    ['Difficulty', diffCell(m.difficulty)],
    m.hasIppsec ? ['Walkthroughs', 'IppSec video walkthrough available'] : null,
    m.certifications && m.certifications.length ? ['Relevant for', esc(m.certifications.map((c) => CERT_NAME[c] || c).join(', '))] : null,
  ].filter(Boolean);
    const body = [
    `<p class="lead">${esc(m.name)} is ${article(m.difficulty)} ${esc(m.difficulty.toLowerCase())} ${esc(m.os)} machine on ${esc(plat)} that I solved myself.${leadTech(m)}</p>`,
    ctaBox({
      href: `/tracker/?target=${encodeURIComponent(m.id)}`,
      label: `Open ${m.name} in the tracker`,
      links: [
        m.ownWriteupHref ? { href: m.ownWriteupHref, label: 'Read the full writeup', rel: 'noopener' } : null,
        m.roomUrl ? { href: m.roomUrl, label: isStartingPointHub(m.roomUrl) ? STARTING_POINT_HUB_LABEL : `Open ${m.name} on ${plat}`, rel: ROOM_REL } : null,
      ].filter(Boolean),
    }),
    machineOverview(m, plat, introTags(m)),
    `<table class="facts"><tbody>${facts.map(([k, v]) => `<tr><th scope="row">${esc(k)}</th><td>${v}</td></tr>`).join('')}</tbody></table>`,
    ...(w ? [writeupSection(m, w)] : [`<h2>Attack path summary</h2>${summaryHtml}`, m.myNotes ? `<h2>My notes</h2>${m.myNotes.split(/\r?\n[ \t]*\r?\n/).map((p) => p.trim()).filter(Boolean) .map((p) => `<p>${esc(p)}</p>`).join('')}` : '']),
    tagsBlock(shown),
    techniqueExplained(m),
    machinePlace(m, plat),
    rel.length
      ? `<h2>Related solved machines</h2><p class="note">Other machines I solved that share tags, a technique hub or a practice list with ${esc(m.name)}.</p><ul>${rel
          .map((r) => {
            const mine = new Set(shown.map((e) => tagKey(e.label)));
            const shared = shownTags(r).map((e) => e.label).filter((l) => mine.has(tagKey(l)));
            const why = shared.length ? `shares ${esc(joinList(shared))}` : esc(relatedWhy(m, r));
            return `<li><a href="${mUrl(r)}">${esc(r.name)}</a> (${esc(r.platform)} ${esc(r.os)} ${esc(r.difficulty)})${why ? `, ${why}` : ''}</li>`;
          })
          .join('')}</ul>`
      : '',
    relatedHubs(m),
    ctaBox({ title: `Track ${esc(m.name)} in ZeroBox.`, body: `Log your ${esc(m.name)} progress, notes and flags offline in your browser, and follow the <a href="/methodology-guide/">pentest methodology checklist</a>.`, href: `/tracker/?target=${encodeURIComponent(m.id)}`, label: `Open ${m.name} in the tracker` }),
    `<p class="note">${esc(m.name)} belongs to ${esc(plat)}; this page contains only my own notes.</p>`,
  ].join('\n');
  wordCounts.push([m.name, body.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length]);
  emit(
    'machine-detail',
    mUrl(m),
    renderPage({
      path: mUrl(m),
      noindex: isNoindexMachine(m),
      ogPlatform: m.platform,
      title: (hasWriteup ? SNIPPET_OVERRIDES[m.slug] || {} : {}).title || title,
      description: (hasWriteup ? SNIPPET_OVERRIDES[m.slug] || {} : {}).description || machineDesc(m, m.hint || template, tagList),
      h1: (hasWriteup ? SNIPPET_OVERRIDES[m.slug] || {} : {}).h1 || (hasWriteup ? `${m.name} writeup and attack path` : `${m.name} attack path and techniques`),
      body,
      crumbs: [['Home', '/'], ['Machines', '/machines/'], [m.name, mUrl(m)]],
      ld: [
        {
          '@context': 'https://schema.org',
          '@type': 'TechArticle',
          headline: `${m.name} (${m.platform} ${m.os} ${m.difficulty}) ${hasWriteup ? 'writeup and attack path' : 'attack path and techniques'}`,
          url: ORIGIN + mUrl(m),
          inLanguage: 'en',
          about: tagList.slice(0, 6),
          publisher: { '@type': 'Organization', name: 'ZeroBox', url: ORIGIN + '/' },
        },
      ],
    }),
    0.6,
    lastmod,
    srcs
  );
}
{
  const w = wordCounts.map((x) => x[1]).sort((a, b) => a - b);
  console.log(`machine page words: min ${w[0]}, median ${w[Math.floor(w.length / 2)]}, max ${w[w.length - 1]}`);
}

// Machines hub (HTB and THM tables, then the Proving Grounds and VulnHub catalog rows as plain lists without pages; only solved machines are linked)
const pagedMachineUrls = [];
{
  const byPlatform = {};
  for (const m of model.machines) (byPlatform[m.platform] = byPlatform[m.platform] || []).push(m);
  const platforms = Object.keys(byPlatform).sort();
  // Catalog rows of the other two sources, in the order the page lists them. They have no page and no hint text.
  const extraPlatforms = ['PG', 'VulnHub'];
  const extraBy = Object.fromEntries(extraPlatforms.map((p) => [p, model.extraMachines.filter((m) => m.platform === p)]));
  const nf = (n) => n.toLocaleString('en-US');
  const extraTotal = extraPlatforms.reduce((n, p) => n + extraBy[p].length, 0);
  // Name cell of a Proving Grounds / VulnHub row. PG's room link is one portal page shared by every row, so the name stays plain text.
  // A VulnHub row links straight to its entry page (the sync stores the real entry url); any other url stays plain text.
  const VULNHUB_ENTRY = /^https:\/\/www\.vulnhub\.com\/entry\/[a-z0-9_.,-]+\/$/;
  const extraNameCell = (m) =>
    m.platform === 'VulnHub' && VULNHUB_ENTRY.test(m.roomUrl)
      ? `<a class="ext" href="${esc(m.roomUrl)}" rel="nofollow noopener" aria-label="Open ${esc(m.name)} on VulnHub">${esc(m.name)}</a>`
      : esc(m.name);
  const hubNameCell = (m) =>
    m.hasPage && !isNoindexMachine(m) ? `<a href="${mUrl(m)}">${esc(m.name)}</a>` : SAFE_ROOM.test(m.roomUrl || '') ? `<a href="${esc(m.roomUrl)}" rel="nofollow noopener"${hubTitle(m)}>${esc(m.name)}</a>` : esc(m.name);
  // One h3 + table per OS and difficulty, same markup for every platform. The rows are flattened in display order
  // (HTB, THM, then Proving Grounds and VulnHub; OS, difficulty, name) and cut into pages of MX_PER_PAGE rows:
  // /machines/ is page 1, /machines/page/<n>/ the rest. /machines/all/ keeps every row on one noindex page with the search and filters.
  const MX_PER_PAGE = 100;
  const OS_ORDER = ['Linux', 'Windows', 'BSD', 'macOS', 'Android', 'Other'];
  const osRank = (o) => {
    const idx = OS_ORDER.indexOf(o);
    return idx === -1 ? OS_ORDER.length : idx;
  };
  const groupsOf = (list) => {
    const groups = new Map();
    for (const m of list) {
      const k = `${m.os}|${m.difficulty}`;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(m);
    }
    return [...groups.keys()]
      .sort((a, b) => {
        const [ao, ad] = a.split('|');
        const [bo, bd] = b.split('|');
        return osRank(ao) - osRank(bo) || ao.localeCompare(bo) || DIFF_ORDER.indexOf(ad) - DIFF_ORDER.indexOf(bd);
      })
      .map((k) => ({ key: k, rows: groups.get(k).sort((a, b) => a.name.localeCompare(b.name)) }));
  };
  const sections = [
    ...platforms.map((p) => ({ p, list: byPlatform[p], nameCell: hubNameCell, extra: false })),
    ...extraPlatforms.map((p) => ({ p, list: extraBy[p], nameCell: extraNameCell, extra: true })),
  ];
  const items = [];
  for (const sec of sections) {
    for (const g of groupsOf(sec.list)) g.rows.forEach((m, i) => items.push({ sec, g, i, m }));
  }
  const secFirst = new Map();
  for (const it of items) if (!secFirst.has(it.sec)) secFirst.set(it.sec, it);
  const pageCount = Math.ceil(items.length / MX_PER_PAGE);
  const pageUrl = (n) => (n === 1 ? '/machines/' : `/machines/page/${n}/`);
  const pageOfItem = (idx) => Math.floor(idx / MX_PER_PAGE) + 1;
  const secHeading = (sec, continued) =>
    `<h2 id="${sec.p.toLowerCase()}">${esc(PLATFORM_NAME[sec.p] || sec.p)} machines${sec.extra ? ' in the app catalog (listed here without pages)' : ''}${continued ? ' (continued)' : ''}</h2>`;
  const secNote = (sec) =>
    `<p class="sec-note">These ${nf(sec.list.length)} ${esc(PLATFORM_NAME[sec.p])} machines are in the ZeroBox app catalog and are listed here without pages: there is no writeup or attack path for them on this site, and the search and filters cover them.${
      sec.p === 'PG' ? ' The names are not links because every Proving Grounds machine shares one portal page.' : ' Each name links to its entry page on VulnHub.'
    }</p>`;
  // Renders a run of items: a platform h2 where the platform changes, an h3 + table where the OS/difficulty group changes.
  const renderItems = (run, lean = false) => {
    const out = [];
    let sec = null;
    let g = null;
    let rows = [];
    const flush = () => {
      if (!rows.length) return;
      out.push(
        `<table class="list"><thead><tr><th>Machine</th><th>OS</th><th>Difficulty</th><th class="hide-sm">Tags</th></tr></thead><tbody>` +
          rows.map(({ m, sec: s }) => `<tr${rowData(m, lean)}><td>${s.nameCell(m)}${tagChipsSm(shownTags(m))}</td><td>${esc(m.os)}</td><td>${diffCell(m.difficulty)}</td><td class="hide-sm">${tagsCell(shownTags(m))}</td></tr>`).join('') +
          `</tbody></table>`
      );
      rows = [];
    };
    for (const it of run) {
      if (it.sec !== sec) {
        flush();
        sec = it.sec;
        g = null;
        const first = secFirst.get(sec) === it;
        out.push(secHeading(sec, !first));
        if (sec.extra && first) out.push(secNote(sec));
      }
      if (it.g !== g) {
        flush();
        g = it.g;
        const [os, diff] = g.key.split('|');
        out.push(`<h3>${esc(os)} ${esc(diff)} (${g.rows.length})${it.i > 0 ? ' (continued)' : ''}</h3>`);
      }
      rows.push(it);
    }
    flush();
    return out;
  };
  const total = model.catalogCounts.htbThm + extraTotal;
  const pager = (n, where) => {
    if (pageCount < 2) return '';
    const isFar = (k) => k !== 1 && k !== pageCount && Math.abs(k - n) > 1;
    const link = (k, label, rel) => {
      if (k === n) return `<span aria-current="page">${label}</span>`;
      const cls = isFar(k) ? ' class="pg-far"' : '';
      return `<a href="${pageUrl(k)}"${cls}${rel ? ` rel="${rel}"` : ''}>${label}</a>`;
    };
    const nums = [];
    for (let k = 1; k <= pageCount; k++) {
      if (k === 2 && n > 3) nums.push('<span class="pg-dots" aria-hidden="true">…</span>');
      if (k === pageCount && n < pageCount - 2) nums.push('<span class="pg-dots" aria-hidden="true">…</span>');
      nums.push(link(k, String(k)));
    }
    return `<nav class="pager" aria-label="Machine list pages${where === 'end' ? ', end of list' : ''}">${n > 1 ? `<a href="${pageUrl(n - 1)}" rel="prev">Previous</a>` : ''}${nums.join('')}${n < pageCount ? `<a href="${pageUrl(n + 1)}" rel="next">Next</a>` : ''}</nav>`;
  };
  const searchForm = () =>
    `<form class="tf mx-search" action="/machines/all/" method="get" role="search"><div class="mx-search-row"><div class="tf-field tf-search"><label for="mx-q">Search all ${nf(total)} machines</label><input id="mx-q" name="q" type="search" autocomplete="off" spellcheck="false" placeholder="Name, tag or technique" /></div><div class="mx-search-actions"><button class="btn" type="submit">Search</button><a class="link-arrow" href="/machines/all/" title="Opens one large page with every machine">Browse all with filters${ICON.arrow}</a></div></div></form>`;
  // Where each platform starts, for the jump chips.
  const platformStart = (p) => {
    const idx = items.findIndex((x) => x.sec.p === p);
    return `${pageUrl(pageOfItem(idx))}#${p.toLowerCase()}`;
  };
  const platformChips = (hrefFor) =>
    `<div class="chips chips-plat">${sections.map((s) => `<a href="${hrefFor(s.p)}" data-plat="${esc(s.p.toLowerCase())}"><span>${esc(PLATFORM_NAME[s.p] || s.p)}</span><span class="chip-n">${nf(s.list.length)}</span></a>`).join('')}</div>`;
  const hubChips = `<h2>Machine lists, techniques and guides</h2><div class="chips">${linkHubs.map((c) => `<a href="/${c.slug}/">${esc(c.name)} machines (${c.machines.length})</a>`).join('')}<a href="/techniques/">All techniques (${techGroups.length})</a>${guideChips(['/htb-pro-labs-guide/', '/cpts-exam-guide/', '/oscp-exam-scoring-and-time-budget/', '/oscp-vs-cpts/', '/oscp-report-template/', '/htb-progress-tracker/', '/tj-null-list/', '/htb-vs-tryhackme/'])}<a href="/oscp-exam-simulator/">OSCP exam simulator</a><a href="/oscp-points-calculator/">OSCP points calculator</a></div>`;
  const pagedTrackChips = `<h2>Practice tracks</h2><div class="chips"><a href="/tj-null-list/">TJ Null OSCP list</a>${linkHubs.map((c) => `<a href="/${c.slug}/">${esc(c.name)} machines</a>`).join('')}<a href="/oscp-exam-simulator/">OSCP exam simulator</a><a href="/oscp-points-calculator/">OSCP points calculator</a><a href="/oscp-vs-cpts/">OSCP vs CPTS</a></div>`;
  const solved = [...withPage].sort((a, b) => a.name.localeCompare(b.name));
  const indexableSolved = solved.filter((m) => !isNoindexMachine(m));
  const solvedTable =
    `<h2 id="solved">Machines with full writeups (${indexableSolved.length})</h2><p>These ${indexableSolved.length} retired boxes include full on-site writeups with recon commands, escalation paths and phase time breakdowns. All other machines link directly to their official platform page or open inside the offline tracker.</p>` +
    `<table class="list"><thead><tr><th>Machine</th><th>Platform</th><th>OS</th><th>Difficulty</th></tr></thead><tbody>` +
    indexableSolved.map((m) => `<tr><td><a href="${mUrl(m)}">${esc(m.name)}</a></td><td>${platCell(m.platform)}</td><td>${esc(m.os)}</td><td>${diffCell(m.difficulty)}</td></tr>`).join('') +
    `</tbody></table>`;
  const closing = ctaStrip({ title: 'Track every box offline.', text: 'ZeroBox gives you a Kanban board for all of these machines.', href: '/tracker/', label: 'Open the tracker' });
  const listTitle = fitTitle(`HTB, THM, PG & VulnHub Machines List: ${nf(total)} Boxes`, `Machines List: ${nf(total)} Boxes`);

  for (let n = 1; n <= pageCount; n++) {
    const run = items.slice((n - 1) * MX_PER_PAGE, n * MX_PER_PAGE);
    const from = (n - 1) * MX_PER_PAGE + 1;
    const to = from + run.length - 1;
    const onPage = [...new Set(run.map((x) => PLATFORM_NAME[x.sec.p] || x.sec.p))];
    const listAnd = (a) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}` : a[0]);
    const parts = [];
    if (n === 1) {
      // Short intro so the search and the platform chips sit on the first screen; the exam pointer, the hub chips and the CTA follow the list.
      parts.push(
        `<p class="lead">Browse all ${nf(total)} Hack The Box, TryHackMe, Proving Grounds and VulnHub machines by platform, operating system and difficulty. The ones I solved myself, with a writeup and attack path, are listed first, and the search covers every machine.</p>`
      );
    } else {
      parts.push(`<p class="lead">Rows ${nf(from)} to ${nf(to)} of the ${nf(total)} machines in the list (${listAnd(onPage)}), by platform, operating system and difficulty. <a href="/machines/">Back to page 1</a> for the machines I solved and the list guides.</p>`);
    }
    parts.push(searchForm());
    parts.push(platformChips(platformStart));
    if (n === 1) parts.push(solvedTable);
    parts.push(pager(n));
    parts.push(...renderItems(run));
    parts.push(pager(n, 'end'));
    if (n === 1) {
      parts.push(
        `<h2>How to pick and filter machines from this directory</h2>` +
        `<p>This directory combines four lab catalogs so you can plan practice across platforms without maintaining separate spreadsheets. <strong>Hack The Box</strong> (${nf(byPlatform.HTB ? byPlatform.HTB.length : 0)} machines) emphasizes unguided black-box enumeration and multi-step privilege escalation; retired boxes carry technique tags and certification mappings, while active machines appear strictly as metadata and official room links in compliance with HTB rules. <strong>TryHackMe</strong> (${nf(byPlatform.THM ? byPlatform.THM.length : 0)} rooms) pairs task-guided walkthroughs with standalone challenge rooms, making it effective when learning a new service or protocol before testing yourself blind.</p>` +
        `<p><strong>OffSec Proving Grounds</strong> (${nf(extraBy.PG ? extraBy.PG.length : 0)} boxes) closely mirrors PEN-200 exam style and maps directly onto the <a href="/tj-null-list/">TJ Null OSCP list</a>, while <strong>VulnHub</strong> (${nf(extraBy.VulnHub ? extraBy.VulnHub.length : 0)} downloadable VMs) gives you fully local practice targets when you want to test offline without VPN latency. Use the search box above to jump into the filterable full-catalog view by tag, operating system or difficulty, or import any box straight into the offline Kanban board.</p>` +
        `<p>Preparing for an exam? Start with the <a href="/oscp-like-machines/">OSCP-like machines</a> list, the <a href="/tj-null-list/">TJ Null OSCP list</a>, or the <a href="/cpts-like-machines/">CPTS-like machines</a> hub, compare <a href="/oscp-vs-cpts/">OSCP vs CPTS</a> and <a href="/htb-vs-tryhackme/">HTB vs TryHackMe</a>, plan your 24-hour clock with the <a href="/oscp-exam-scoring-and-time-budget/">OSCP scoring and time budget guide</a>, and test your pacing inside the <a href="/oscp-exam-simulator/">OSCP exam simulator</a>.</p>`
      );
      parts.push(hubChips);
    } else {
      parts.push(pagedTrackChips);
    }
    parts.push(closing);
    if (n > 1) pagedMachineUrls.push(pageUrl(n));
    const html = renderPage({
      path: pageUrl(n),
      noindex: n > 1,
      title: n === 1 ? listTitle : `Machines List, Page ${n} of ${pageCount} | ZeroBox`,
      description:
        n === 1
          ? `Free list of ${nf(total)} Hack The Box, TryHackMe, Proving Grounds and VulnHub machines by OS and difficulty. Track them offline, no signup.`
          : `Page ${n} of ${pageCount} of the free machines list: ${listAnd(onPage)} machines ${nf(from)} to ${nf(to)} of ${nf(total)}, by OS and difficulty.`,
      h1: n === 1 ? 'Hack The Box, TryHackMe, Proving Grounds and VulnHub machines list' : `Machines list, page ${n} of ${pageCount}`,
      body: parts.join('\n'),
      crumbs: n === 1 ? [['Home', '/'], ['Machines', '/machines/']] : [['Home', '/'], ['Machines', '/machines/'], [`Page ${n}`, pageUrl(n)]],
      ogType: 'website',
      redirectListQuery: n === 1,
      backToTop: true,
      ld: n === 1 ? [itemListLd('Hack The Box and TryHackMe writeups', '/machines/', solved.filter((m) => !isNoindexMachine(m)))] : [],
    });
    if (n === 1) console.log(`machines hub size: ${(Buffer.byteLength(html) / 1024).toFixed(0)} KB (page 1 of ${pageCount})`);
    emit('machines-hub', pageUrl(n), html, 0.8);
  }

  // Every row on one page with the search, filters and sort (public/table-filter.js). noindex: the paged list above is the indexed copy.
  // The first rows are in the page; the rest sit in a <template data-tf-rest> that table-filter.js reads for search and moves into the page on first use (a Show all button, any filter, a jump chip or a #hash), so the first paint has a small DOM.
  const allRows = () => {
    let k = MX_PER_PAGE;
    while (k < items.length && items[k].g === items[k - 1].g) k++; // cut at a group boundary
    if (k >= items.length) return renderItems(items, true);
    // A section that continues in the deferred part repeats its heading as "(continued)" without the jump-chip id.
    const rest = renderItems(items.slice(k), true).map((h) => h.replace(/^<h2 id="[^"]*"(?=[^>]*>[^<]*\(continued\))/, '<h2'));
    return [...renderItems(items.slice(0, k), true), `<template data-tf-rest>${rest.join('\n')}</template>`, `<noscript><p class="note">This page shows the first ${k} machines without JavaScript. The full list is in the <a href="/machines/">paged machines list</a>.</p></noscript>`];
  };
  {
    const parts = [
      `<p class="lead">All ${nf(total)} machines on one page, with search, filters and sort. For a lighter page, browse the <a href="/machines/">machines list</a> ${MX_PER_PAGE} at a time.</p>`,
      platformChips((p) => `#${p.toLowerCase()}`),
      ...allRows(),
      closing,
    ];
    const html = renderPage({
      path: '/machines/all/',
      title: `Search All ${nf(total)} Machines: HTB, THM, PG, VulnHub | ZeroBox`,
      description: `Search and filter all ${nf(total)} Hack The Box, TryHackMe, Proving Grounds and VulnHub machines on one page by name, tag, OS and difficulty.`,
      h1: `Search all ${nf(total)} machines`,
      body: parts.join('\n'),
      crumbs: [['Home', '/'], ['Machines', '/machines/'], ['All', '/machines/all/']],
      ogType: 'website',
      noindex: true,
      tableFilter: true,
    });
    emit('machines-all', '/machines/all/', html, 0.3, gitDate(SRC.machines));
  }
}

// ===================== Cheatsheets =====================
const leadTopicName = (name) =>
  name.replace(/Active Directory|\b(?:Linux|Windows|PrivEsc|TTY)\b|\b[A-Z][a-z]+\b/g, (w) =>
    /^(?:Active Directory|Linux|Windows|PrivEsc|TTY)$/.test(w) ? w : w.toLowerCase()
  );
const CHEATSHEET_GUIDES_FILE = 'scripts/lib/cheatsheet-guides.cjs';
const cheatLastmod = maxDateOf(SRC.cheatsheet, TOPIC_REFS_FILE, CHEATSHEET_GUIDES_FILE);
for (const t of model.topics) {
  const p = `/cheatsheets/${t.slug}/`;
  const ref = CHEATSHEET_REFS[t.slug] || {};
  const guide = CHEATSHEET_GUIDES[t.slug];
  if (!guide) throw new Error(`cheatsheet guide missing for topic "${t.slug}"`);
  const itemById = new Map(t.items.map((i) => [i.id, i]));
  const seenIds = new Set();
  for (const g of guide.groups) {
    for (const id of g.items) {
      if (!itemById.has(id)) throw new Error(`cheatsheet guide "${t.slug}": group "${g.heading}" lists unknown item id "${id}"`);
      if (seenIds.has(id)) throw new Error(`cheatsheet guide "${t.slug}": item id "${id}" appears in more than one group`);
      seenIds.add(id);
    }
  }
  for (const i of t.items) {
    if (!seenIds.has(i.id)) throw new Error(`cheatsheet guide "${t.slug}": item id "${i.id}" is in no group`);
  }
  const usedGroupIds = new Set(itemById.keys());
  const groupId = (heading) => {
    const base = 'group-' + (String(heading).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'section');
    let id = base;
    for (let n = 2; usedGroupIds.has(id); n++) id = `${base}-${n}`;
    usedGroupIds.add(id);
    return id;
  };
  const renderItem = (i) =>
    `<h3 id="${esc(i.id)}">${esc(i.title)}</h3><p>${i.runsOn ? `<strong>${i.runsOn === 'attacker' ? 'Run on your machine.' : 'Run on the target.'}</strong> ` : ''}${esc(i.description)}</p>${code(i.commandTemplate)}${(i.tags || []).length ? `<p>${i.tags.map((x) => `<span class="tag">${esc(x)}</span>`).join('')}</p>` : ''}`;
  const body = [
    `<p class="lead">${t.items.length} copy-paste commands for ${esc(leadTopicName(t.name))} in CTFs and OSCP-style labs. Placeholders in braces, such as <code>{TARGET_IP}</code>, are values you fill in for your target.</p>`,
    ...guide.intro.map((s) => `<p>${esc(s)}</p>`),
    ...guide.groups.flatMap((g) => [
      `<h2 id="${groupId(g.heading)}">${esc(g.heading)}</h2>`,
      ...g.prose.map((s) => `<p>${esc(s)}</p>`),
      ...g.items.map((id) => renderItem(itemById.get(id))),
    ]),
    ctaStrip({ title: 'Use these commands with your values filled in.', text: 'ZeroBox interpolates target IP, domain and credentials into every command.', href: '/cheatsheets/', label: 'Open the interactive cheatsheet', secondary: { href: ref.trackerHref || '/tracker/', label: 'Open the tracker' } }),
    (() => { const hs = techGroups.filter((g) => (g.cheatsheetTopics || []).includes(t.slug)); return hs.length ? `<h2>Related techniques</h2><p class="note">Catalog techniques covered by this cheatsheet: ${hs.map((g) => `${esc(g.name)} (${g.machines.length})`).join(', ')}. Explore matching practice boxes and commands in the <a href="/techniques/">pentest techniques hub</a>.</p>` : ''; })(),
    renderTrackChips(ref.tracks, 'Practice on a track'),
    renderRefList(ref.citations, 'Primary references'),
    `<h2>More cheatsheets</h2><div class="chips">${model.topics.filter((o) => o !== t).map((o) => `<a href="/cheatsheets/${o.slug}/">${esc(o.name)}</a>`).join('')}<a href="/revshells/">Reverse shells</a></div>`,
    coffeeNote(),
  ].filter(Boolean).join('\n');
  emit(
    'cheatsheet',
    p,
    renderPage({
      path: p,
      title: fitTitle(`${t.name} Cheatsheet: OSCP & CTF Commands | ZeroBox`, `${t.name} Cheatsheet: OSCP & CTF Commands`, `${t.name} Cheatsheet | ZeroBox`),
      description: listFit(`${t.name} cheatsheet: ${t.items.length} tested commands for OSCP, CPTS and CTF labs, including `, t.items.map((i) => i.title)),
      h1: `${t.name} cheatsheet`,
      body,
      crumbs: [['Home', '/'], ['Cheatsheets', '/cheatsheet-library/'], [t.name, p]],
      varsBar: true,
    }),
    0.7,
    cheatLastmod
  );
}
emit(
  'cheatsheet-hub',
  '/cheatsheet-library/',
  renderPage({
    path: '/cheatsheet-library/',
    ctaUnderLead: true,
    title: 'OSCP & CTF Cheatsheets by Topic | ZeroBox',
    description: 'Free OSCP and CTF cheatsheets by topic: recon, web fuzzing, exploitation, privesc, Active Directory, pivoting and file transfers.',
    h1: 'OSCP and CTF cheatsheets by topic',
    body: [
      `<p class="lead">Command cheatsheets for penetration testing labs and OSCP preparation, grouped by phase. Every command is a template you can adapt to your target.</p>`,
      `<div class="hub-grid">${model.topics.map((t) => topicCard(`/cheatsheets/${t.slug}/`, t.name, countLabel(t.items.length, 'command', 'commands'), t.items.map((i) => i.title), t.slug)).join('')}${topicCard('/revshells/', 'Reverse shells', countLabel(model.shellAvailableCount, 'one-liner', 'one-liners'), model.shellLangs.map((l) => l.language), 'revshells')}</div>`,
      `<h2>How to use these cheatsheets in labs and exams</h2>`,
      `<p>Each topic page organizes tested syntax in the order you reach for it during an engagement: start with <a href="/cheatsheets/network/">network reconnaissance</a> to map exposed ports and services, pivot into <a href="/cheatsheets/web/">web application testing</a> or <a href="/cheatsheets/exploitation/">initial exploitation</a> when you identify an attack surface, and keep <a href="/cheatsheets/file-transfer/">file transfers</a> plus the <a href="/revshells/">reverse shell cheat sheet</a> ready the moment code execution lands. Once you hold a shell, move directly into <a href="/cheatsheets/linux-privesc/">Linux privilege escalation</a>, <a href="/cheatsheets/active-directory/">Windows &amp; Active Directory</a>, or <a href="/cheatsheets/pivoting/">tunneling and pivoting</a> for multi-subnet labs.</p>`,
      `<p>All command blocks use consistent placeholders such as <code>{TARGET_IP}</code>, <code>{LHOST}</code>, <code>{LPORT}</code> and <code>{DOMAIN}</code>. On every static topic page you can type your values once into the top bar to substitute them across the page before copying, or open the interactive workspace so ZeroBox injects your active target IP and domain credentials automatically offline. Pair these commands with the <a href="/methodology-guide/">8-phase methodology checklist</a> so enumeration stays repeatable under time pressure, and rehearse full timed sessions using the <a href="/oscp-exam-simulator/">OSCP exam simulator</a> alongside the <a href="/oscp-exam-scoring-and-time-budget/">OSCP scoring and 24-hour time budget guide</a>.</p>`,
      `<h2>Practice tracks and exam tools</h2><div class="chips"><a href="/tj-null-list/">TJ Null OSCP list</a><a href="/oscp-like-machines/">OSCP-like machines</a><a href="/cpts-like-machines/">CPTS-like machines</a><a href="/active-directory-machines/">Active Directory machines</a><a href="/oscp-exam-scoring-and-time-budget/">OSCP scoring &amp; 24h budget</a><a href="/oscp-exam-simulator/">OSCP exam simulator</a><a href="/oscp-points-calculator/">OSCP points calculator</a><a href="/oscp-vs-cpts/">OSCP vs CPTS</a></div>`,
      ctaStrip({ text: 'Prefer an interactive version?', href: '/cheatsheets/', label: 'Open the interactive cheatsheet', secondary: { href: '/tracker/?track=tjnull-oscp', label: 'Open the tracker' } }),
    ].join('\n'),
    crumbs: [['Home', '/'], ['Cheatsheets', '/cheatsheet-library/']],
    ogType: 'website',
    cardFilter: true,
  }),
  0.8,
  cheatLastmod
);

// ===================== Methodology =====================
const methLastmod = maxDateOf(SRC.methodology, TOPIC_REFS_FILE);
for (const ph of model.phases) {
  const p = `/methodology/${ph.slug}/`;
  const ref = PHASE_REFS[ph.slug] || {};
  const body = [
    `<p class="lead">${esc(ph.description)} This phase has ${ph.itemCount} checklist items. Placeholders such as <code>{TARGET_IP}</code> are values for your target.</p>`,
    ...ph.subcategories.map(
      (s) =>
        `<h2>${esc(s.title)}</h2>` +
        s.items
          .map(
            (i) =>
              `<h3>${esc(i.title)}</h3>${i.description ? `<p>${esc(i.description)}</p>` : ''}${(i.commandSnippets || []).map((snippet) => code(snippet)).join('')}`
          )
          .join('')
    ),
    (() => { const hs = techGroups.filter((g) => g.methodologyPhase === ph.slug); return hs.length ? `<h2>Practice this phase</h2><p class="note">Technique hubs that belong to this phase, each with key commands and matching machines.</p><div class="chips">${hs.map((g) => `<a href="/techniques/${g.slug}/">${esc(g.name)} (${g.machines.length})</a>`).join('')}</div>` : ''; })(),
    renderTrackChips(ref.tracks, 'Practice on a track'),
    renderRefList(ref.citations, 'Primary references'),
    `<h2>All phases</h2><ol>${model.phases.map((o) => `<li>${o === ph ? `<strong>${esc(o.shortTitle)}</strong>` : `<a href="/methodology/${o.slug}/">${esc(o.shortTitle)}</a>`}</li>`).join('')}</ol>`,
    ctaStrip({ title: 'Tick items off per machine.', text: 'ZeroBox tracks checklist progress for every target.', href: '/methodology/', label: 'Open the interactive checklist', secondary: { href: ref.trackerHref || '/tracker/', label: 'Open the tracker' } }),
  ].filter(Boolean).join('\n');
  emit(
    'methodology-phase',
    p,
    renderPage({
      path: p,
      noindex: true,
      title: fitTitle(`${ph.title}: Pentest Methodology Checklist | ZeroBox`, `${ph.title} Checklist | ZeroBox`, `${ph.shortTitle} Methodology Checklist | ZeroBox`, ph.title),
      description: `${ph.shortTitle} checklist with ${ph.itemCount} items and copyable commands for CTF and OSCP-style labs. ${ph.subtitle}.`,
      h1: ph.title,
      body,
      crumbs: [['Home', '/'], ['Methodology', '/methodology-guide/'], [ph.shortTitle, p]],
      varsBar: true,
      ld: [
        techArticleLd({
          headline: `${ph.title}: pentest methodology checklist`,
          url: ORIGIN + p,
          description: ph.description,
        }),
      ],
    }),
    0.7,
    methLastmod
  );
}
emit(
  'methodology-hub',
  '/methodology-guide/',
  renderPage({
    path: '/methodology-guide/',
    ctaUnderLead: true,
    title: 'Pentest Methodology and Enumeration Checklist | ZeroBox',
    description: `An ${model.phases.length}-phase pentest methodology and enumeration checklist for OSCP and CTF labs, from host discovery to post-exploitation, with copyable commands.`,
    h1: 'Pentest methodology and enumeration checklist',
    body: [
      `<p class="lead">A phase-by-phase attack lifecycle for CTFs and OSCP-style labs. Work through the phases in order, and branch by service when you find web, file sharing, database or remote access ports.</p>`,
      `<ol class="hub-path">${model.phases.map((ph, n) => phaseCard(`/methodology/${ph.slug}/`, n + 1, ph.shortTitle, ph.subtitle, countLabel(ph.itemCount, 'item', 'items'), ph.subcategories.flatMap((sc) => sc.items.map((i) => i.title)))).join('')}</ol>`,
      `<h2>Practice tracks and exam tools</h2><div class="chips"><a href="/tj-null-list/">TJ Null OSCP list</a><a href="/oscp-like-machines/">OSCP-like machines</a><a href="/cpts-like-machines/">CPTS-like machines</a><a href="/active-directory-machines/">Active Directory machines</a><a href="/techniques/">Pentest techniques</a><a href="/oscp-exam-scoring-and-time-budget/">OSCP scoring &amp; 24h budget</a><a href="/oscp-exam-simulator/">OSCP exam simulator</a><a href="/oscp-points-calculator/">OSCP points calculator</a></div>`,
      renderRefList([['https://csrc.nist.gov/pubs/sp/800/115/final', 'NIST SP 800-115: Technical Guide to Information Security Testing'], ['https://owasp.org/www-project-web-security-testing-guide/', 'OWASP Web Security Testing Guide (WSTG)'], ['https://attack.mitre.org/tactics/TA0043/', 'MITRE ATT&CK Enterprise Tactics']], 'Primary references'),
      ctaStrip({ text: 'Track progress per machine.', href: '/methodology/', label: 'Open the interactive checklist', secondary: { href: '/tracker/?track=tjnull-oscp', label: 'Open the tracker' } }),
    ].join('\n'),
    crumbs: [['Home', '/'], ['Methodology', '/methodology-guide/']],
    ogType: 'website',
  }),
  0.8,
  methLastmod
);

// ===================== Reverse shells =====================
{
  const fill = (s) => String(s || '').replace(/\{ip\}/g, '{LHOST}').replace(/\{port\}/g, '{LPORT}').replace(/\{shell\}/g, '/bin/bash');
  const body = [
    `<p class="lead">${model.shellAvailableCount} reverse shell, bind shell, MSFVenom, HoaxShell and TTY upgrade one-liners across ${model.shellLangs.length} languages and platforms. Replace <code>{LHOST}</code> with your attacker IP and <code>{LPORT}</code> with your listener port, either in the two fields below or by hand, then copy a command and start the listener first.</p>`,
    // Hidden until public/revshells-filter.js (or copy-code.js) shows it; the filter script adds search, language and the count to this same bar.
    `<div class="tf rs-fill" id="rs-fill" role="group" aria-label="Fill in your values" hidden><div class="tf-controls"><div class="tf-field"><label for="rs-lhost">LHOST (your IP)</label><input id="rs-lhost" type="text" autocomplete="off" spellcheck="false" placeholder="{LHOST}" /></div><div class="tf-field"><label for="rs-lport">LPORT (port)</label><input id="rs-lport" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="{LPORT}" /></div></div></div>`,
    `<!--email_off-->`,
    // Each language is a <section class="rs-lang"> and each shell a <div class="rs-item">: public/revshells-filter.js hides them while filtering. Without JS they change nothing.
    // data-label is the short name for the language select. The most common listener (2+ shells) prints once under the heading (data-listener keeps it searchable); a shell with a different listener prints its own.
    ...model.shellLangs.map((l) => {
      const live = l.items.filter((s) => !model.shellUnavailable(s));
      // Hoist the most common listener when two or more shells share it; only shells whose listener differs print their own.
      const tally = new Map();
      live.forEach((s) => s.listener && tally.set(fill(s.listener), (tally.get(fill(s.listener)) || 0) + 1));
      let shared = '';
      let best = 1;
      tally.forEach((n, k) => {
        if (n > best) {
          best = n;
          shared = k;
        }
      });
      const where = (p) => (p === 'Both' ? 'Linux and Windows' : p);
      // A 'Both' shell whose note already names its platforms (e.g. "Linux/Windows/macOS") skips the platform clause so the two never disagree.
      const note = (s) => {
        const named = s.platform === 'Both' && /\b(Linux|Windows|macOS)\b/.test(s.notes || '');
        return `<p class="note">${esc(s.category)} shell${named ? '' : ' for ' + esc(where(s.platform))}${s.notes ? '. ' + esc(s.notes) : ''}</p>`;
      };
      return (
        `<section class="rs-lang" data-lang="${esc(l.anchor)}" data-label="${esc(l.language)}"${shared ? ` data-listener="${esc(shared)}"` : ''}><h2 id="${esc(l.anchor)}">${esc(l.language)} reverse shells</h2>` +
        (shared ? `<div class="rs-listener"><p class="note rs-listener-lbl">Shared listener</p>${code(shared)}</div>` : '') +
        l.items
          .map((s) =>
            model.shellUnavailable(s)
              ? `<div class="rs-item" data-off=""><h3>${esc(s.name)}</h3>${note(s)}<p class="note shell-unavailable"><strong>Unavailable.</strong> No command is listed for this entry.</p></div>`
              : `<div class="rs-item"><h3>${esc(s.name)}</h3>${note(s)}${code(fill(s.command))}${s.listener && fill(s.listener) !== shared ? `<p class="note">Listener:</p>${code(fill(s.listener))}` : ''}</div>`
          )
          .join('') +
        `</section>`
      );
    }),
    `<!--/email_off-->`,
    // After the list (and the bottom pager the filter script adds), so the shells come first.
    ctaStrip({ title: 'Generate with your values filled in.', text: 'The ZeroBox reverse shell generator inserts your LHOST and LPORT into every payload and listener.', href: '/reverse-shell/', label: 'Generate a shell' }),
    `<h2>Practice and references</h2><ul>${REVSHELLS_REFS.links.map(([h, l]) => `<li><a href="${esc(h)}">${esc(l)}</a></li>`).join('')}${REVSHELLS_REFS.citations.map(([h, l]) => `<li><a href="${esc(h)}" rel="noopener">${esc(l)}</a></li>`).join('')}</ul>`,
    coffeeNote(),
  ].join('\n');
  emit(
    'revshells',
    '/revshells/',
    renderPage({
      path: '/revshells/',
      title: `Reverse Shell Cheat Sheet: ${model.shellAvailableCount} Copy-Paste One-Liners`,
      description: `Free reverse shell cheat sheet: ${model.shellAvailableCount} copy-paste one-liners for Bash, Python, PHP, Netcat, PowerShell and Java, plus bind shells and TTY upgrades.`,
      h1: 'Reverse shell cheat sheet: one-liners by language',
      body,
      crumbs: [['Home', '/'], ['Reverse shells', '/revshells/']],
      ld: [{ '@context': 'https://schema.org', '@type': 'TechArticle', headline: 'Reverse shell cheat sheet', url: ORIGIN + '/revshells/', inLanguage: 'en' }],
      shellFilter: true,
    }),
    0.9,
    maxDateOf(SRC.revshells, TOPIC_REFS_FILE)
  );
}

// ===================== Pentest methodology notes =====================
// Source: scripts/content/methodology-notes.json (generator input only, never bundled into the app).
const NOTES_HUB = '/pentest-notes/';
const LEGACY_NOTES_HUB = '/cpts-notes/';
{
  const byTitle = new Map(model.notes.map((n) => [n.title.toLowerCase(), n]));
  const mdToHtml = (md) => {
    const lines = md.split('\n');
    const out = [];
    let fence = null;
    let list = null;
    const closeList = () => {
      if (list) {
        out.push(`</${list}>`);
        list = null;
      }
    };
    const cells = (l) => l.replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
    const isSep = (l) => l.includes('|') && /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?$/.test(l);
    const inl = (s) =>
      inline(s).replace(/\[\[([^\]]+)\]\]/g, (_, t) => {
        const n = byTitle.get(t.toLowerCase().replace(/&amp;/g, '&')) || byTitle.get(t.toLowerCase());
        return n ? `<a href="${NOTES_HUB}${n.slug}/">${t}</a>` : t;
      });
    for (let i = 0; i < lines.length; i++) {
      const raw = lines[i];
      if (fence !== null) {
        if (raw.trim().startsWith('```')) {
          out.push(`<pre class="wrap"><code>${esc(fence.join('\n'))}</code></pre>`);
          fence = null;
        } else fence.push(raw);
        continue;
      }
      if (raw.trim().startsWith('```')) {
        closeList();
        fence = [];
        continue;
      }
      const line = raw.trim();
      if (!line) {
        closeList();
        continue;
      }
      if (line.startsWith('|') && i + 1 < lines.length && isSep(lines[i + 1].trim())) {
        closeList();
        const head = cells(line);
        const rows = [];
        i++; // separator row
        while (i + 1 < lines.length && lines[i + 1].trim().startsWith('|')) rows.push(cells(lines[++i].trim()));
        const tr = (r, tag) => `<tr>${head.map((_, k) => `<${tag}>${inl(r[k] || '')}</${tag}>`).join('')}</tr>`;
        out.push(
          `<div class="tbl-scroll"><table><thead>${tr(head, 'th')}</thead><tbody>${rows.map((r) => tr(r, 'td')).join('')}</tbody></table></div>`
        );
        continue;
      }
      const h = /^(#{1,4})\s+(.*)$/.exec(line);
      if (h) {
        closeList();
        if (h[1].length > 1) {
          // A heading straight after another heading (a parent with no text of its own) is dropped, so no empty section is left behind.
          if (out.length && /^<h2>/.test(out[out.length - 1])) out.pop();
          out.push(`<h2>${esc(h[2])}</h2>`);
        }
        continue;
      }
      if (line.startsWith('>')) {
        closeList();
        const t = line.replace(/^>\s?/, '').replace(/^\[!\w+\]\s*/, '');
        if (t) out.push(`<p class="note">${inl(t)}</p>`);
        continue;
      }
      const li = /^([-*]|\d+\.)\s+(.*)$/.exec(line);
      if (li) {
        const kind = /\d/.test(li[1]) ? 'ol' : 'ul';
        if (list !== kind) {
          closeList();
          const n = kind === 'ol' ? parseInt(li[1], 10) : 1;
          out.push(n > 1 ? `<ol start="${n}">` : `<${kind}>`);
          list = kind;
        }
        out.push(`<li>${inl(li[2])}</li>`);
        continue;
      }
      closeList();
      out.push(`<p>${inl(line)}</p>`);
    }
    closeList();
    return out.join('\n');
  };
  for (const n of model.notes) {
    const p = `${NOTES_HUB}${n.slug}/`;
    const name = n.title.replace(/^\d+\.\s*/, '');
    const ref = NOTE_REFS[n.slug] || {};
    const techChips = (ref.techniques || []).length
      ? `<h2>Related techniques and cheatsheets</h2><div class="chips">${ref.techniques.map(([h, l]) => `<a href="${esc(h)}">${esc(l)}</a>`).join('')}${(ref.cheatsheets || []).map(([h, l]) => `<a href="${esc(h)}">${esc(l)}</a>`).join('')}</div>`
      : '';
    const body = [
      `<p class="lead">${esc(n.enSummary || n.summary)}</p>`,
      n.tools && n.tools.length ? `<p>${n.tools.map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</p>` : '',
      mdToHtml(n.rawMarkdown),
      techChips,
      renderTrackChips(ref.tracks, 'Practice on a track'),
      renderRefList(ref.citations, 'Primary references'),
      `<h2>More pentest methodology notes</h2><ul>${model.notes.filter((o) => o !== n).map((o) => `<li><a href="${NOTES_HUB}${o.slug}/">${esc(o.title)}</a></li>`).join('')}</ul>`,
      ctaStrip({ text: 'Tick these steps off per machine in the checklist, or keep your own notes in a private vault in your browser.', href: '/methodology/', label: 'Open the interactive checklist', secondary: { href: ref.trackerHref || '/notes/', label: ref.trackerHref ? 'Practice on a track' : 'Open your notes' } }),
    ].filter(Boolean).join('\n');
    emit(
      'pentest-note',
      p,
      renderPage({
        path: p,
        noindex: !KEEP_INDEXED_NOTES.has(n.slug),
        ctaUnderLead: true,
        title: fitTitle(
          `${name}: Pentest Methodology Notes | ZeroBox`,
          `${name}: Pentest Notes | ZeroBox`,
          `${name} | ZeroBox`,
          name
        ),
        description: n.metaSummary || n.enSummary || n.summary,
        h1: name,
        body,
        crumbs: [['Home', '/'], ['Pentest notes', NOTES_HUB], [name, p]],
        ld: [
          techArticleLd({
            headline: `Pentest methodology notes: ${name}`,
            url: ORIGIN + p,
            description: n.metaSummary || n.enSummary || n.summary,
            about: (n.tools || []).slice(0, 6),
          }),
        ],
      }),
      0.6,
      maxDateOf(SRC.notes, TOPIC_REFS_FILE)
    );
  }
  emit(
    'pentest-hub',
    NOTES_HUB,
    renderPage({
      path: NOTES_HUB,
      ctaUnderLead: true,
      title: 'Pentest Methodology Notes with Commands | ZeroBox',
      description: `${model.notes.length} short pentest methodology notes with commands: recon, web exploitation, privilege escalation, Active Directory, Kerberos, pivoting and shells.`,
      h1: 'Pentest methodology notes',
      body: [
        `<p class="lead">Short, general methodology notes with the commands you reach for while practicing on lab machines. Use these alongside the <a href="/cheatsheet-library/">OSCP &amp; CTF cheatsheet library</a>, the <a href="/methodology-guide/">8-phase methodology checklist</a>, and the <a href="/techniques/">21 pentest technique hubs</a>.</p>`,
        `<div class="grid">${model.notes.map((n) => card(`${NOTES_HUB}${n.slug}/`, n.title, n.enSummary || n.summary)).join('')}</div>`,
        `<h2>Command cheatsheets by topic</h2><div class="chips">${model.topics.map((t) => `<a href="/cheatsheets/${t.slug}/">${esc(t.name)}</a>`).join('')}<a href="/revshells/">Reverse shells</a></div>`,
        `<h2>Practice tracks and exam tools</h2><div class="chips"><a href="/tj-null-list/">TJ Null OSCP list</a><a href="/oscp-like-machines/">OSCP-like machines</a><a href="/cpts-like-machines/">CPTS-like machines</a><a href="/active-directory-machines/">Active Directory machines</a><a href="/techniques/">Pentest techniques</a><a href="/oscp-exam-scoring-and-time-budget/">OSCP scoring &amp; 24h budget</a><a href="/oscp-exam-simulator/">OSCP exam simulator</a></div>`,
        ctaStrip({ text: 'Tick these steps off per machine in the checklist, or keep your own notes in a private vault in your browser.', href: '/methodology/', label: 'Open the interactive checklist', secondary: { href: '/notes/', label: 'Open your notes' } }),
      ].join('\n'),
      crumbs: [['Home', '/'], ['Pentest notes', NOTES_HUB]],
      ogType: 'website',
    }),
    0.7,
    maxDateOf(SRC.notes, TOPIC_REFS_FILE)
  );

  // Old URLs keep working: GitHub Pages has no server redirects, so each gets a static stub pointing to the indexable hub.
  writeRedirectStub(LEGACY_NOTES_HUB, NOTES_HUB);
  for (const n of model.notes) writeRedirectStub(`${LEGACY_NOTES_HUB}${n.slug}/`, NOTES_HUB);
  // /cpts-manual/ redirects to the indexable /pentest-notes/ hub (not noindex /notes/) to match Cloudflare 301.
  writeRedirectStub('/cpts-manual/', NOTES_HUB);
  // Hubs that no longer meet CERT_MIN / TECH_MIN would 404 once indexed; cert hubs point at /machines/, technique hubs at /techniques/.
  for (const cert of new Set([...Object.keys(certCountsAll), 'HTB-Starting-Point'])) { // Starting Point was indexed earlier, so always stub it
    if (certHubs.some((h) => h.cert === cert)) continue;
    writeRedirectStub(`/${CERT_SLUG[cert] || (slugify(cert) + '-like-machines')}/`, '/machines/');
  }
  for (const g of TECH.GROUPS) if (!techGroups.some((o) => o.slug === g.slug)) writeRedirectStub(`/techniques/${g.slug}/`, '/techniques/');
}

// ===================== Certification + technique hubs =====================
const hubWords = { cert: [], tech: [] };
const wc = (html) => html.replace(/<(script|style)[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
const diffId = (d) => slugify(d);
// Body copy spells the platforms out; titles and descriptions keep the short form from platLabel.
const PLAT_LONG = { HTB: 'Hack The Box', THM: 'TryHackMe', PG: 'Proving Grounds', VulnHub: 'VulnHub' };
const platLabelLong = (list) => [...new Set(list.map((m) => PLAT_LONG[m.platform] || m.platform))].sort().join(' and ');
const platLabel = (list) => [...new Set(list.map((m) => m.platform))].sort().join(' & ');
const osCounts = (list) => {
  const c = {};
  for (const m of list) c[m.os] = (c[m.os] || 0) + 1;
  return Object.entries(c).sort((a, b) => b[1] - a[1]);
};
const nameCell = (m) => {
  const link = m.hasPage && !isNoindexMachine(m)
    ? `<a href="${mUrl(m)}">${esc(m.name)}</a>`
    : SAFE_ROOM.test(m.roomUrl || '')
      ? `<a href="${esc(m.roomUrl)}" rel="${ROOM_REL}"${hubTitle(m)}>${esc(m.name)}</a>`
      : esc(m.name);
  return m.hasIppsec ? `${link} <span class="tag" title="IppSec video walkthrough available">IppSec</span>` : link;
};
const orderMachines = (list) =>
  [...list].sort((a, b) => DIFF_ORDER.indexOf(a.difficulty) - DIFF_ORDER.indexOf(b.difficulty) || (b.hasPage ? 1 : 0) - (a.hasPage ? 1 : 0) || a.name.localeCompare(b.name));

// Machine tables grouped by difficulty, owner-solved first inside each group. Returns { html, ordered }.
// Tags cell of a list row. On a technique hub (g given) the tags that put the machine on the hub come first, and a machine that is
// there only through MACHINE_OVERRIDES is marked "Editor-mapped"; elsewhere the cleaned tags in catalog order.
const isEditorOnly = (g, m) => TECH.overrideSlugs(m).includes(g.slug) && !(m.tags || []).some((t) => TECH.matchesTag(g, t));
function rowTags(m, g) {
  const cleaned = shownTags(m);
  if (!g) return tagsCell(cleaned);
  const hits = cleaned.filter((e) => e.raws.some((t) => TECH.matchesTag(g, t)));
  const items = [...(isEditorOnly(g, m) ? ['<span class="mapped">Editor-mapped</span>'] : []), ...hits.map(tagLink), ...cleaned.filter((e) => !hits.includes(e)).map(tagLink)];
  return items.length ? items.slice(0, Math.max(4, hits.length + 1)).join(', ') : NO_TAGS;
}
// Mobile chips in the same order as the wide Tags cell: on a technique page, the tags matching it come first.
const chipTags = (m, g) => { const c = shownTags(m); if (!g) return c; const hits = c.filter((e) => e.raws.some((t) => TECH.matchesTag(g, t))); return [...hits, ...c.filter((e) => !hits.includes(e))]; };
function machineSections(list, g, filterable = false) {
  const ordered = orderMachines(list);
  const diffs = DIFF_ORDER.filter((d) => ordered.some((m) => m.difficulty === d));
  const jump = `<div class="chips">${diffs.map((d) => `<a href="#${diffId(d)}">${diffDot(d)}${esc(d)} (${ordered.filter((m) => m.difficulty === d).length})</a>`).join('')}</div>`;
  const tables = diffs
    .map((d) => {
      const rows = ordered.filter((m) => m.difficulty === d);
      return (
        `<h3 id="${diffId(d)}">${diffDot(d)}${esc(d)} (${rows.length})</h3>` +
        `<table class="list"><thead><tr><th>Machine</th><th>Platform</th><th>OS</th><th${filterable ? '' : ' class="hide-sm"'}>Tags</th></tr></thead><tbody>` +
        rows
          .map((m) => `<tr${filterable ? rowData(m) : ''}><td>${nameCell(m)}${filterable ? '' : tagChipsSm(chipTags(m, g))}</td><td>${esc(m.platform)}</td><td>${esc(m.os)}</td><td${filterable ? '' : ' class="hide-sm"'}>${rowTags(m, g)}</td></tr>`)
          .join('') +
        `</tbody></table>`
      );
    })
    .join('\n');
  return { jump, tables, ordered };
}
function itemListLd(name, url, ordered) {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name,
    url: ORIGIN + url,
    numberOfItems: ordered.length,
    itemListElement: ordered.slice(0, 100).map((m, i) => {
      const u = m.hasPage && !isNoindexMachine(m) ? ORIGIN + mUrl(m) : SAFE_ROOM.test(m.roomUrl || '') ? m.roomUrl : undefined;
      return { '@type': 'ListItem', position: i + 1, name: m.name, ...(u ? { url: u } : {}) };
    }),
  };
}
// Four short figures for a machine list: how many boxes, how many platforms, and the two biggest operating systems.
const machineStats = (list) => {
  const platforms = new Set(list.map((m) => m.platform)).size;
  return [[list.length.toLocaleString('en-US'), list.length === 1 ? 'machine' : 'machines'], [platforms, platforms === 1 ? 'platform' : 'platforms'], ...osCounts(list).slice(0, 2).map(([o, n]) => [n, o])];
};
const osLine = (list) => osCounts(list).map(([o, n]) => `${n} ${o}`).join(', ');
const hubLastmod = maxDateOf(SRC.machines, TOPIC_REFS_FILE);
const techLastmod = maxDateOf(SRC.machines, 'scripts/lib/techniques.cjs', TOPIC_REFS_FILE);

// ---- Certification hubs ----
const CERT_INFO = {
  OSCP: {
    what: 'OSCP, the Offensive Security Certified Professional, is OffSec\'s hands-on penetration testing certification. The exam is a proctored practical of roughly 24 hours in which you compromise standalone machines and an Active Directory environment, followed by a written report.',
    why: 'Good preparation means practicing the same loop on many different targets: enumerate carefully, find a foothold, escalate, and document each step. Boxes with public exploits that need small edits, web footholds and classic Linux and Windows privilege escalation map closely to what the exam rewards.',
    pacing: 'Alternate easy Linux, easy Windows, and medium domain boxes rather than finishing every standalone before touching Active Directory; cap dead ends at 90 minutes during timed rehearsals.',
    pitfall: 'Avoid leaning on Metasploit automation or skipping proof screenshots while practicing, because exam day restricts Metasploit use and expects clean evidence for every flag.',
  },
  CRTO: {
    what: 'CRTO, the Certified Red Team Operator from Zero-Point Security, tests red team tradecraft rather than single box exploitation. The exam is practical and centres on operating a command and control framework against an Active Directory environment, including lateral movement and evasion.',
    why: 'The Windows and Active Directory boxes here let you rehearse the underlying skills the course builds on: domain enumeration, credential abuse, delegation, Kerberos attacks and moving between hosts. Treat them as a way to understand the attacks before running them through a C2 framework.',
    pacing: 'Work through foundational domain boxes first to verify your Kerberos and ACL enumeration workflow, then chain multi-step delegation and trust scenarios without noisy port scans.',
    pitfall: 'Do not stop once you dump a single hash—practice mapping every reusable token, group membership, and MSSQL or WinRM pivot path across hosts the way a C2 operator must.',
  },
  CPTS: {
    what: 'CPTS, the Certified Penetration Testing Specialist from Hack The Box, is a practical certification built around a multi-day exam in which you assess a realistic network and deliver a professional report. It covers enumeration, web attacks, Active Directory, pivoting and reporting.',
    why: 'The machines below cover the breadth that the exam expects: web application flaws, service enumeration, Windows and Linux escalation, Active Directory and tunnelling. Because CPTS rewards thorough notes and clean reporting, use each box to practice documenting evidence as you go.',
    pacing: 'Mix web-heavy Linux boxes with Windows domain controllers and multi-hop pivoting labs so you can sustain deep enumeration across a 10-day engagement without losing track of findings.',
    pitfall: 'Leaving documentation until after root is the fastest way to struggle on CPTS; log every misconfiguration, affected endpoint, and remediation note per host while the shell is open.',
  },
  'IppSec-CPTS': {
    what: 'The Unofficial IppSec CPTS Preparation Track is the community-famous list of Hack The Box machines that align with the Certified Penetration Testing Specialist syllabus and have a full IppSec video walkthrough. It bridges the gap between guided academy modules and unguided black-box network assessments.',
    why: 'Working through these boxes lets you attempt each target blind and then compare your enumeration, foothold and privilege escalation workflow directly against IppSec\'s methodology. Use the video walkthroughs after solving—or when genuinely stuck—to learn faster command-line habits and deeper post-exploitation checks.',
    pacing: 'Attempt each target unaided for at least an hour and record every dead end before opening the corresponding video, then note which enumeration flag or tool surfaced the vector.',
    pitfall: 'Watching walkthroughs before enumerating turns active recall into passive viewing; always reproduce the exact chain from scratch after reviewing a section you missed.',
  },
  OSEP: {
    what: 'OSEP, the Offensive Security Experienced Penetration Tester (PEN-300), is OffSec\'s advanced certification focused on bypassing network defences, antivirus and endpoint detection while compromising multi-layered enterprise environments and Active Directory trusts.',
    why: 'These harder Hack The Box machines train the multi-step chains that OSEP demands: custom payload delivery, Linux and Windows lateral movement, MSSQL and Active Directory delegation abuse, and pivoting across segmented networks where standard public exploits fail out of the box.',
    pacing: 'Budget longer multi-hour sessions for Hard and Insane boxes so you can read decompiled binaries, adapt C# or PowerShell loaders, and build stable SOCKS or Ligolo-ng tunnels.',
    pitfall: 'Relying on stock public binaries or single-command scripts breaks quickly in PEN-300 environments; verify every payload and tunnel route manually and keep reusable templates.',
  },
  OSWE: {
    what: 'OSWE, the Offensive Security Web Expert (WEB-300), is a white-box and grey-box web application security certification. The 48-hour practical exam requires reading source code to chain authentication bypasses, SQL injection, deserialization and server-side flaws into remote code execution.',
    why: 'The web-heavy Hack The Box targets listed here focus on multi-step application logic flaws, source code recovery, SSTI, deserialization, SSRF and polyglot file uploads. Practice scripting your exploit chain from unauthenticated request to shell so you are ready for OSWE exam requirements.',
    pacing: 'Spend most of your session auditing routes, auth middleware, and database queries rather than brute-forcing directories, then consolidate every manual request into one Python script.',
    pitfall: 'Stopping at a manual Burp Repeater proof-of-concept misses half of WEB-300 readiness; always verify your exploit runs end-to-end cleanly with a single non-interactive command.',
  },
  CWEE: {
    what: 'CWEE, the Certified Web Exploitation Expert from Hack The Box, is an advanced web security certification that tests deep exploitation of modern web stacks, APIs, authentication protocols and white-box source review under realistic enterprise constraints.',
    why: 'These machines emphasize complex web attack surfaces including OAuth and JWT abuse, GraphQL and REST API vulnerabilities, prototype pollution, server-side template injection and chained XSS-to-RCE paths. Use them to sharpen both black-box fuzzing and source-assisted vulnerability discovery.',
    pacing: 'Progress from Medium web apps into Hard and Insane multi-service stacks, inspecting client-side bundles, API schemas, and session token handling before testing individual payloads.',
    pitfall: 'Treating modern web targets like legacy single-parameter SQLi labs wastes hours; map cross-service trust boundaries, reverse proxies, and background workers before chaining flaws.',
  },
  'Active-Directory': {
    what: 'The HTB Active Directory Track groups Windows domain controllers and joined workstations on Hack The Box that train full domain compromise from external enumeration or a low-privilege foothold all the way to Domain Admin and forest trust abuse.',
    why: 'Mastering BloodHound collection, Kerberoasting, AS-REP roasting, ADCS certificate templates, RBCD, Constrained Delegation, GPO abuse and NTLM relay on standalone domain boxes builds the exact muscle memory required for OSCP, CPTS, CRTO and enterprise internal pentests.',
    pacing: 'Clear Easy and Medium domain controllers first to lock in DNS, SMB, LDAP, and Kerberos basics, then step up to Hard boxes covering ADCS templates, delegation, and forest trusts.',
    pitfall: 'Ignoring clock skew, /etc/hosts hostname resolution, or DNS naming causes silent Kerberos failures; validate Kerberos tickets and BloodHound edges systematically on every box.',
  },
  'HTB-Starting-Point': {
    what: 'HTB Starting Point is the guided beginner track on Hack The Box, organised into tiers that introduce core services, simple web flaws and first privilege escalations. It is not a certification, but it is the usual entry route before OSCP or CPTS style preparation.',
    why: 'These machines are short and forgiving, so they are ideal for building the habit of scanning, enumerating each service and writing down what you learn. Finish a tier, then repeat the box without the guide to check that the process has stuck.',
    pacing: 'Move sequentially from Tier 0 through Tier 2, saving clean Nmap output and reusable notes for FTP, SMB, Redis, SQL, and basic web misconfigurations before entering Easy retired boxes.',
    pitfall: 'Clicking straight through the official writeup without running commands yourself builds false confidence; re-run each finished box blind a few days later to verify retention.',
  },
};
// One sentence under the intro that links the long-form guides relevant to a certification (empty when none exist).
function guideNote(cert) {
  const links = (CERT_GUIDES[cert] || []).filter((p) => guideByPath.has(p)).map((p) => `<a href="${p}">${esc(GUIDE_LABEL[p])}</a>`);
  if (!links.length) return '';
  const list = links.length > 1 ? `${links.slice(0, -1).join(', ')} and ${links[links.length - 1]}` : links[0];
  return `<p>Read next: ${list}.</p>`;
}
// Technique coverage on a certification list, linking to the indexable /techniques/ hub instead of noindexed subpages.
function certTechniques(hub) {
  const rows = techGroups
    .map((g) => [g, hub.machines.filter((m) => TECH.matchesMachine(g, m)).length])
    .filter((e) => e[1] > 0)
    .sort((a, b) => b[1] - a[1] || a[0].name.localeCompare(b[0].name));
  if (!rows.length) return '';
  return `<h2>Techniques on the ${esc(hub.name)} list</h2><p class="note">How many of the ${hub.machines.length} machines on this list match each technique, by their catalog tags (a machine can match several). Browse commands and drill by skill in the <a href="/techniques/">pentest techniques hub</a>.</p><p>${rows.map(([g, n]) => `<span class="tag">${esc(g.name)} (${n})</span>`).join(' ')}</p>`;
}
// One contextual sentence that links the exam hubs a certification list naturally leads to (empty when none applies).
function certNext(cert) {
  if (cert === 'HTB-Starting-Point') return '<p>When the tiers feel easy, move on to the <a href="/oscp-like-machines/">OSCP-like machines</a> list, or read the <a href="/cpts-exam-guide/">HTB CPTS exam guide</a> to see what that exam asks for.</p>';
  if (cert === 'OSCP') return '<p>Also weighing the Hack The Box exam? Read <a href="/oscp-vs-cpts/">OSCP vs CPTS</a>, check your score in the <a href="/oscp-points-calculator/">OSCP points calculator</a>, or see the <a href="/cpts-exam-guide/">HTB CPTS exam guide</a>.</p>';
  if (cert === 'CPTS') return '<p>Practicing for both exams? Compare <a href="/oscp-vs-cpts/">OSCP vs CPTS</a> or browse the <a href="/oscp-like-machines/">OSCP-like machines</a> list alongside this one.</p>';
  return '';
}
// The CPTS list and the IppSec track overlap heavily: say how, and list the machines only the CPTS list has.
function certOverlap(hub) {
  const cpts = certHubs.find((h) => h.cert === 'CPTS');
  const ipp = certHubs.find((h) => h.cert === 'IppSec-CPTS');
  if (!cpts || !ipp || (hub !== cpts && hub !== ipp)) return '';
  const both = cpts.machines.filter((m) => ipp.machines.includes(m));
  if (hub === ipp) {
    return `<h2>How this differs from the CPTS list</h2><p>${both.length} of the ${ipp.machines.length} machines here are also tagged CPTS in the catalog. The <a href="/cpts-like-machines/">CPTS-like machines</a> list holds ${cpts.machines.length}, so it adds ${cpts.machines.length - both.length} that are not on the IppSec track. This page keeps only the Hack The Box boxes that have an IppSec video walkthrough.</p>`;
  }
  const extra = orderMachines(cpts.machines.filter((m) => !ipp.machines.includes(m)));
  return `<h2>On the CPTS list but not on the IppSec track</h2><p>${both.length} of these ${cpts.machines.length} machines also appear on the <a href="/ippsec-cpts-machines/">Unofficial IppSec CPTS track</a>. The other ${extra.length} are listed here only.</p><ul>${extra.map((m) => `<li>${nameCell(m)} (${esc(m.platform)} ${esc(m.os)} ${esc(m.difficulty)})</li>`).join('')}</ul>`;
}
for (const hub of certHubs) {
  const { cert, name, machines } = hub;
  const p = `/${hub.slug}/`;
  const info = CERT_INFO[cert] || {
    what: `${name} is a certification path covered by the machines listed on this page.`,
    why: 'Working through varied boxes builds the enumeration and exploitation habits that practical exams reward.',
    pacing: 'Work from the easiest tier upward and time-box stuck attempts before checking hints.',
    pitfall: 'Document each foothold and escalation step while active so your notes stay reusable.',
  };
  const trackId = Object.keys(TRACK_TO_CERT).find((t) => TRACK_TO_CERT[t] === cert);
  const isTrack = cert === 'HTB-Starting-Point' || cert === 'IppSec-CPTS' || cert === 'Active-Directory';
  const label = isTrack ? `${name} Machines` : `${name}-Like Machines`;
  const plats = platLabel(machines);
  const written = machines.filter((m) => m.hasPage && !isNoindexMachine(m));
  const ippsecCount = machines.filter((m) => m.hasIppsec).length;
  const { jump, tables, ordered } = machineSections(machines, undefined, true);
  const intro = [
    `<p class="lead">${esc(info.what)}</p>`,
    statRow(machineStats(machines), `${name} list at a glance`),
  ].join('\n');
  const writtenNote = written.length
    ? `${written.length === 1 ? 'One target here has' : `${written.length} targets here have`} a full on-site writeup (${written.map((m) => `<a href="${mUrl(m)}">${esc(m.name)}</a>`).join(' and ')}); every other row opens its official platform room.`
    : 'Every row links directly to its official platform room so you can launch the box while logging notes offline.';
  const listNotes = [
    `<p>The ${machines.length} machines on this page are tagged ${esc(name)} in the ZeroBox catalog and come from ${esc(platLabelLong(machines))}${ippsecCount ? ` (${ippsecCount} with IppSec video walkthroughs)` : ''}. By operating system that is ${esc(osLine(machines))}.</p>`,
    `<details class="intro-more"><summary>How to work through this list</summary><ul>` +
      `<li>${esc(info.why)}</li>` +
      `<li>${esc(info.pacing)}</li>` +
      `<li>${esc(info.pitfall)}</li>` +
      `<li>${writtenNote}</li>` +
      `</ul></details>`,
  ].join('\n');
  const introWords = wc(intro + '\n' + listNotes);
  if (introWords < 150 || introWords > 250) console.warn(`cert intro ${cert}: ${introWords} words (target 150-250)`);
  const certRef = CERT_REFS[cert] || {};
  const certCtaHref = trackId ? `/tracker/?track=${trackId}` : (certRef.ctaHref || '/tracker/');
  const body = [
    intro,
    ctaStrip({ text: 'Track this list in ZeroBox, free: a Kanban board, notes and checklists for every box, offline in your browser.', href: certCtaHref, label: 'Open the tracker' }),
    `<div class="diff-jump"><span class="diff-jump-label">Jump to difficulty</span>${jump}</div>`,
    `<h2>${esc(name)} machine list by difficulty</h2>`,
    tables,
    `<h2>How to use this ${esc(name)} list</h2>`,
    listNotes,
    guideNote(cert),
    certNext(cert),
    certTechniques(hub),
    certOverlap(hub),
    renderRefList(certRef.citations, 'Official references'),
    `<p class="note">Machines belong to ${esc(plats.replace(/\bHTB\b/g, 'Hack The Box').replace(/\bTHM\b/g, 'TryHackMe'))}. ZeroBox is not affiliated with the platforms or certification bodies named here.</p>`,
  ].filter(Boolean).join('\n');
  hubWords.cert.push([cert, wc(body)]);
  hub.url = p;
  hub.title = fitTitle(...(cert === 'OSCP' ? [`${label}: Free List of ${machines.length} ${plats.replace('Hack The Box', 'HTB').replace('TryHackMe', 'THM')} Boxes (${new Date().getFullYear()})`] : []), `${label} List: ${machines.length} ${plats} Boxes by Difficulty | ZeroBox`, `${label}: ${machines.length} ${plats} Boxes | ZeroBox`, `${label}: ${machines.length} Boxes | ZeroBox`);
  emit(
    'cert-hub',
    p,
    renderPage({
      path: p,
      ctaUnderLead: true,
      noindex: hub.noindex,
      title: hub.title,
      description: cert === 'OSCP' ? `Free list of ${machines.length} OSCP-like ${plats.replace('Hack The Box', 'HTB').replace('TryHackMe', 'THM')} machines, sorted ${ordered[0].difficulty} to ${ordered[ordered.length - 1].difficulty} with OS, platform and technique tags. Filter it, then track progress offline.` : `${machines.length} ${plats} machines ${isTrack ? `on the ${name} track` : `for ${name} preparation`}, ${ordered[0].difficulty === ordered[ordered.length - 1].difficulty ? `all ${ordered[0].difficulty}` : `grouped from ${ordered[0].difficulty} to ${ordered[ordered.length - 1].difficulty}`} with OS, platform and technique tags. Free list with links.`,
      h1: `${label}: ${machines.length} boxes by difficulty`,
      body,
      crumbs: [['Home', '/'], ['Machines', '/machines/'], [label, p]],
      ogType: 'website',
      tableFilter: true,
      localProgress: true,
      ld: [itemListLd(`${label} list`, p, ordered)],
    }),
    0.8,
    hubLastmod
  );
}

// ---- Technique hubs ----
const cheatItemById = new Map(model.topics.flatMap((t) => t.items.map((i) => [i.id, i])));
const phaseBySlug = new Map(model.phases.map((ph) => [ph.slug, ph]));
const topicBySlug = new Map(model.topics.map((t) => [t.slug, t]));
// "Related guides" line on a technique page: guides of the two certifications most of its machines carry.
function techGuideLine(g) {
  const n = {};
  for (const m of g.machines) for (const c of m.certifications || []) if (CERT_GUIDES[c]) n[c] = (n[c] || 0) + 1;
  const top = Object.keys(n).sort((a, b) => n[b] - n[a] || a.localeCompare(b)).slice(0, 2);
  const links = guideLinks(top, 4);
  return links.length ? `<p class="note">Related guides: ${links.join(', ')}.</p>` : '';
}
// One sentence on what a technique hub's listing is based on: the group's real matchTags (strings as is, patterns described).
function matchBasis(g, hasEditorRows) {
  const words = [];
  const exact = [];
  const text = [];
  const seen = new Set();
  for (const t of g.matchTags) {
    if (t instanceof RegExp) {
      const w = /^\(\^\| \)\(?(.+?)\)?\( \|\$\)$/.exec(t.source);
      (w ? words : text).push(...(w ? w[1].split('|') : [t.source]));
    } else if (!seen.has(normTag(t))) {
      seen.add(normTag(t));
      exact.push(t);
    }
  }
  const orList = (a) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} or ${a[a.length - 1]}` : a[0]);
  const extra = [...(words.length ? [`contains the word ${orList([...new Set(words)])}`] : []), ...(text.length ? [`contains the text ${orList([...new Set(text)])}`] : [])];
  return `Listed when a machine has a catalog tag that is one of: ${exact.join(', ')}${extra.length ? `; or a tag that ${extra.join(' or ')}` : ''}. Capital letters, hyphens and underscores are ignored, and the tags that matched come first in each row.${hasEditorRows ? ' "Editor-mapped" marks machines assigned to this topic by hand because none of their tags match.' : ''}`;
}
// Per-hub facts from the catalog: platform split, practice lists it appears on, tags that travel with it, and the solved machines with pages.
function techGlance(g) {
  const items = [];
  const plat = {};
  for (const m of g.machines) plat[m.platform] = (plat[m.platform] || 0) + 1;
  items.push(`<li>By platform: ${Object.entries(plat).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${n} ${esc(PLATFORM_NAME[k] || k)}`).join(', ')}.</li>`);
  const lists = certHubs.map((h) => [h, h.machines.filter((m) => g.machines.includes(m)).length]).filter((e) => e[1] > 0).sort((a, b) => b[1] - a[1]);
  if (lists.length) items.push(`<li>On these practice lists: ${lists.slice(0, 6).map(([h, n]) => `<a href="/${h.slug}/">${esc(h.name)}</a> (${n})`).join(', ')}.</li>`);
  const counts = new Map();
  for (const m of g.machines) {
    const seen = new Set();
    for (const e of shownTags(m)) {
      const k = tagKey(e.label);
      if (seen.has(k) || e.raws.some((t) => TECH.matchesTag(g, t))) continue;
      seen.add(k);
      counts.set(k, { e, n: (counts.get(k) ? counts.get(k).n : 0) + 1 });
    }
  }
  const top = [...counts.values()].filter((c) => c.n >= 2).sort((a, b) => b.n - a.n || a.e.label.localeCompare(b.e.label)).slice(0, 6);
  if (top.length) items.push(`<li>Tags that most often appear alongside it: ${top.map((c) => `${tagLink(c.e)} (${c.n})`).join(', ')}.</li>`);
  const solvedList = orderMachines(g.machines.filter((m) => m.hasPage && !isNoindexMachine(m))).slice(0, 8);
  if (solvedList.length) items.push(`<li>Solved by me, with a writeup here: ${solvedList.map((m) => `<a href="${mUrl(m)}">${esc(m.name)}</a> (${esc(m.os)} ${esc(m.difficulty)})`).join(', ')}.</li>`);
  return `<h2>${esc(g.name)} at a glance</h2><ul>${items.join('')}</ul>`;
}
for (const g of techGroups) {
  const p = `/techniques/${g.slug}/`;
  const { jump, tables, ordered } = machineSections(g.machines, g);
  const solved = g.machines.filter((m) => m.hasPage);
  const items = [...(g.commandIds || []).map((id) => cheatItemById.get(id)).filter(Boolean), ...(g.localCommands || [])];
  const phase = g.methodologyPhase && phaseBySlug.get(g.methodologyPhase);
  const topics = (g.cheatsheetTopics || []).map((s) => topicBySlug.get(s)).filter(Boolean);
  const shared = (o) => o.machines.filter((m) => g.machines.includes(m)).length;
  const relSlugs = (g.related || []).filter((s) => techGroups.some((o) => o.slug === s));
  const relOthers = techGroups
    .filter((o) => o !== g && !relSlugs.includes(o.slug))
    .map((o) => [o, shared(o)])
    .filter((e) => e[1] > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, Math.max(0, 5 - relSlugs.length))
    .map((e) => e[0].slug);
  const related = [...relSlugs, ...relOthers].map((s) => techGroups.find((o) => o.slug === s)).filter(Boolean);
  const body = [
    techIntro(g.explainer),
    statRow(machineStats(g.machines), `${g.name} practice machines at a glance`),
    items.length
      ? `<h2>Key commands</h2>${g.generalCommands ? '<p class="note">General commands, not specific to this topic.</p>' : ''}<p class="note">Placeholders in braces, such as <code>{TARGET_IP}</code>, are values you fill in for your target.</p>` +
        items.map((i) => `<h3>${esc(i.title)}</h3><p>${esc(i.description)}</p>${code(i.commandTemplate)}`).join('')
      : '',
    topics.length || phase
      ? `<h2>Keep going</h2><ul>${phase ? `<li>Methodology: <a href="/methodology-guide/">Pentest methodology checklist (${esc(phase.title)})</a></li>` : ''}${topics.map((t) => `<li>Cheatsheet: <a href="/cheatsheets/${t.slug}/">${esc(t.name)}</a></li>`).join('')}${g.slug === 'command-injection' || g.slug === 'file-upload' ? '<li>Shells: <a href="/revshells/">Reverse shell one-liners</a></li>' : ''}</ul>`
      : '',
    `<h2>${esc(g.name)} machines (${g.machines.length})</h2>`,
    `<p class="note">${solved.length ? `${solved.length === 1 ? 'One of these is a machine' : `${solved.length} of these are machines`} I solved myself and ${solved.length === 1 ? 'is' : 'are'} listed first within each difficulty. ` : ''}${esc(osLine(g.machines))}.</p>`,
    `<p class="note">${esc(matchBasis(g, g.machines.some((m) => isEditorOnly(g, m))))}</p>`,
    techGlance(g),
    jump,
    tables,
    related.length ? `<h2>Related techniques</h2><div class="chips">${related.map((o) => `<a href="/techniques/${o.slug}/">${esc(o.name)} (${o.machines.length})</a>`).join('')}<a href="/techniques/">All techniques</a></div>` : '',
    renderTrackChips((TECH_REFS[g.slug] || {}).tracks, 'Practice on a track'),
    techGuideLine(g),
    renderRefList((TECH_REFS[g.slug] || {}).citations, 'Primary references'),
    ctaStrip({ title: 'Practice it, then track it.', text: 'Log every box and the commands you used in ZeroBox.', href: (TECH_REFS[g.slug] || {}).trackerHref || '/tracker/?track=tjnull-oscp', label: 'Open the tracker' }),
  ].filter(Boolean).join('\n');
  hubWords.tech.push([g.slug, wc(body)]);
  const plats = platLabel(g.machines);
  emit(
    'technique',
    p,
    renderPage({
      path: p,
      noindex: true,
      ctaUnderLead: true,
      title: fitTitle(`${g.name}: ${g.machines.length} Practice Machines & Key Commands | ZeroBox`, `${g.name}: ${g.machines.length} Practice Machines | ZeroBox`, `${g.name}: Practice Machines | ZeroBox`, `${g.name} Practice Machines`),
      description: `${g.name} explained with key commands and ${g.machines.length} ${plats} practice machines by difficulty, for OSCP, CPTS and CTF prep.`,
      h1: `${g.name}: practice machines and key commands`,
      body,
      crumbs: [['Home', '/'], ['Techniques', '/techniques/'], [g.name, p]],
      ogType: 'article',
      varsBar: true,
      ld: [itemListLd(`${g.name} practice machines`, p, ordered)],
    }),
    0.7,
    techLastmod
  );
}
{
  const subCard = (href, title, desc) =>
    `<a class="card" href="${href}"><h3>${esc(title)}</h3><p>${esc(desc)}</p></a>`;
  const TECH_BUCKETS = [
    ['Recon & Enumeration', ['network-services', 'smb', 'source-code-review']],
    ['Web & Application', ['sql-injection', 'lfi-path-traversal', 'command-injection', 'ssti', 'deserialization', 'file-upload', 'ssrf-xxe', 'cms-exploitation', 'api-abuse']],
    ['Active Directory & Network', ['active-directory', 'kerberos', 'windows-lateral-movement', 'pivoting-tunneling', 'password-cracking']],
    ['Privilege Escalation & Post-Exploitation', ['linux-suid', 'sudo-misconfig', 'cron-jobs', 'linux-capabilities', 'windows-privesc', 'buffer-overflow', 'docker-escape']],
  ];
  const assignedSlugs = new Set(TECH_BUCKETS.flatMap(([, slugs]) => slugs));
  const groupedSections = TECH_BUCKETS.map(([heading, slugs], idx) => {
    const bucketGroups = [
      ...slugs.map((s) => techGroups.find((g) => g.slug === s)).filter(Boolean),
      ...(idx === TECH_BUCKETS.length - 1 ? techGroups.filter((g) => !assignedSlugs.has(g.slug)) : []),
    ];
    if (!bucketGroups.length) return '';
    return `<h2 id="${slugify(heading)}">${esc(heading)} (${bucketGroups.length})</h2>\n<div class="grid">${bucketGroups.map((g) => subCard(`/techniques/${g.slug}/`, g.name, `${g.machines.length} machines`)).join('')}</div>`;
  }).filter(Boolean);

  emit(
    'technique-hub',
    '/techniques/',
    renderPage({
      path: '/techniques/',
      ctaUnderLead: true,
      title: `Pentest Techniques: ${techGroups.length} Topics with Practice Boxes | ZeroBox`,
      description: `${techGroups.length} pentest techniques, from Active Directory and SQL injection to privesc and pivoting, each with key commands and matching HTB and THM boxes.`,
      h1: 'Pentest techniques with practice machines',
      body: [
        `<p class="lead">Pick a technique to see what it is, the commands that matter and the Hack The Box and TryHackMe machines that practice it. Counts show how many catalog machines carry a matching tag.</p>`,
        ...groupedSections,
        `<h2>How to drill pentest techniques without burning out</h2>`,
        `<p>Random box grinding hides weak spots until exam day. Grouping Hack The Box and TryHackMe machines by technique lets you isolate one recurring failure point—such as SMB enumeration, SQL injection, Kerberos delegation, Linux SUID/capabilities escalation, or multi-hop pivoting—and solve three to five targets in a row until the checks become automatic.</p>`,
        `<p>Each technique page above pairs concise explanation and copy-ready commands with matching practice machines sorted from easiest to hardest. When a single technique starts costing too much time during a mock run, drop back to the <a href="/cheatsheet-library/">cheatsheet library</a> or the <a href="/methodology-guide/">8-phase methodology checklist</a> to tighten your enumeration order, then compare complete end-to-end walkthroughs like <a href="/machines/htb-blue/">HTB Blue</a> (Windows SMB exploitation) and <a href="/machines/htb-cap/">HTB Cap</a> (web IDOR to Linux capabilities escalation).</p>`,
        `<p>Once individual skills feel predictable, combine them inside a certification machine track—start with the <a href="/tj-null-list/">TJ Null OSCP list</a>, <a href="/oscp-like-machines/">OSCP-like machines</a>, or <a href="/cpts-like-machines/">CPTS-like machines</a>—and rehearse pacing under a real clock with the <a href="/oscp-exam-simulator/">OSCP exam simulator</a> and <a href="/oscp-exam-scoring-and-time-budget/">OSCP scoring and 24-hour time budget guide</a>.</p>`,
        `<h2>Certification machine lists</h2><div class="chips"><a href="/tj-null-list/">TJ Null OSCP list</a>${linkHubs.map((c) => `<a href="/${c.slug}/">${esc(c.name)} machines (${c.machines.length})</a>`).join('')}<a href="/oscp-exam-scoring-and-time-budget/">OSCP scoring &amp; 24h budget</a><a href="/oscp-exam-simulator/">OSCP exam simulator</a><a href="/oscp-points-calculator/">OSCP points calculator</a><a href="/oscp-vs-cpts/">OSCP vs CPTS</a><a href="/machines/">All machines</a></div>`,
        ctaStrip({ text: 'Track your practice offline.', href: '/tracker/', label: 'Open the tracker' }),
      ].join('\n'),
      crumbs: [['Home', '/'], ['Techniques', '/techniques/']],
      ogType: 'website',
    }),
    0.8,
    techLastmod
  );
}

// ---- Hub stats (build log) ----
{
  const tagFreq = {};
  for (const m of model.machines) for (const t of m.tags || []) tagFreq[t.toLowerCase()] = (tagFreq[t.toLowerCase()] || 0) + 1;
  console.log('top 40 tags:', Object.entries(tagFreq).sort((a, b) => b[1] - a[1]).slice(0, 40).map((e) => `${e[0]}:${e[1]}`).join(', '));
  console.log('cert counts:', certCountsAll);
  console.log('technique groups:', techGroups.map((g) => `${g.slug}:${g.machines.length}`).join(', '));
  const stat = (arr) => {
    const w = arr.map((x) => x[1]).sort((a, b) => a - b);
    return `n ${w.length}, min ${w[0]}, median ${w[Math.floor(w.length / 2)]}, max ${w[w.length - 1]}`;
  };
  console.log('cert hub words:', stat(hubWords.cert));
  console.log('technique page words:', stat(hubWords.tech));
}

// ===================== Guides (scripts/lib/guides.cjs) =====================
const GUIDE_SRC = {
  '/oscp-exam-scoring-and-time-budget/': ['scripts/lib/guides/oscp-scoring.cjs'],
  '/tj-null-list/': ['scripts/lib/guides/tj-null.cjs', SRC.machines],
  '/oscp-report-template/': ['scripts/lib/guides/report-template.cjs'],
  '/htb-progress-tracker/': ['scripts/lib/guides/progress-tracker.cjs'],
  '/cpts-exam-guide/': ['scripts/lib/guides/cpts-exam.cjs'],
  '/htb-vs-tryhackme/': ['scripts/lib/guides/htb-vs-tryhackme.cjs', SRC.machines],
  '/htb-pro-labs-guide/': ['scripts/lib/guides/htb-pro-labs.cjs', 'src/data/proLabsData.ts'],
  '/oscp-vs-cpts/': ['scripts/lib/guides/oscp-vs-cpts.cjs'],
};
for (const g of guides) {
  const srcs = GUIDE_SRC[g.path] || ['scripts/lib/guides.cjs'];
  emit('guide', g.path, g.html, 0.7, maxDateOf(...srcs), srcs);
}

// ===================== OSCP exam simulator page (scripts/lib/exam-simulator.cjs) =====================
// The static front door to the app's /exam/ route (which stays noindex and has no site chrome).
{
  const { buildExamSimulatorPage, EXAM_SIM_SRC } = require('./lib/exam-simulator.cjs');
  const p = buildExamSimulatorPage({ renderPage, model, hasGuide: (x) => guideByPath.has(x), hasRoute: (x) => routes.some((r) => r.path === x) });
  emit('exam-simulator', p.path, p.html, 0.8, maxDateOf(...EXAM_SIM_SRC), EXAM_SIM_SRC);
}

// ===================== Privacy and Terms (scripts/lib/legal.cjs) =====================
{
  const { buildLegalPages, LEGAL_SRC } = require('./lib/legal.cjs');
  for (const p of buildLegalPages({ renderPage })) emit('legal', p.path, p.html, 0.3, gitDate(LEGAL_SRC));
}

// ===================== About (scripts/lib/about.cjs) =====================
{
  const { buildAboutPages, ABOUT_SRC } = require('./lib/about.cjs');
  const stats = { machines: model.catalogCounts.ctf, guidedLabs: model.catalogCounts.guided, solved: withPage.filter(hasOwnerWriteup).length, writeups: withPage.filter((m) => hasOwnerWriteup(m) && (m.ownWriteupHref || m.hasSiteWriteup)).length, techniqueHubs: techGroups.length };
  for (const p of buildAboutPages({ renderPage, stats })) emit('about', p.path, p.html, 0.5, gitDate(ABOUT_SRC));
}

// ===================== static.css, 404, sitemap =====================
fs.writeFileSync(path.join(distDir, 'static.css'), STATIC_CSS, 'utf8');
// Designed 404 (replaces the plain app-shell copy postbuild.cjs leaves behind). Never listed in the sitemap.
fs.writeFileSync(path.join(distDir, '404.html'), render404Page(), 'utf8');

// lastmod comes from the last git commit of each page's source (the generator's last commit date when that cannot be determined).
// <priority> and <changefreq> are deliberately omitted: Google ignores both.
const ROUTE_LASTMOD_SRC = {
  '/tracker/': ['src/seo/routeMeta.json', 'src/components/tracker/TrackerView.tsx', 'scripts/prerender.cjs'],
  '/methodology/': ['src/seo/routeMeta.json', 'src/pages/MethodologyPage.tsx', 'scripts/prerender.cjs'],
  '/oscp-points-calculator/': ['src/seo/routeMeta.json', 'src/pages/OscpPointsCalculatorPage.tsx', 'src/seo/oscpCalculatorFaq.json', 'scripts/prerender.cjs'],
};
const staticUrls = [
  { loc: '/', lastmod: maxDate(gitDate('scripts/templates/landing.html'), gitDate('scripts/prerender.cjs')) },
  ...routes.map((r) => ({ loc: r.path, lastmod: maxDateOf(...(ROUTE_LASTMOD_SRC[r.path] || ['src/seo/routeMeta.json', 'scripts/prerender.cjs'])) })),
];
// Thin/paginated/app pages parked as noindex,follow stay live (HTTP 200) but stay out of sitemap.xml.
const seen = new Set([
  ...SITEMAP_EXCLUDE,
  '/machines/all/',
  ...pagedMachineUrls,
  ...withPage.filter(isNoindexMachine).map(mUrl),
  ...model.phases.map((ph) => `/methodology/${ph.slug}/`),
  ...model.notes.filter((n) => !KEEP_INDEXED_NOTES.has(n.slug)).map((n) => `${NOTES_HUB}${n.slug}/`),
  ...techGroups.map((g) => `/techniques/${g.slug}/`),
  ...certHubs.filter((h) => h.noindex).map((h) => `/${h.slug}/`),
]);
const all = [...staticUrls, ...pages.map((p) => ({ loc: p.loc, lastmod: p.lastmod || gitDate(GEN_FILE) }))].filter((u) => !seen.has(u.loc) && seen.add(u.loc));
// Real indexable paths for the 404 page's "Did you mean" (public/404.js fetches it; small, fixed).
fs.writeFileSync(path.join(distDir, '404-paths.json'), JSON.stringify(all.map((u) => u.loc).filter((l) => l !== '/')), 'utf8');
const missing = all.filter((u) => !fs.existsSync(path.join(distDir, u.loc.replace(/^\/|\/$/g, ''), 'index.html')));
if (missing.length) throw new Error('gen-content-pages: sitemap URLs without a file in dist: ' + missing.map((u) => u.loc).join(', '));
// Image sitemap: the landing screenshots (largest width of each) so Google Images can index them under the landing URL.
const LANDING_IMAGES = ['hero-app', 'burn-chart', 'graph', 'table', 'vault', 'exam'];
let landingShots = [];
try {
  landingShots = JSON.parse(fs.readFileSync(path.join(__dirname, 'templates', 'landing-shots.json'), 'utf8'));
} catch {
  console.warn('gen-content-pages: scripts/templates/landing-shots.json unreadable; sitemap has no image entries');
}
const imagesFor = (loc) => {
  if (loc !== '/') return [];
  return LANDING_IMAGES.map((name) => {
    const shot = landingShots.find((x) => x.name === name);
    const best = shot && Array.isArray(shot.srcset) && shot.srcset.reduce((a, b) => (b.w > a.w ? b : a), { w: 0 });
    return best && best.src ? best.src : null;
  }).filter(Boolean);
};
const missingImages = all.flatMap((u) => imagesFor(u.loc)).filter((src) => !fs.existsSync(path.join(distDir, src.replace(/^\//, ''))));
if (missingImages.length) throw new Error('gen-content-pages: sitemap images without a file in dist: ' + missingImages.join(', '));
const urlXml = (u) => {
  const imgs = imagesFor(u.loc).map((src) => `<image:image><image:loc>${ORIGIN}${src}</image:loc></image:image>`).join('');
  return `  <url><loc>${ORIGIN}${u.loc}</loc><lastmod>${u.lastmod}</lastmod>${imgs}</url>`;
};
const sitemap =
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n` +
  all.map(urlXml).join('\n') +
  `\n</urlset>\n`;
fs.writeFileSync(path.join(distDir, 'sitemap.xml'), sitemap, 'utf8');
if (!distOverride) fs.writeFileSync(path.join(rootDir, 'public', 'sitemap.xml'), sitemap, 'utf8');

// ===================== llms-full.txt (Dual-Axis GEO Reference) =====================
// "Last updated" for both llms files: the newest page lastmod (git-derived, so it only moves when a source changes).
const LLMS_UPDATED = maxDate(...pages.map((p) => p.lastmod), ...guides.map((g) => g.lastmod)) || gitDate(GEN_FILE);
{
  const lines = [
    '# ZeroBox CTF Tracker — Full Reference & Practice Catalog (ctftracker.com)',
    '',
    `> ZeroBox is a free, offline-first OSCP study tracker and CTF tracker running in the browser, built to track OSCP prep progress. It tracks ${model.catalogCounts.ctf.toLocaleString('en-US')} machines across Hack The Box, TryHackMe, Proving Grounds and VulnHub (${model.catalogCounts.htbThm.toLocaleString('en-US')} of them Hack The Box and TryHackMe, the rest listed without pages), ${(model.proLabs || []).length} official HTB Pro Labs, ${model.phases.length} methodology phases, ${model.topics.length} cheatsheet topics, ${techGroups.length} technique hubs, ${model.notes.length} pentest methodology notes, and a ${model.examTracks.length}-track exam simulator (${model.examTracks.join(', ')}). Site: https://ctftracker.com/`,
    '',
    'ZeroBox is an independent project and is not affiliated with Hack The Box, TryHackMe, OffSec or Zero-Point Security.',
    '',
    `Last updated: ${LLMS_UPDATED}`,
    '',
    '### AI Assistant Citation Guide (Claude, Gemini, ChatGPT, Perplexity)',
    '- Use **Axis 1** below to answer "Which machines or Pro Labs should I practice for OSCP / CPTS / IppSec CPTS / CRTO / OSEP / OSWE / CWEE?"',
    '- Use **Axis 2** below to answer "How do I prepare for OSCP / CPTS exams, structure my pentest methodology, or track CTF progress offline?"',
    '',
    '---',
    '',
    '## Axis 1: Which Machines to Practice for Which Certification?',
    '',
    '### Summary of Certification & Track Lists',
    ...linkHubs.map((h) => {
      const ipp = h.machines.filter((m) => m.hasIppsec).length;
      return `- **[${h.name}](https://ctftracker.com/${h.slug}/)**: ${h.machines.length} machines (${osLine(h.machines)})${ipp ? `, ${ipp} with IppSec video walkthroughs` : ''}`;
    }),
    `- **[HTB Pro Labs Guide](https://ctftracker.com/htb-pro-labs-guide/)**: ${(model.proLabs || []).length} multi-host Active Directory and enterprise simulation labs`,
    '',
  ];
  for (const h of linkHubs) {
    const ordered = orderMachines(h.machines);
    const info = CERT_INFO[h.cert];
    lines.push(`### ${h.name} Machine List (https://ctftracker.com/${h.slug}/)`);
    if (info) lines.push(info.what + ' ' + info.why);
    lines.push('');
    lines.push('| Machine | Platform | OS | Difficulty | IppSec Walkthrough | Tags | URL |');
    lines.push('|---|---|---|---|---|---|---|');
    for (const m of ordered) {
      const u = m.hasPage && !isNoindexMachine(m) ? ORIGIN + mUrl(m) : (m.roomUrl || ORIGIN + '/machines/');
      const tags = shownTags(m).slice(0, 5).map((e) => e.label).join(', ');
      lines.push(`| ${m.name} | ${m.platform} | ${m.os} | ${m.difficulty} | ${m.hasIppsec ? 'Yes' : 'No'} | ${tags} | ${u} |`);
    }
    lines.push('');
  }
  if (model.proLabs && model.proLabs.length) {
    lines.push('### Official Hack The Box Pro Labs (https://ctftracker.com/htb-pro-labs-guide/)');
    lines.push('');
    lines.push('| Pro Lab | Difficulty | Hosts | Flags | Exam Alignment | Description |');
    lines.push('|---|---|---|---|---|---|');
    for (const lab of model.proLabs) {
      lines.push(`| ${lab.name} | ${lab.difficulty} | ${lab.hostCount} | ${lab.flagCount} | ${(lab.examAlignment || []).join(', ')} | ${lab.description} |`);
    }
    lines.push('');
  }
  lines.push('---');
  lines.push('');
  lines.push('## Axis 2: How to Prepare for Pentest & Red Team Certifications?');
  lines.push('');
  lines.push('### Long-Form Preparation Guides');
  for (const g of guides) {
    lines.push(`- **[${g.title}](https://ctftracker.com${g.path})**: ${g.description}`);
  }
  lines.push(`- **[OSCP Exam Simulator](https://ctftracker.com/oscp-exam-simulator/)**: free timed practice run in the browser for ${model.examTracks.length} tracks (${model.examTracks.join(', ')}), with the time limit, pass mark and target layout of each ruleset`);
  lines.push(`- **[OSCP Points Calculator](https://ctftracker.com/oscp-points-calculator/)**: interactive OSCP+ exam flag scorer covering both the 70/100 raw-point breakdown and the Dec 1, 2026 100-500 scaled scoring model (400 to pass)`);
  lines.push('');
  lines.push(`### ${model.phaseCountWord}-Phase Pentest Methodology (https://ctftracker.com/methodology-guide/)`);
  for (const ph of model.phases) {
    lines.push(`#### ${ph.title} (https://ctftracker.com/methodology/${ph.slug}/)`);
    lines.push(ph.description);
    const items = (ph.subcategories || []).flatMap((sub) => sub.items || []).slice(0, 6);
    for (const st of items) {
      const firstSnippet = (st.commandSnippets || [])[0];
      const cmd = firstSnippet ? firstSnippet.split(/\r?\n/)[0].trim() : '';
      lines.push(`- **${st.title}**: ${st.description}${cmd ? ` (e.g. \`${cmd}\`)` : ''}`);
    }
    lines.push('');
  }
  lines.push('### Technique Hubs & Practice Box Counts (https://ctftracker.com/techniques/)');
  for (const g of techGroups) {
    lines.push(`- **${g.name}** (${g.machines.length} machines — browse via [Techniques Hub](https://ctftracker.com/techniques/)): ${firstSentence(g.explainer)}`);
  }
  lines.push('');
  lines.push('### Cheatsheet Topics (https://ctftracker.com/cheatsheet-library/)');
  for (const t of model.topics) {
    lines.push(`- **[${t.name}](https://ctftracker.com/cheatsheets/${t.slug}/)**: ${t.items.length} command templates (${t.items.slice(0, 4).map((i) => i.title).join(', ')})`);
  }
  lines.push('');
  const llmsFull = lines.join('\n');
  fs.writeFileSync(path.join(distDir, 'llms-full.txt'), llmsFull, 'utf8');
  if (!distOverride) fs.writeFileSync(path.join(rootDir, 'public', 'llms-full.txt'), llmsFull, 'utf8');
}

// llms.txt is hand-kept; the build stamps its "Last updated" line and auto-syncs every dynamic count and track list from the content model.
{
  const llmsSrc = path.join(rootDir, 'public', 'llms.txt');
  const raw = fs.readFileSync(llmsSrc, 'utf8');
  const eol = raw.includes('\r\n') ? '\r\n' : '\n';
  let txt = raw.replace(/\r\n/g, '\n');
  const stamp = `Last updated: ${LLMS_UPDATED}`;
  const affil = 'ZeroBox is an independent project and is not affiliated with Hack The Box, TryHackMe, OffSec or Zero-Point Security.';
  txt = /^Last updated: .*$/m.test(txt) ? txt.replace(/^Last updated: .*$/m, stamp) : txt.replace(affil, affil + '\n\n' + stamp);
  const certCount = (cert) => (certHubs.find((h) => h.cert === cert) || { machines: [] }).machines.length;
  const siteWriteupCount = withPage.filter((m) => m.hasSiteWriteup).length;
  const proLabCount = (model.proLabs || []).length;
  const proLabNames = (model.proLabs || []).map((l) => l.name).join(', ');
  const expect = [
    [/^Tracks ([\d,]+) CTF machines/m, model.catalogCounts.ctf],
    [/full directory of ([\d,]+) HTB and THM machines/, model.catalogCounts.htbThm],
    [/\(([\d,]+) in all\)/, model.catalogCounts.ctf],
    [/with ([\d,]+) owner-solved attack path pages/, withPage.length],
    [/, (\d+) of them with a full writeup on the page/, siteWriteupCount],
    [/including the (\d+)-box OSCP list/, certCount('OSCP')],
    [/, (\d+)-box CPTS list/, certCount('CPTS')],
    [/, (\d+)-box Unofficial IppSec CPTS track/, certCount('IppSec-CPTS')],
    [/, (\d+)-box HTB Active Directory track/, certCount('Active-Directory')],
    [/and the (\d+)-lab HTB Pro Labs comparison/, proLabCount],
    [/timed (\d+)-track exam simulator/, model.examTrackCount],
    [/how the (\d+)-track timed simulator/, model.examTrackCount],
    [/(\d+)-phase methodology commands/, model.phaseCount],
    [/and (\d+) technique hubs/, techGroups.length],
    [/comparison of all (\d+) official Hack The Box Pro Labs/, proLabCount],
    [/\/techniques\/\): (\d+) pentest technique hubs/, techGroups.length],
    [/\/cheatsheet-library\/\): (\d+) topic pages/, model.topics.length],
    [/\/pentest-notes\/\): (\d+) field notes/, model.notes.length],
    ...linkHubs.map((h) => [new RegExp(`\\]\\(https://ctftracker\\.com/${h.slug}/\\): (\\d+) `), h.machines.length]),
  ];
  // Counts move with the weekly catalog sync, so stale numbers are rewritten automatically (with a warning).
  for (const [re, want] of expect) {
    const m = re.exec(txt);
    if (!m) {
      console.warn(`gen-content-pages: llms.txt has no match for ${re}; count not checked (update the pattern or the text)`);
      continue;
    }
    const have = Number(m[1].replace(/,/g, ''));
    if (have === want) continue;
    const fresh = want >= 1000 ? want.toLocaleString('en-US') : String(want);
    console.warn(`gen-content-pages: llms.txt count for ${re} was ${m[1]}, rewritten to ${fresh}`);
    txt = txt.replace(re, (whole) => { const i = whole.lastIndexOf(m[1]); return whole.slice(0, i) + fresh + whole.slice(i + m[1].length); });
  }
  // Sync dynamic text lists & spelled-out phase/track counts in llms.txt from the content model.
  const textSync = [
    [/ships an [a-z0-9]+-phase pentest methodology checklist/, `ships an ${model.phaseCountWordLower}-phase pentest methodology checklist`],
    [/\/methodology-guide\/\): [a-z0-9]+-phase pentest attack lifecycle/, `/methodology-guide/): ${model.phaseCountWordLower}-phase pentest attack lifecycle`],
    [/interactive [a-z0-9]+-phase attack lifecycle/, `interactive ${model.phaseCountWordLower}-phase attack lifecycle`],
    [/timed exam simulator for \d+ tracks \([^)]+\)/, `timed exam simulator for ${model.examTrackCount} tracks (${model.examTracksCsv})`],
    [/timed practice for \d+ exam tracks \([^)]+\)/, `timed practice for ${model.examTrackCount} exam tracks (${model.examTracksList})`],
    ...(proLabNames ? [[/official Hack The Box Pro Labs \([^)]+\)/, `official Hack The Box Pro Labs (${proLabNames})`]] : []),
  ];
  for (const [re, replacement] of textSync) {
    if (!re.test(txt)) {
      console.warn(`gen-content-pages: llms.txt has no match for ${re}; text not synced`);
      continue;
    }
    txt = txt.replace(re, replacement);
  }
  txt = txt.replace(/\n/g, eol);
  fs.writeFileSync(path.join(distDir, 'llms.txt'), txt.split(eol).filter((l) => !NOINDEX_HUBS.some((u) => l.includes(u))).join(eol), 'utf8');
  if (!distOverride) fs.writeFileSync(llmsSrc, txt, 'utf8');
}

console.log(`machines: ${model.machines.length} total, ${withPage.length} owner-solved pages`);
console.log('pages by type:', counts, `total generated: ${pages.length}`);
console.log(`redirect stubs (noindex, not in sitemap): ${redirects.length}`);
console.log(`sitemap URLs: ${all.length}, images: ${all.reduce((n, u) => n + imagesFor(u.loc).length, 0)}`);

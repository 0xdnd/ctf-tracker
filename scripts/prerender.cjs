// Post-build static prerender for the WEB build only (never run for build:tauri).
// - dist/app-shell.html : the untouched SPA shell (service worker offline fallback)
// - dist/<route>/index.html : shell + unique head metadata + static semantic content
// - dist/index.html : static landing page (no app JS), from scripts/templates/landing.html
const fs = require('fs');
const path = require('path');
const { injectBeacon, analyticsNote } = require('./lib/site.cjs');

const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');
const ORIGIN = 'https://ctftracker.com';
const rawRoutes = require(path.join(rootDir, 'src', 'seo', 'routeMeta.json'));
const { getModel, getGuides, getTechSlugs, listAnd } = require('./lib/content-model.cjs');
const { injectWelcome } = require('./lib/welcome-static.cjs');
const model = getModel();
const ROUTE_SUMMARIES = require('./lib/route-summaries.cjs');
const nf = new Intl.NumberFormat('en-US');
// routeMeta.json fields and bullets carry {{tokens}} for counts/lists that change with the data.
const ROUTE_TOKENS = {
  shellCount: String(model.shellAvailableCount),
  catalogTotal: nf.format(model.catalogCounts.ctf),
  htbThmTotal: nf.format(model.catalogCounts.htbThm),
  phaseCount: String(model.phaseCount),
  phaseCountWord: model.phaseCountWord,
  phaseCountWordLower: model.phaseCountWordLower,
  examTrackCount: String(model.examTrackCount),
  examTrackCountWord: model.examTrackCountWord,
  examTrackCountWordLower: model.examTrackCountWordLower,
  examTracksList: model.examTracksList,
  examTrackDurations: listAnd(model.examTrackDurations),
  proLabCount: String(model.proLabs.length),
  topicCount: String(model.topics.length),
  noteCount: String(model.notes.length),
};
const fillTokens = (s) => String(s).replace(/\{\{(\w+)\}\}/g, (m, k) => { if (!(k in ROUTE_TOKENS)) throw new Error(`prerender: unknown token ${m}`); return ROUTE_TOKENS[k]; });
const routes = rawRoutes.map((r) => ({
  ...r,
  title: fillTokens(r.title),
  description: fillTokens(r.description),
  h1: fillTokens(r.h1),
  intro: fillTokens(r.intro),
  bullets: r.bullets.map(fillTokens),
}));

const shellSrc = path.join(distDir, 'index.html');
if (!fs.existsSync(shellSrc)) {
  console.error('prerender: dist/index.html missing; run vite build first.');
  process.exit(1);
}
let shell = fs.readFileSync(shellSrc, 'utf8');
if (shell.includes('data-zerobox-landing')) {
  // Re-run safety: the landing page already replaced index.html; recover the shell.
  shell = fs.readFileSync(path.join(distDir, 'app-shell.html'), 'utf8');
}
// Recovered shells may already carry the app-shell-only noindex; route pages must not inherit it.
shell = shell.replace(/\s*<meta name="robots" content="noindex">/g, '');
if (!/<link rel="canonical"/.test(shell)) shell = shell.replace('</head>', '<link rel="canonical" href="https://ctftracker.com/" />\n</head>');
// app-shell.html is only the offline SPA fallback: noindex and no canonical. Its title is a short brand line (the home page keeps the long one).
const SHELL_TITLE = 'ZeroBox: CTF Tracker and OSCP Exam Simulator';
fs.writeFileSync(
  path.join(distDir, 'app-shell.html'),
  shell
    .replace(/\s*<link rel="canonical"[^>]*>/, '')
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${SHELL_TITLE}</title>`)
    .replace(/(<meta (?:property="og:title"|name="twitter:title") content=")[^"]*(")/g, `$1${SHELL_TITLE}$2`)
    .replace('</head>', '    <meta name="robots" content="noindex">\n  </head>'),
  'utf8'
);

// /field-manual is an SPA-only route (public/404.js rewrites it into the app). Give it a real 200 file with its own title,
// so a direct GET works without falling back to the generic shell title. Deliberately not in routeMeta.json or sitemap.
const FIELD_MANUAL_TITLE = 'Field Manual: Your Notes and Commands | ZeroBox';
const appShellHtml = fs.readFileSync(path.join(distDir, 'app-shell.html'), 'utf8');
fs.mkdirSync(path.join(distDir, 'field-manual'), { recursive: true });
fs.writeFileSync(
  path.join(distDir, 'field-manual', 'index.html'),
  appShellHtml
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${FIELD_MANUAL_TITLE}</title>`)
    .replace(/(<meta (?:property="og:title"|name="twitter:title") content=")[^"]*(")/g, `$1${FIELD_MANUAL_TITLE}$2`),
  'utf8'
);

// /privesc is an SPA-only route for offline LinPEAS/WinPEAS triage and the full-path Unix binary audit reference.
const PRIVESC_TITLE = 'PrivEsc & PEAS Triage — Full-Path Reference | ZeroBox';
fs.mkdirSync(path.join(distDir, 'privesc'), { recursive: true });
fs.writeFileSync(
  path.join(distDir, 'privesc', 'index.html'),
  appShellHtml
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${PRIVESC_TITLE}</title>`)
    .replace(/(<meta (?:property="og:title"|name="twitter:title") content=")[^"]*(")/g, `$1${PRIVESC_TITLE}$2`),
  'utf8'
);

// Precache the shell's hashed JS/CSS so the app works offline after the first visit.
// The static landing page and content pages share a hashed stylesheet and self-hosted fonts; precache them so an offline `/` stays styled.
const { ogImageFor } = require('./og/pages.cjs');
const { CSS_HREF, THEME_SCRIPT, webPageGraphLd, personLd, PERSON_ID } = require('./lib/layout.cjs');
// Date a source file last changed (its last git commit, YYYY-MM-DD); '' when git or history is unavailable. Never the build date.
const gitDateOf = (...rels) => {
  const ds = rels.map((rel) => {
    try {
      const v = require('child_process').execFileSync('git', ['log', '-1', '--format=%cs', '--', rel], { cwd: rootDir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
      return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '';
    } catch {
      return '';
    }
  });
  return ds.filter(Boolean).sort().pop() || '';
};
// Indexable app routes that get a JSON-LD dateModified (no visible byline: the static block is replaced when React mounts).
// Each date is the last commit of the page's own source, not the shared routeMeta.json date. /exam/ is noindex and is skipped.
const CALC_FAQ = require('../src/seo/oscpCalculatorFaq.json');
const ROUTE_DATE_SRC = {
  '/tracker/': ['src/components/tracker/TrackerView.tsx', 'scripts/prerender.cjs'],
  '/methodology/': ['src/pages/MethodologyPage.tsx', 'scripts/prerender.cjs'],
  '/oscp-points-calculator/': ['src/pages/OscpPointsCalculatorPage.tsx', 'src/seo/oscpCalculatorFaq.json', 'scripts/prerender.cjs'],
};
// The two hero images (window + pacing card) are part of the first paint, so every width of them is precached too.
let heroShots = [];
try {
  heroShots = JSON.parse(fs.readFileSync(path.join(__dirname, 'templates', 'landing-shots.json'), 'utf8')).filter((x) => x.name === 'hero-app' || x.name === 'burn-chart');
} catch {
  heroShots = [];
}
const heroAssets = heroShots.flatMap((x) => (x.srcset || []).map((v) => v.src));
const optionalShellIcons = ['/logo-zerobox-64.webp', '/logo-zerobox-128.webp', '/favicon.svg', '/icon-192.png'].filter((p) =>
  fs.existsSync(path.join(distDir, p.replace(/^\//, '')))
);
const staticShellAssets = [
  CSS_HREF,
  '/app-theme-init.js',
  '/fonts/inter-latin-var.woff2',
  '/fonts/jetbrains-mono-latin-var.woff2',
  ...optionalShellIcons,
  ...heroAssets,
];
const shellAssets = [...new Set([...[...shell.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]), ...staticShellAssets])];
const swPath = path.join(distDir, 'sw.js');
if (fs.existsSync(swPath)) {
  let sw = fs.readFileSync(swPath, 'utf8');
  if (!sw.includes('/*__SHELL_ASSETS__*/')) {
    const pubSw = path.join(rootDir, 'public', 'sw.js');
    if (fs.existsSync(pubSw)) sw = fs.readFileSync(pubSw, 'utf8');
  }
  if (!sw.includes('/*__SHELL_ASSETS__*/')) throw new Error('prerender: sw.js placeholder missing');
  const { computeBuildHash, injectBuildHash } = require('./lib/build-hash.cjs');
  const buildHash = computeBuildHash(shellAssets, fs.readFileSync(path.join(distDir, 'app-shell.html')));
  fs.writeFileSync(swPath, injectBuildHash(sw.replace('/*__SHELL_ASSETS__*/[]', JSON.stringify(shellAssets)), buildHash), 'utf8');
}

const esc = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const jsonLd = (o) => JSON.stringify(o).replace(/</g, '\\u003c');

function setTag(html, re, replacement, label) {
  if (!re.test(html)) throw new Error(`prerender: could not find ${label} in shell`);
  return html.replace(re, () => replacement);
}

// The shell's #root holds only the boot splash (index.html). Route pages keep it after the SEO block.
const { SPLASH_RE, ROOT_RE } = require('./lib/splash.cjs');
const splashMatch = shell.match(SPLASH_RE);
if (!splashMatch) throw new Error('prerender: boot splash missing from shell');
const splashHtml = splashMatch[0];

const NAV_LABEL = {
  '/tracker/': 'CTF tracker',
  '/methodology/': 'Methodology',
  '/reverse-shell/': 'Reverse shells',
  '/cheatsheets/': 'Snippets',
  '/notes/': 'Notes',
  '/exam/': 'Exam simulator',
  '/writeup/': 'Writeups',
  '/analytics/': 'Analytics',
  '/vault/': 'Evidence vault',
  '/oscp-points-calculator/': 'OSCP points calculator',
};

const linkList = (items) =>
  `<ul style="color:#f4f4f5;padding-left:20px;columns:2">${items.map(([h, l]) => `<li><a href="${esc(h)}" style="color:#0ea5e9">${esc(l)}</a></li>`).join('')}</ul>`;

function calcStaticSection() {
  const faqHtml = CALC_FAQ.map(
    (item, idx) =>
      `<details${idx === 0 ? ' open' : ''} style="margin:8px 0;padding:10px 14px;border:1px solid #27272a;border-radius:8px"><summary style="cursor:pointer;font-weight:600;color:#f4f4f5">${esc(item.q)}</summary><p style="color:#d4d4d8;margin:8px 0 0">${esc(item.a)}</p></details>`
  ).join('');
  return (
    `<h2 style="font-size:20px;margin-top:24px">How OSCP+ scoring works (70/100 and 100-500 scaled)</h2>` +
    `<p style="color:#d4d4d8">Exams that started before 1 December 2026 at 08:00 GMT required 70 of 100 raw points (40 for Active Directory in 10/10/20 steps plus three 20-point standalones). Exams starting on or after 1 December 2026 use an equated 100 to 500 scaled score with 400 required to pass.</p>` +
    `<h2 style="font-size:20px;margin-top:24px">Frequently asked questions</h2>${faqHtml}` +
    `<p style="color:#a1a1aa;margin-top:16px">Read the <a href="/oscp-exam-scoring-and-time-budget/" style="color:#0ea5e9">OSCP scoring and 24h time budget guide</a>, compare <a href="/oscp-vs-cpts/" style="color:#0ea5e9">OSCP vs CPTS</a>, or practice on the <a href="/tj-null-list/" style="color:#0ea5e9">TJ Null OSCP list</a> and <a href="/oscp-like-machines/" style="color:#0ea5e9">OSCP-like machines</a>.</p>`
  );
}

function exploreBlock(route) {
  const hubs = [
    ['/machines/', 'HTB and TryHackMe machine writeups and attack paths'],
    ['/cheatsheet-library/', 'OSCP and CTF cheatsheets by topic'],
    ['/methodology-guide/', 'Pentest methodology checklist by phase'],
    ['/revshells/', 'Reverse shell cheat sheet'],
    ['/pentest-notes/', 'Pentest methodology notes'],
  ];
  const practiceTracks = [
    ['/tj-null-list/', 'TJ Null OSCP list'],
    ['/oscp-like-machines/', 'OSCP-like machines'],
    ['/cpts-like-machines/', 'CPTS-like machines'],
    ['/active-directory-machines/', 'Active Directory machines'],
    ['/oscp-exam-scoring-and-time-budget/', 'OSCP scoring & 24h time budget'],
    ['/oscp-exam-simulator/', 'OSCP exam simulator'],
    ['/oscp-vs-cpts/', 'OSCP vs CPTS'],
    ['/techniques/', 'Pentest techniques'],
  ];
  let extra = '';
  if (route.path === '/methodology/') extra = `<p style="color:#a1a1aa">Want to read the phases without the app? See the <a href="/methodology-guide/" style="color:#0ea5e9">pentest methodology guide</a>.</p><h2 style="font-size:20px">Methodology phases</h2>${linkList(model.phases.map((p) => [`/methodology/${p.slug}/`, p.title]))}`;
  if (route.path === '/cheatsheets/') extra = `<h2 style="font-size:20px">Cheatsheet topics</h2>${linkList(model.topics.map((t) => [`/cheatsheets/${t.slug}/`, `${t.name} cheatsheet`]))}`;
  if (route.path === '/oscp-points-calculator/') extra = calcStaticSection();
  const tracksHtml =
    route.path === '/tracker/' || route.path === '/methodology/' || route.path === '/oscp-points-calculator/'
      ? `<h2 style="font-size:20px;margin-top:24px">Practice tracks</h2>${linkList(practiceTracks)}`
      : '';
  return `<h2 style="font-size:20px;margin-top:28px">Guides and references</h2>${linkList(hubs)}${tracksHtml}${extra}`;
}

function staticBlock(route) {
  const summary = ROUTE_SUMMARIES[route.path] || [];
  const links = [{ path: '/', label: 'Home' }, ...routes.map((r) => ({ path: r.path, label: NAV_LABEL[r.path] || r.h1 }))]
    .filter((l) => l.path !== route.path)
    .map((l) => [l.path, l.label]);
  return (
    `<div data-prerender style="max-width:760px;margin:0 auto;padding:32px 20px;background:#09090b;color:#f4f4f5;` +
    `font:16px/1.6 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;min-height:100vh">` +
    `<h1 style="font-size:30px;line-height:1.2;margin:0 0 12px">${esc(route.h1)}</h1>` +
    `<p style="color:#a1a1aa">${esc(fillTokens(route.intro))}</p>` +
    summary.map((p) => `<p style="color:#d4d4d8">${esc(fillTokens(p))}</p>`).join('') +
    `<ul style="color:#f4f4f5;padding-left:20px">${route.bullets.map((b) => `<li>${esc(fillTokens(b))}</li>`).join('')}</ul>` +
    `<nav aria-label="ZeroBox sections" style="margin-top:24px">${linkList(links)}</nav>` +
    exploreBlock(route) +
    `</div>`
  );
}

// ---- Route pages ----
// The first-run tour never starts on these (see isFirstRunTourExcludedPath), so they get no static welcome card.
const WELCOME_SKIP_ROUTES = new Set(['/notes/', '/oscp-points-calculator/', '/exam/']);
const NOINDEX_ROUTES = new Set(['/tracker/', '/methodology/', '/notes/', '/vault/', '/analytics/', '/writeup/', '/exam/', '/cheatsheets/', '/reverse-shell/']);
let written = 0;
for (const route of routes) {
  const url = ORIGIN + route.path;
  let html = shell;
  html = setTag(html, /<title>[\s\S]*?<\/title>/, `<title>${esc(route.title)}</title>`, '<title>');
  html = setTag(html, /<meta name="description"[^>]*>/, `<meta name="description" content="${esc(route.description)}" />`, 'meta description');
  html = setTag(html, /<link rel="canonical"[^>]*>/, `<link rel="canonical" href="${url}" />`, 'canonical');
  html = setTag(html, /<meta property="og:url"[^>]*>/, `<meta property="og:url" content="${url}" />`, 'og:url');
  html = setTag(html, /<meta property="og:title"[^>]*>/, `<meta property="og:title" content="${esc(route.title)}" />`, 'og:title');
  html = setTag(html, /<meta property="og:description"[^>]*>/, `<meta property="og:description" content="${esc(route.description)}" />`, 'og:description');
  html = setTag(html, /<meta name="twitter:url"[^>]*>/, `<meta name="twitter:url" content="${url}" />`, 'twitter:url');
  html = setTag(html, /<meta name="twitter:title"[^>]*>/, `<meta name="twitter:title" content="${esc(route.title)}" />`, 'twitter:title');
  html = setTag(html, /<meta name="twitter:description"[^>]*>/, `<meta name="twitter:description" content="${esc(route.description)}" />`, 'twitter:description');
  // Per-route share image (the shell carries the landing /og.png); routes without one keep it.
  const og = ogImageFor(route.path);
  if (og) {
    html = setTag(html, /<meta property="og:image"[^>]*>/, `<meta property="og:image" content="${ORIGIN}${og.file}" />`, 'og:image');
    html = setTag(html, /<meta property="og:image:alt"[^>]*>/, `<meta property="og:image:alt" content="${esc(og.alt)}" />`, 'og:image:alt');
    html = setTag(html, /<meta name="twitter:image"[^>]*>/, `<meta name="twitter:image" content="${ORIGIN}${og.file}" />`, 'twitter:image');
    html = setTag(html, /<meta name="twitter:image:alt"[^>]*>/, `<meta name="twitter:image:alt" content="${esc(og.alt)}" />`, 'twitter:image:alt');
  }
  // Keep the boot splash (from index.html) after the SEO block: hidden for no-JS users, shown by CSS under .js.
  html = setTag(html, ROOT_RE, `<div id="root">${staticBlock(route)}${splashHtml}</div>`, '<div id="root"> with boot splash');

  // Route-specific structured data: WebPage (part of the WebSite) + BreadcrumbList. The shell's own block stays untouched.
  const routeLd = webPageGraphLd({ path: route.path, name: route.title, description: route.description, crumbs: [['Home', '/'], [NAV_LABEL[route.path] || route.h1, route.path]] });
  const routeModified = ROUTE_DATE_SRC[route.path] ? gitDateOf(...ROUTE_DATE_SRC[route.path]) : '';
  if (routeModified) routeLd['@graph'].find((n) => n['@type'] === 'WebPage').dateModified = routeModified;
  html = setTag(html, /<\/head>/, `  <script type="application/ld+json">${jsonLd(routeLd)}</script>\n</head>`, '</head>');
  // The calculator is a standalone tool: describe it as a free WebApplication next to its WebPage graph.
  if (route.path === '/oscp-points-calculator/') {
    const calcLd = {
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      '@id': url + '#webapp',
      name: 'OSCP points calculator',
      url,
      description: route.description,
      applicationCategory: 'EducationalApplication',
      operatingSystem: 'Any',
      browserRequirements: 'Requires JavaScript and modern browser',
      inLanguage: 'en',
      isAccessibleForFree: true,
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      isPartOf: { '@id': ORIGIN + '/#website' },
    };
    const calcFaqLd = {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: CALC_FAQ.map((item) => ({
        '@type': 'Question',
        name: item.q,
        acceptedAnswer: { '@type': 'Answer', text: item.a },
      })),
    };
    html = setTag(
      html,
      /<\/head>/,
      `  <script type="application/ld+json">${jsonLd(calcLd)}</script>\n  <script type="application/ld+json">${jsonLd(calcFaqLd)}</script>\n</head>`,
      '</head>'
    );
  }

  // App surfaces (interactive SPA workspaces) stay out of the index while keeping link discovery open; static content hubs are indexable.
  if (NOINDEX_ROUTES.has(route.path)) html = html.replace('</head>', '    <meta name="robots" content="noindex,follow">\n  </head>');

  // First-visit welcome card painted from HTML (hidden unless the head gate finds a first visit). Not on routes the tour skips.
  if (!WELCOME_SKIP_ROUTES.has(route.path)) html = injectWelcome(html);

  const outDir = path.join(distDir, route.path.replace(/^\/|\/$/g, ''));
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'index.html'), html, 'utf8');
  written++;
}

// ---- Landing page ----
// One description for <meta name="description">, og:description and twitter:description (kept at 155 chars or fewer).
const META_DESC = 'Free offline CTF tracker for Hack The Box, TryHackMe, Proving Grounds and VulnHub, with an OSCP exam simulator, cheatsheets and a report template.';
if (META_DESC.length > 155) throw new Error(`prerender: landing description is ${META_DESC.length} chars (max 155)`);
const { ctf: CTF_MACHINES, guided: GUIDED_LABS } = model.catalogCounts;
const EXAM_TRACKS = model.examTracks;
const OTHER_TRACKS = EXAM_TRACKS.filter((t) => t !== 'OSCP');
const FAQ = [
  ['Is ZeroBox free?', 'Yes. ZeroBox is free to use in your browser with no signup. The source is public on GitHub under the ZeroBox Source-Available Non-Commercial License (ZNSL 1.0).'],
  ['Does ZeroBox work offline?', 'Yes. After your first visit a service worker caches the app, so it keeps working completely offline. There is no backend, the app has no telemetry, and your data stays on your device.'],
  ['Where is my data stored?', 'Only in your own browser, in LocalStorage and IndexedDB. Nothing is uploaded to a server. Clearing site data erases it, so use the built-in JSON backup and restore to keep a copy.'],
  ['What is a CTF tracker?', 'A CTF tracker is a place to log the machines and challenges you work on, with each target\'s status, IP address, notes, credentials and flags. ZeroBox is a free CTF tracker with Kanban, table, grid and attack graph views that runs in your browser and works offline.'],
  ['Which platforms and machines are supported?', `ZeroBox ships with a pre-loaded catalog of ${nf.format(CTF_MACHINES)} CTF machines across Hack The Box, TryHackMe, Proving Grounds and VulnHub${GUIDED_LABS > 0 ? `, plus ${GUIDED_LABS} guided labs` : ""}. It also has ${model.proLabs.length} Pro Lab presets, such as Dante, Zephyr and Offshore, that fill in only the public lab name, difficulty and official link when you add a Pro Lab as your own target. You can also add custom targets for any other lab or live CTF. Progress is tracked locally because ZeroBox does not connect to external accounts.`],
  ['Which certification exams can I simulate?', `The exam simulator includes timed practice for ${EXAM_TRACKS.length} tracks: ${listAnd(model.examTrackDurations)}, with live clocks, point burndown against pass thresholds, rabbit-hole warnings, proof uploads and exportable submission reports.`],
  ['Does ZeroBox comply with Hack The Box rules for active machines and Pro Labs?', 'Yes. ZeroBox strictly enforces Hack The Box Acceptable Use Policy (AUP §8.2). Active seasonal machines and enterprise Pro Labs are limited to public listing metadata (name, scope/host count, difficulty, and official link). Walkthroughs, attack vectors, intel hints, flags, and writeups are strictly excluded. ZeroBox operates entirely offline in your browser and transmits no network telemetry.'],
  ['Is there a desktop app?', 'Yes. Desktop installers are published on GitHub Releases, and you can also build the Tauri app from source using the instructions in the GitHub README.'],
];

const CARD_DESC = {
  '/tracker/': 'CTF progress tracker: Kanban, table, grid and attack graph board for Hack The Box, TryHackMe, Proving Grounds and VulnHub machines.',
  '/methodology/': `${model.phaseCountWord}-phase attack lifecycle with copyable commands.`,
  '/reverse-shell/': 'Reverse shell generator that fills in your LHOST and LPORT.',
  '/cheatsheets/': 'Interactive pentest cheatsheets with dynamic LHOST, LPORT and IP substitution.',
  '/notes/': 'Notes app for your own Obsidian vault, with wikilinks and a private local vault.',
  '/exam/': `OSCP exam simulator with ${listAnd(OTHER_TRACKS)} tracks and scoring.`,
  '/writeup/': 'CTF writeup and report editor with templates, live preview and export.',
  '/analytics/': 'Skill radar, activity heatmap and benchmarks.',
  '/vault/': 'Credentials, flags and hashes from every target.',
};

// Tool routes listed in the landing "Browse" list instead of the fixed module card grid.
const LANDING_CARD_SKIP = new Set(['/oscp-points-calculator/']);

const { siteHeader, siteFooter, fontPreloadTags, ICON, REPO, LINKEDIN } = require('./lib/layout.cjs');
const cards = routes
  .filter((r) => !LANDING_CARD_SKIP.has(r.path))
  .map(
    (r) =>
      `          <a class="mod" href="${esc(r.path)}"><h3><span>${esc(NAV_LABEL[r.path] || r.h1)}</span>${ICON.arrow}</h3><p>${esc(CARD_DESC[r.path] || r.description)}</p></a>`
  )
  .join('\n');

const faqHtml = FAQ.map(([q, a], i) => `        <details${i === 0 ? ' open' : ''}><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('\n');

const faqLd = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: FAQ.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
};

const { organizationLd, websiteLd, REPO: REPO_URL } = require('./lib/layout.cjs');
const webAppLd = {
  '@context': 'https://schema.org',
  '@graph': [
    organizationLd(),
    websiteLd(),
    personLd(),
    {
      '@type': 'WebApplication',
      '@id': ORIGIN + '/#webapp',
      name: 'ZeroBox',
      alternateName: ['ZeroBox CTF Tracker', 'CTF Tracker'],
      url: ORIGIN + '/',
      license: REPO_URL + '/blob/main/LICENSE',
      applicationCategory: 'SecurityApplication',
      operatingSystem: 'Web browser, Windows',
      downloadUrl: REPO_URL + '/releases/latest',
      sameAs: [REPO_URL],
      browserRequirements: 'Requires JavaScript and modern browser',
      description:
        'Free offline CTF tracker for Hack The Box, TryHackMe, Proving Grounds, VulnHub and OSCP/CPTS prep with a Kanban board, reverse shell cheatsheet and 24h OSCP exam simulator.',
      keywords: 'CTF tracker, HTB tracker, Hack The Box tracker, TryHackMe tracker, OSCP tracker, OSCP exam simulator, CTF progress tracker, pentest notes, CPTS',
      featureList: [
        'Kanban, table, grid and attack graph CTF tracker for Hack The Box, TryHackMe, Proving Grounds and VulnHub machines',
        `${model.examTracksList} exam simulator with scoring and pacing`,
        'Attack graph of hosts, services and credentials',
        'Multi-host nmap XML import',
        'Evidence vault for credentials, hashes and flags',
        'Reverse shell and pentest cheatsheets with LHOST and LPORT filled in',
        'Pentest methodology checklist',
        'Markdown writeup and report editor',
        'Obsidian-style pentest notes with a private local vault',
        'Works offline, with data stored in your browser',
      ],
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      author: { '@id': PERSON_ID },
    },
    {
      '@type': 'ItemList',
      name: 'ZeroBox Modules',
      itemListElement: routes.map((r, i) => ({
        '@type': 'SiteNavigationElement',
        position: i + 1,
        name: NAV_LABEL[r.path] || r.h1,
        url: ORIGIN + r.path,
        description: CARD_DESC[r.path] || r.description,
      })),
    },
  ],
};

// Screenshot
const shotSrc = path.join(rootDir, '.github', 'assets', 'screenshot.png');
let shotW = 1600;
let shotH = 900;
if (fs.existsSync(shotSrc)) {
  const buf = fs.readFileSync(shotSrc);
  shotW = buf.readUInt32BE(16);
  shotH = buf.readUInt32BE(20);
  fs.mkdirSync(path.join(distDir, 'images'), { recursive: true });
  fs.copyFileSync(shotSrc, path.join(distDir, 'images', 'screenshot.png'));
} else {
  console.warn('prerender: .github/assets/screenshot.png missing');
}

// ---- Landing images, proof strip and guide list (counts come from the content model, never hardcoded) ----
// Landing screenshots: scripts/templates/landing-shots.json ([{name, alt, width, height, srcset:[{src,w}]}]) when present,
// otherwise every slot falls back to /images/screenshot.png so the page works before and after the shots land.
// Slots: hero-app (hero window), burn-chart (hero pacing card), graph, table, vault, exam. A missing entry falls back, it never throws.
let shotList = [];
try {
  shotList = JSON.parse(fs.readFileSync(path.join(__dirname, 'templates', 'landing-shots.json'), 'utf8'));
} catch {
  shotList = [];
}
const shotByName = Object.fromEntries((Array.isArray(shotList) ? shotList : []).map((s) => [s.name, s]));
const hasShot = (s) => s && Array.isArray(s.srcset) && s.srcset.length > 0;
// Rendered width of the hero window: 55% of >=1500px wrap >=1920 (~820px), >=1320px wrap >=1440 (~720px), 490px >=1100, 400px >=900, 320px >=640, then stacked.
// Under 640px the image is shown zoomed inside a fixed-ratio crop (.crop-hero, 40-landing.css, zoom 1.25), so the phone slot asks for 1.25x the column width.
const HERO_SIZES = '(min-width:1920px) 820px,(min-width:1440px) 720px,(min-width:1100px) 490px,(min-width:900px) 400px,(min-width:640px) 320px,calc((100vw - 32px) * 1.25)';
const srcsetOf = (s) => s.srcset.map((x) => `${x.src} ${x.w}w`).join(', ');
const srcOf = (s) => s.srcset.reduce((a, b) => (b.w > a.w ? b : a)).src;

const SHOT_ALT = {
  'hero-app': 'ZeroBox CTF tracker kanban board of Hack The Box and TryHackMe machines',
  'burn-chart': 'ZeroBox exam burn-down chart against the 70 point pass line',
  graph: 'ZeroBox attack graph after Auto layout',
  table: 'ZeroBox CTF tracker table view with rows selected',
  vault: 'ZeroBox pentest evidence vault rows',
  exam: 'ZeroBox OSCP exam simulator countdown and target view',
};

function shotImg(name, { sizes, eager = false, cls = '', alt } = {}) {
  const s = shotByName[name];
  const real = hasShot(s);
  const multi = real && s.srcset.length > 1;
  const attrs = [
    cls ? `class="${cls}"` : '',
    `src="${esc(real ? srcOf(s) : '/images/screenshot.png')}"`,
    multi ? `srcset="${esc(srcsetOf(s))}"` : '',
    multi && sizes ? `sizes="${esc(sizes)}"` : '',
    alt === '' ? 'aria-hidden="true"' : '',
    `width="${real ? s.width : shotW}"`,
    `height="${real ? s.height : shotH}"`,
    `alt="${esc(alt !== undefined ? alt : real && s.alt ? s.alt : SHOT_ALT[name])}"`,
    eager === 'high' || eager === true ? 'fetchpriority="high" decoding="async"' : eager ? 'loading="eager" decoding="async"' : 'loading="lazy" decoding="async"',
  ].filter(Boolean);
  return `<img ${attrs.join(' ')} />`;
}

// Hero scene: the app window (`hero-app`, browser chrome built in HTML/CSS) with an "Exam pacing" card (`burn-chart`) on its corner.
// Exactly two images at every width, no art direction: the same file is used everywhere. Only the window image is fetchpriority=high (the LCP element).
function heroPicture() {
  return shotImg('hero-app', { sizes: HERO_SIZES, eager: true });
}

// Single preload for the hero image.
function heroPreload() {
  const s = shotByName['hero-app'];
  if (!hasShot(s)) return '  <link rel="preload" as="image" href="/images/screenshot.png" fetchpriority="high" />';
  if (s.srcset.length === 1) return `  <link rel="preload" as="image" href="${esc(srcOf(s))}" fetchpriority="high" />`;
  return `  <link rel="preload" as="image" imagesrcset="${esc(srcsetOf(s))}" imagesizes="${esc(HERO_SIZES)}" fetchpriority="high" />`;
}

// Pacing card image (decorative, eager but not high priority so it never competes with the LCP image), else the exam shot.
// Card width: 430px >=1920, 360px >=1440, 280px >=1100, 240px >=900, 200px >=640, then 62% of the (max 420px) media column, capped at 230px.
const HUD_SIZES = '(min-width:1920px) 430px,(min-width:1440px) 360px,(min-width:1100px) 280px,(min-width:900px) 240px,(min-width:640px) 200px,min(calc((100vw - 32px) * .62),230px)';
const heroHud = () =>
  hasShot(shotByName['burn-chart'])
    ? shotImg('burn-chart', { sizes: HUD_SIZES, alt: 'Exam pacing card: burn-down of points left against the time remaining', eager: 'low' })
    : shotImg('exam', { sizes: HUD_SIZES, alt: '', eager: 'low' });

// The repo publishes releases (checked with gh release list), so the desktop CTA goes straight to the latest one.
const DESKTOP_HREF = REPO + '/releases/latest';

const proofItem = (value, label) => `          <li><span class="num">${esc(value)}</span><span class="lbl">${esc(label)}</span></li>`;
const proofStrip = [
  proofItem(nf.format(CTF_MACHINES), 'machines cataloged'),
  proofItem(nf.format(model.shellAvailableCount), 'reverse shells'),
  proofItem(String(EXAM_TRACKS.length), 'exam tracks'),
  `          <li class="proof-text"><span class="num">No account</span><a class="link-arrow" href="/privacy/">Runs offline in your browser${ICON.arrow}</a></li>`,
].join('\n');

const TECH_HUB_COUNT = getTechSlugs().size;

// [href, title, description, count]; count is optional (mono figure after the title, with its unit).
const GUIDES = [
  ['/machines/', 'HTB, TryHackMe, PG & VulnHub machine catalog', `${model.machines.filter((m) => m.hasPage).length} solved attack paths, plus a directory of HTB, THM, PG and VulnHub boxes.`, `${nf.format(CTF_MACHINES)} boxes`],
  ['/oscp-exam-simulator/', 'OSCP exam simulator', 'Timed 7-track exam rulesets, live burndown pacing, rabbit-hole alerts and evidence capture.', `${model.examTrackCount} tracks`],
  ['/revshells/', 'Reverse shell cheat sheet', 'One-liners for Bash, Python, PHP, PowerShell and more.', `${nf.format(model.shellAvailableCount)} shells`],
  ['/methodology-guide/', 'Pentest methodology', 'From host discovery to post-exploitation.', `${model.phases.length} phases`],
  ['/cheatsheet-library/', 'OSCP and CTF cheatsheets', 'Recon, web, privesc, Active Directory, pivoting.', `${model.topics.length} topics`],
  ['/oscp-like-machines/', 'OSCP-like machines', 'HTB and THM boxes for OSCP prep, grouped by difficulty.', `${model.machines.filter((m) => (m.certifications || []).includes('OSCP')).length} boxes`],
  ['/techniques/', 'Pentest techniques', 'Active Directory, SQL injection, privilege escalation and pivoting, with commands and practice machines.', `${TECH_HUB_COUNT} hubs`],
  ['/pentest-notes/', 'Pentest methodology notes', 'Short general notes with commands.', `${model.notes.length} notes`],
  ['/oscp-points-calculator/', 'OSCP points calculator', 'Tick your flags and see your total against the pass mark.', ''],
];
// Long-form guides from scripts/lib/guides.cjs (none when the file is absent). Short card copy per path; the
// guide's own description is the fallback for any guide added later.
const GUIDE_CARD = {
  '/oscp-exam-scoring-and-time-budget/': ['OSCP exam scoring and time budget', 'Dec 1 scaled scoring (100-500, 400 to pass), 70/100 legacy rules and a 24h plan.'],
  '/tj-null-list/': ['TJ Null OSCP list tracker', 'What the list is, how to work it, and the HTB and Proving Grounds boxes from it you can track.'],
  '/oscp-report-template/': ['OSCP report template', 'A Markdown report skeleton with a finding template and a CVSS 3.1 example.'],
  '/htb-progress-tracker/': ['HTB & OSCP study tracker vs spreadsheets', 'What the platforms do not track across HTB, THM, PG and VulnHub, and an offline workflow that fills the gap.'],
  '/cpts-exam-guide/': ['HTB CPTS exam guide', 'Exam format, flags, passing requirement and a day-by-day pacing plan.'],
  '/htb-vs-tryhackme/': ['HTB vs TryHackMe comparison', 'Catalog numbers by OS, difficulty and OSCP tags to choose the right platform.'],
  '/htb-pro-labs-guide/': ['HTB Pro Labs comparison guide', 'Compare all official multi-host Pro Labs by hosts, flags, difficulty and exam fit.'],
  '/oscp-vs-cpts/': ['OSCP vs CPTS comparison', 'Exam length, 100-500 scaled scoring vs CPTS flags, report deadlines and renewal rules.'],
};
const certCount = (cert) => model.machines.filter((m) => (m.certifications || []).includes(cert)).length;
const TRACK_CHIPS = [
  ['/tj-null-list/', 'TJ Null OSCP list'],
  ['/oscp-like-machines/', `OSCP-like (${certCount('OSCP')})`],
  ['/cpts-like-machines/', `CPTS-like (${certCount('CPTS')})`],
  ['/ippsec-cpts-machines/', `IppSec CPTS (${certCount('IppSec-CPTS')})`],
  ['/active-directory-machines/', `Active Directory (${certCount('Active-Directory')})`],
  ['/osep-like-machines/', `OSEP-like (${certCount('OSEP')})`],
  ['/htb-starting-point-machines/', `HTB Starting Point (${certCount('HTB-Starting-Point')})`],
  ['/htb-pro-labs-guide/', `HTB Pro Labs (${(model.proLabs || []).length})`],
]
  .map(([href, label]) => `        <a href="${href}">${esc(label)}</a>`)
  .join('\n');
const guidePages = getGuides();
for (const g of guidePages) {
  const [t, d] = GUIDE_CARD[g.path] || [g.title, g.description];
  GUIDES.push([g.path, t, d, '']);
}
const hasGuide = (p) => guidePages.some((g) => g.path === p);
// One line in the exam section pointing at the scoring and report guides (empty when they are absent).
const examGuides =
  hasGuide('/oscp-exam-scoring-and-time-budget/') && hasGuide('/oscp-report-template/')
    ? '        <p>Planning your 24 hours? Read the <a href="/oscp-exam-scoring-and-time-budget/">OSCP scoring and time budget guide</a>, review the <a href="/oscp-exam-simulator/">exam simulator rulesets</a>, score flags with the <a href="/oscp-points-calculator/">OSCP points calculator</a>, and start your write-up from the <a href="/oscp-report-template/">OSCP report template</a>.' + (hasGuide('/cpts-exam-guide/') ? ' Working toward CPTS? See the <a href="/cpts-exam-guide/">HTB CPTS exam guide</a> or compare <a href="/oscp-vs-cpts/">OSCP vs CPTS</a>.' : '') + '</p>'
    : '';
const guideList = GUIDES.map(
  ([h, t, d, n]) =>
    `          <li><a href="${h}"><span class="g-h"><span class="g-t">${esc(t)}</span>${n ? `<span class="g-n">${esc(n)}</span>` : ''}</span><span class="g-d">${esc(d)}</span></a></li>`
).join('\n');

let landing = fs.readFileSync(path.join(__dirname, 'templates', 'landing.html'), 'utf8');
const subs = {
  '{{CSS_HREF}}': CSS_HREF,
  '{{THEME_SCRIPT}}': THEME_SCRIPT,
  '{{FONT_PRELOAD}}': fontPreloadTags(),
  '{{HERO_PRELOAD}}': heroPreload(),
  '{{SITE_HEADER}}': siteHeader({ current: '/' }),
  '{{SITE_FOOTER}}': siteFooter({ analyticsNote: analyticsNote() }),
  '{{IMG_HERO}}': heroPicture(),
  '{{IMG_HUD}}': heroHud(),
  '{{IMG_GRAPH}}': shotImg('graph', { sizes: '(min-width:1920px) 1500px,(min-width:1440px) 1320px,(min-width:1152px) 1120px,(min-width:640px) calc(100vw - 32px),calc((100vw - 32px) * 2.2)' }),
  '{{IMG_TABLE}}': shotImg('table', { sizes: '(min-width:1920px) 862px,(min-width:1440px) 760px,(min-width:1152px) 643px,(min-width:900px) 58vw,(min-width:640px) calc(100vw - 32px),calc((100vw - 32px) * 1.5)' }),
  '{{IMG_VAULT}}': shotImg('vault', { sizes: '(min-width:1920px) 606px,(min-width:1440px) 536px,(min-width:1152px) 453px,(min-width:900px) 41vw,(min-width:640px) calc(100vw - 32px),calc((100vw - 32px) * 1.4)' }),
  '{{IMG_EXAM}}': shotImg('exam', { sizes: '(min-width:1920px) 835px,(min-width:1440px) 742px,(min-width:1152px) 625px,(min-width:900px) 58vw,(min-width:640px) calc(100vw - 32px),calc((100vw - 32px) * 1.5)' }),
  '{{EXAM_TRACKS_LIST}}': esc(model.examTracksList),
  '{{ICON_ARROW}}': ICON.arrow,
  '{{ICON_GITHUB}}': ICON.github,
  '{{ICON_LINKEDIN}}': ICON.linkedin,
  '{{LINKEDIN_HREF}}': LINKEDIN,
  '{{REPO_HREF}}': REPO,
  '{{ICON_EXT}}': ICON.ext,
  '{{DESKTOP_HREF}}': DESKTOP_HREF,
  '{{PROOF_STRIP}}': proofStrip,
  '{{TRACK_PILLS}}': EXAM_TRACKS.map((t) => `<li>${esc(t)}</li>`).join(''),
  '{{FEATURE_CARDS}}': cards,
  '{{TRACK_CHIPS}}': TRACK_CHIPS,
  '{{BROWSE_CARDS}}': guideList,
  '{{META_DESC}}': esc(META_DESC),
  '{{EXAM_GUIDES}}': examGuides,
  '{{FAQ_HTML}}': faqHtml,
  '{{FAQ_JSONLD}}': jsonLd(faqLd),
  '{{WEBAPP_JSONLD}}': jsonLd(webAppLd),
  '{{ANALYTICS_NOTE}}': analyticsNote(),
  '{{UPDATED_DATE}}': gitDateOf('scripts/templates/landing.html', 'scripts/prerender.cjs'),
  '{{SHOT_W}}': String(shotW),
  '{{SHOT_H}}': String(shotH),
};
for (const [k, v] of Object.entries(subs)) landing = landing.split(k).join(v);
landing = landing.replace('<html lang="en">', '<html lang="en" data-zerobox-landing>');
if (/\{\{[A-Z_]+\}\}/.test(landing)) throw new Error('prerender: unreplaced placeholder in landing template');
fs.writeFileSync(path.join(distDir, 'index.html'), injectBeacon(landing), 'utf8');

console.log(`✓ Prerender: app-shell.html, ${written} route pages, static landing page`);

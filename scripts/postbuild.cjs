const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const targetArg = process.argv[2] || 'dist';
const distDir = path.resolve(rootDir, targetArg);
const isTauriDist = path.basename(distDir) === 'dist-tauri';

if (!distDir.startsWith(rootDir + path.sep)) {
  console.error(`Error: invalid build output directory "${targetArg}".`);
  process.exit(1);
}

if (!fs.existsSync(distDir)) {
  console.error(`Error: ${targetArg} directory does not exist.`);
  process.exit(1);
}

// 1 & 2. Web-only GitHub Pages / SPA static fallback files (skip for Tauri desktop dist)
if (!isTauriDist) {
  // Interim dist/404.html (copy of the SPA shell). scripts/gen-content-pages.cjs replaces it with the designed 404 page,
  // whose /404.js boots the app shell for client routes such as /target/<id>.
  const distIndex = path.join(distDir, 'index.html');
  const dist404 = path.join(distDir, '404.html');
  if (fs.existsSync(distIndex)) {
    // The 404 copy is only an SPA fallback for deep links; keep it out of search indexes.
    const html = fs.readFileSync(distIndex, 'utf8').replace(/\s*<link rel="canonical"[^>]*>/, '');
    const noindex = '<meta name="robots" content="noindex">';
    const html404 = html.includes('</head>') ? html.replace('</head>', `    ${noindex}\n  </head>`) : noindex + html;
    fs.writeFileSync(dist404, html404, 'utf8');
  }

  // Ensure .nojekyll exists in dist for GitHub Pages asset resolution
  const distNoJekyll = path.join(distDir, '.nojekyll');
  if (!fs.existsSync(distNoJekyll)) {
    fs.writeFileSync(distNoJekyll, '', 'utf8');
  }
}

// 3. Mirror favicon and icon assets into dist (omit web-only manifest/maskable/logo.png in Tauri dist)
const baseIcons = [
  'favicon.ico',
  'favicon.png',
  'favicon-32x32.png',
  'favicon-16x16.png',
  'apple-touch-icon.png',
  'icon-192.png',
  'icon-512.png',
  'favicon-zerobox.png',
  'favicon-htb.png',
  'favicon-offsec.png',
  'favicon-midnight.png',
  'favicon-oled.png',
  'logo-zerobox.webp',
  'logo-htb.webp',
  'logo-offsec.webp',
  'logo-midnight.webp',
  'logo-oled.webp',
];
const webOnlyIcons = [
  'icon-maskable-192.png',
  'icon-maskable-512.png',
  'manifest.webmanifest',
  'logo.png',
];
const iconFiles = isTauriDist ? baseIcons : [...baseIcons, ...webOnlyIcons];

const distAssetsDir = path.join(distDir, 'assets');
if (!fs.existsSync(distAssetsDir)) {
  fs.mkdirSync(distAssetsDir, { recursive: true });
}

iconFiles.forEach((file) => {
  const srcPub = path.join(rootDir, 'public', file);
  if (fs.existsSync(srcPub)) {
    fs.copyFileSync(srcPub, path.join(distDir, file));
  }
});
console.log(`✓ Mirrored all icon and favicon variants into ${targetArg} and ${targetArg}/assets`);

// 3b. Prune web-only SEO, OG, PWA, and local promo video assets copied from public/ into dist-tauri
if (isTauriDist) {
  const pruneDirs = ['videos', 'og', path.join('images', 'landing'), 'docs'];
  const pruneFiles = [
    'sw.js',
    '404.html',
    '404.js',
    'sitemap.xml',
    'robots.txt',
    'CNAME',
    'llms.txt',
    'llms-full.txt',
    'table-filter.js',
    'revshells-filter.js',
    'vars-bar.js',
    'copy-code.js',
    'local-progress.js',
    'machines-redirect.js',
    'theme.js',
    'og.png',
    'open-blue-box.png',
    'logo.png',
    'icon-maskable-192.png',
    'icon-maskable-512.png',
    'manifest.webmanifest',
  ];
  let prunedCount = 0;
  for (const relDir of pruneDirs) {
    const full = path.join(distDir, relDir);
    if (fs.existsSync(full)) {
      fs.rmSync(full, { recursive: true, force: true });
      prunedCount++;
    }
  }
  for (const relFile of pruneFiles) {
    const full = path.join(distDir, relFile);
    if (fs.existsSync(full)) {
      fs.rmSync(full, { force: true });
      prunedCount++;
    }
  }
  // Remove any Google Search Console verification HTML files or empty images/ dir
  for (const entry of fs.readdirSync(distDir)) {
    if (/^google[0-9a-f]+\.html$/i.test(entry)) {
      fs.rmSync(path.join(distDir, entry), { force: true });
      prunedCount++;
    }
  }
  const imagesDir = path.join(distDir, 'images');
  if (fs.existsSync(imagesDir) && fs.readdirSync(imagesDir).length === 0) {
    fs.rmdirSync(imagesDir);
  }
  const tauriIndexHtml = path.join(distDir, 'index.html');
  if (fs.existsSync(tauriIndexHtml)) {
    const html = fs.readFileSync(tauriIndexHtml, 'utf8');
    const stripped = html.replace(/<link\b[^>]*\brel=(["'])manifest\1[^>]*>\s*/gi, '');
    if (stripped !== html) {
      fs.writeFileSync(tauriIndexHtml, stripped, 'utf8');
    }
  }
  console.log(`✓ Pruned ${prunedCount} web-only/video entries from ${targetArg} (preserving assets/ and fonts/)`);
}

// 4. Safety assertion: Ensure no .env, private keys, or sensitive files were ever copied to dist
const sensitiveNames = new Set(['.env', '.env.local', 'secrets.json', 'cpts-notes-vault-export.json']);
const isSensitiveFile = (name) =>
  sensitiveNames.has(name) || /^\.env(\.|$)/i.test(name) || /\.(key|pem|p12|pfx)$/i.test(name);

const scanSensitive = (dir) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      scanSensitive(full);
    } else if (isSensitiveFile(entry.name)) {
      console.error(`CRITICAL SECURITY FAILURE: ${path.relative(distDir, full)} found in dist! Deleting and aborting build!`);
      fs.unlinkSync(full);
      process.exit(1);
    }
  }
};
scanSensitive(distDir);

console.log('✓ Security check passed: zero sensitive/env files in build outputs');
console.log('✓ Post-build static bundle preparation complete.');

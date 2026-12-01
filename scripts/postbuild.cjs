const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const targetArg = process.argv[2] || 'dist';
const distDir = path.resolve(rootDir, targetArg);
if (!distDir.startsWith(rootDir + path.sep)) {
  console.error(`Error: invalid build output directory "${targetArg}".`);
  process.exit(1);
}

if (!fs.existsSync(distDir)) {
  console.error(`Error: ${targetArg} directory does not exist.`);
  process.exit(1);
}

// 1. Interim dist/404.html (copy of the SPA shell). scripts/gen-content-pages.cjs replaces it with the designed 404 page,
//    whose /404.js boots the app shell for client routes such as /target/<id>.
const distIndex = path.join(distDir, 'index.html');
const dist404 = path.join(distDir, '404.html');
if (fs.existsSync(distIndex)) {
  // The 404 copy is only an SPA fallback for deep links; keep it out of search indexes.
  const html = fs.readFileSync(distIndex, 'utf8').replace(/\s*<link rel="canonical"[^>]*>/, '');
  const noindex = '<meta name="robots" content="noindex">';
  const html404 = html.includes('</head>') ? html.replace('</head>', `    ${noindex}
  </head>`) : noindex + html;
  fs.writeFileSync(dist404, html404, 'utf8');
}

// 2. Ensure .nojekyll exists in dist for GitHub Pages asset resolution
const distNoJekyll = path.join(distDir, '.nojekyll');
if (!fs.existsSync(distNoJekyll)) {
  fs.writeFileSync(distNoJekyll, '', 'utf8');
}

// 3. Mirror all favicon and icon assets into dist
const iconFiles = [
  'favicon.ico',
  'favicon.png',
  'favicon-32x32.png',
  'favicon-16x16.png',
  'apple-touch-icon.png',
  'icon-192.png',
  'icon-512.png',
  'icon-maskable-192.png',
  'icon-maskable-512.png',
  'manifest.webmanifest',
  'favicon-zerobox.png',
  'favicon-htb.png',
  'favicon-offsec.png',
  'favicon-midnight.png',
  'favicon-oled.png',
  'logo.png',
  'logo-zerobox.webp',
  'logo-htb.webp',
  'logo-offsec.webp',
  'logo-midnight.webp',
  'logo-oled.webp'
];

const distAssetsDir = path.join(distDir, 'assets');
if (!fs.existsSync(distAssetsDir)) {
  fs.mkdirSync(distAssetsDir, { recursive: true });
}

iconFiles.forEach(file => {
  const srcPub = path.join(rootDir, 'public', file);
  if (fs.existsSync(srcPub)) {
    fs.copyFileSync(srcPub, path.join(distDir, file));
  }
});
console.log(`✓ Mirrored all icon and favicon variants into ${targetArg} and ${targetArg}/assets`);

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


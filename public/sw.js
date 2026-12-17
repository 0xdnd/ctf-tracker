// ZeroBox Tactical CTF Tracker — Offline Service Worker
// Versioned precache with offline SPA navigation fallback and zero external egress
// The build hash is injected by scripts/prerender.cjs from the shell asset list and app-shell.html.
const CACHE_VERSION = 'zerobox-' + /*__BUILD_HASH__*/'dev';
// /app-shell.html is the SPA shell emitted by scripts/prerender.cjs; / is the static landing page.
const APP_SHELL = '/app-shell.html';
// Hashed JS/CSS referenced by the shell; scripts/prerender.cjs replaces the placeholder at build time.
const SHELL_ASSETS = /*__SHELL_ASSETS__*/[];
const CORE_SHELL = ['/', APP_SHELL, '/manifest.webmanifest', ...SHELL_ASSETS];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_VERSION);
      await cache.addAll(CORE_SHELL);
    })()
  );
});

// A waiting worker only takes over when the page asks (user clicked Reload in the update toast).
self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // Clean up only our old ZeroBox versioned caches
      const keys = await caches.keys();
      for (const key of keys) {
        if (key.startsWith('zerobox-') && key !== CACHE_VERSION) {
          await caches.delete(key);
        }
      }
      await self.clients.claim();
    })()
  );
});

self.addEventListener('fetch', (event) => {
  // Only cache GET requests (leave POST/PUT/DELETE/HEAD untouched)
  if (event.request.method !== 'GET') {
    return;
  }

  const url = new URL(event.request.url);

  // Strict Zero-Egress Air-Gap invariant: Never intercept or proxy cross-origin requests
  if (url.origin !== location.origin) {
    return;
  }

  // Navigations: network-first, cached under their own URL; offline falls back to that URL, then the app shell
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          if (response.ok) {
            // Clone synchronously, before the body is handed to the page
            const pageCopy = response.clone();
            event.waitUntil(
              caches.open(CACHE_VERSION).then((cache) => cache.put(event.request, pageCopy))
            );
          }
          return response;
        })
        .catch(async () => {
          const exact = await caches.match(event.request);
          if (exact) return exact;
          // App routes fall back to the SPA shell; the landing page (/) falls back to its own copy first
          const isLanding = url.pathname === '/' || url.pathname === '/index.html';
          const cached = isLanding
            ? (await caches.match('/')) || (await caches.match(APP_SHELL))
            : await caches.match(APP_SHELL);
          return cached || Response.error();
        })
    );
    return;
  }

  // Same-origin asset caching:
  // Hashed build assets in /assets/ are immutable -> strict Cache-First (no redundant fetch on hit)
  // Other resources -> Stale-While-Revalidate
  event.respondWith(
    caches.match(event.request).then((hit) => {
      if (url.pathname.includes('/assets/') && hit) {
        return hit;
      }

      const fetchPromise = fetch(event.request)
        .then((response) => {
          if (response.ok) {
            const clone = response.clone();
            event.waitUntil(
              caches.open(CACHE_VERSION).then((cache) => cache.put(event.request, clone))
            );
          }
          return response;
        })
        .catch(() => hit || Response.error());

      if (hit) {
        event.waitUntil(fetchPromise);
        return hit;
      }
      return fetchPromise;
    })
  );
});

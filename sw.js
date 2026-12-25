const CACHE_NAME = 'udens-uzskaite-v5';

const CORE_REL_PATHS = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './manifest.json'
];

const ICON_REL_PATHS = [
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-192.png',
  './icon-maskable-512.png',
  './apple-touch-icon.png',
  './favicon-32x32.png'
];

const ALL_REL_PATHS = CORE_REL_PATHS.concat(ICON_REL_PATHS);

function getAllowedMaps() {
  const scope = self.registration.scope;
  const coreSet = new Set(CORE_REL_PATHS.map((p) => new URL(p, scope).href));
  const iconSet = new Set(ICON_REL_PATHS.map((p) => new URL(p, scope).href));
  return { coreSet, iconSet };
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ALL_REL_PATHS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const reqUrl = new URL(event.request.url);
  if (reqUrl.origin !== self.location.origin) return;

  // Strip query/hash when checking strict allowlist
  const cleanHref = reqUrl.origin + reqUrl.pathname;
  const { coreSet, iconSet } = getAllowedMaps();

  const isNavigation = event.request.mode === 'navigate';
  const isCore = coreSet.has(cleanHref);
  const isIcon = iconSet.has(cleanHref);

  // Ignore any request outside our strict application allowlist
  if (!isNavigation && !isCore && !isIcon) return;

  // Unified Network-First for HTML, CSS, JS, and Manifest to prevent version skew
  if (isNavigation || isCore) {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          if (response && response.status === 200 && response.type === 'basic') {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(cleanHref, clone));
          }
          return response;
        })
        .catch(() =>
          caches.match(cleanHref).then((cached) => cached || caches.match(new URL('./index.html', self.registration.scope).href))
        )
    );
    return;
  }

  // Cache-First for allowlisted static icons
  if (isIcon) {
    event.respondWith(
      caches.match(cleanHref).then((cached) => {
        if (cached) return cached;
        return fetch(event.request).then((response) => {
          if (response && response.status === 200 && response.type === 'basic') {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(cleanHref, clone));
          }
          return response;
        });
      })
    );
  }
});

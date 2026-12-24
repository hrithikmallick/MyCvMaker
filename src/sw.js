// Service worker template: vite.config.ts fills in VERSION and FILES (every built file) and emits it as sw.js.
// Drafts live in IndexedDB, so caching the app files is all the app needs to work offline.
const VERSION = '__VERSION__'
const FILES = __FILES__
const CACHE = `mycvmaker-${VERSION}`

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES)))
})

// A new version activates once no open tab uses the old one, so a page never mixes files from two builds.
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(key => key.startsWith('mycvmaker-') && key !== CACHE).map(key => caches.delete(key))))
    .then(() => self.clients.claim()))
})

self.addEventListener('fetch', event => {
  const { request } = event
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return
  if (request.mode === 'navigate') {
    // Prefer the live page so a new deployment shows up; use the cached page when offline.
    event.respondWith(fetch(request).catch(() => caches.match('index.html', { cacheName: CACHE, ignoreVary: true })))
    return
  }
  // ignoreVary: crossorigin script/style requests send Origin, which a 'Vary: Origin' response would otherwise refuse to match.
  event.respondWith(caches.match(request, { cacheName: CACHE, ignoreVary: true }).then(cached => cached ?? fetch(request)))
})

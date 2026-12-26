/* ==========================================================================
   NinLingo Service Worker (Offline-First PWA for GitHub Pages / Web)
   ========================================================================== */
const CACHE_NAME = 'ninlingo-v3.5';
const CORE_ASSETS = [
  './',
  './index.html',
  './style.css',
  './manifest.json',
  './icons/icon.svg',
  './icons/icon-192.png',
  './js/app.js',
  './js/state.js',
  './js/accounts.js',
  './js/cloud_api.js',
  './js/github_db.js',
  './js/speech.js',
  './js/ui.js',
  './js/views/dashboard.js',
  './js/views/phrases.js',
  './js/views/lesson.js',
  './js/views/pinyin.js',
  './js/views/listening.js',
  './js/views/speaking.js',
  './js/views/writing.js',
  './js/views/vocabulary.js',
  './js/views/grammar.js',
  './js/views/exams.js',
  './js/views/stories.js',
  './js/views/dictionary.js',
  './js/views/accounts.js',
  './js/views/auth_gate.js',
  './js/views/games.js',
  './js/views/passive.js',
  './data/lessons.json',
  './data/vocab.json',
  './data/hsk30.json',
  './data/phrases.json',
  './data/radicals.json',
  './data/stories.json',
  './data/grammar_hsk3.json',
  './data/audio.json',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS).catch(() => {}))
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
  const url = new URL(event.request.url);
  // Never intercept API calls, GitHub API, Google OAuth, or local MP3 streaming
  if (
    event.request.method !== 'GET' ||
    url.origin !== self.location.origin ||
    url.pathname.includes('/api/') ||
    url.pathname.includes('/mp3/')
  ) {
    return;
  }

  // Network-first for HTML/JS/CSS so updates arrive promptly; fallback to cache offline
  if (url.pathname.endsWith('.html') || url.pathname.endsWith('.js') || url.pathname.endsWith('.css') || url.pathname.endsWith('/')) {
    event.respondWith(
      fetch(event.request)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(event.request, copy));
          }
          return res;
        })
        .catch(() => caches.match(event.request))
    );
    return;
  }

  // Cache-first for static curriculum JSON and icons
  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(event.request, copy));
        }
        return res;
      });
    })
  );
});

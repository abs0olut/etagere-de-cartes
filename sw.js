/* Hors ligne. Change VERSION à chaque mise en ligne. */
const VERSION = 'etagere-3';
const FICHIERS = ['./', 'index.html', 'stockage.js', 'catalogue.js', 'scan.js', 'manifest.webmanifest', 'icone-180.png', 'icone-192.png', 'icone-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FICHIERS)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('etagere-') && x !== VERSION).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const u = new URL(e.request.url);
  if (u.origin !== location.origin && !/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) return;
  /* outils de lecture des photos : gros et stables, gardés après la première utilisation. Change le nom si tu les mets à jour. */
  if (u.origin === location.origin && u.pathname.includes('/lecture/')) return e.respondWith(caches.open('lecture-1').then(async c => await c.match(e.request) || fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; })));
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const k = r.clone(); caches.open(VERSION).then(c => c.put(e.request, k)); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: u.origin === location.origin }).then(r => r || Response.error())));
});

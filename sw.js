/* Hors ligne. Change VERSION à chaque mise en ligne. */
const VERSION = 'etagere-4';
const FICHIERS = ['./', 'index.html', 'stockage.js', 'visuels.js', 'images/adn.webp', 'images/arc.webp', 'images/balance.webp', 'images/ballon.webp', 'images/bouclier.webp', 'images/boule.webp', 'images/but.webp', 'images/cadeau.webp', 'images/cadenas.webp', 'images/choc.webp', 'images/comete.webp', 'images/coupe.webp', 'images/couronne.webp', 'images/dragon.webp', 'images/eclair.webp', 'images/eclats.webp', 'images/epees.webp', 'images/etoile.webp', 'images/fete.webp', 'images/feu.webp', 'images/feuille.webp', 'images/fleur.webp', 'images/flocon.webp', 'images/gemme.webp', 'images/glacon.webp', 'images/lune.webp', 'images/masques.webp', 'images/medaille.webp', 'images/nuage.webp', 'images/planete.webp', 'images/pousse.webp', 'images/rameau.webp', 'images/ruban.webp', 'images/sablier.webp', 'images/soleil.webp', 'images/spirale.webp', 'images/trefle.webp', 'images/vague.webp', 'images/volcan.webp', 'catalogue.js', 'scan.js', 'manifest.webmanifest', 'icone-180.png', 'icone-192.png', 'icone-512.png'];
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

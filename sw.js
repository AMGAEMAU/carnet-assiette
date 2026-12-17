// Service worker : l'application se charge sans réseau.
// Fichiers de l'appli : servis depuis le cache, mis à jour en arrière-plan.
// Données (Supabase, Open Food Facts) : jamais mises en cache ici, la base locale s'en charge.

const VERSION = 'carnet-assiette-v1.1.1';
const COQUILLE = [
  './', './index.html', './manifest.webmanifest', './css/app.css', './icons/icone.svg', './icons/icone-192.png',
  './js/main.js', './js/util.js', './js/store.js', './js/etat.js', './js/scoring.js', './js/coach.js', './js/bilans.js',
  './js/charts.js', './js/off.js', './js/scan.js', './js/photo.js', './js/ia.js', './js/export.js', './js/sync.js',
  './js/server/adapter.js', './js/server/supabase.js',
  './js/data/referentiels.js', './js/data/aliments-generiques.js', './js/data/exemple.js',
  './js/views/commun.js', './js/views/accueil.js', './js/views/aujourdhui.js', './js/views/ajouter.js', './js/views/tendances.js',
  './js/views/bilans.js', './js/views/ia.js', './js/views/profils.js', './js/views/reglages.js', './js/views/plus.js',
];
const EXTERNES_OK = ['fonts.googleapis.com', 'fonts.gstatic.com', 'cdn.jsdelivr.net'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(COQUILLE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const memeOrigine = url.origin === self.location.origin;
  if (!memeOrigine && !EXTERNES_OK.includes(url.hostname)) return;
  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const enCache = await cache.match(req, { ignoreSearch: memeOrigine });
    const reseau = fetch(req).then(r => { if (r && (r.ok || r.type === 'opaque')) cache.put(req, r.clone()); return r; }).catch(() => null);
    if (enCache) { e.waitUntil(reseau); return enCache; }
    const r = await reseau;
    if (r) return r;
    if (req.mode === 'navigate') return (await cache.match('./index.html')) || Response.error();
    return Response.error();
  })());
});

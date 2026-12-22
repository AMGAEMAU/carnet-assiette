// Service worker : l'application se charge sans réseau.
// Fichiers de l'appli : servis depuis le cache de la version, tous téléchargés ensemble à l'installation
// (sans passer par le cache HTTP), pour ne jamais mélanger deux versions.
// Données (Supabase, Open Food Facts) : jamais mises en cache ici, la base locale s'en charge.

const VERSION = 'carnet-assiette-v1.5.0';
const COQUILLE = [
  './', './index.html', './manifest.webmanifest', './css/app.css', './css/visuels.css', './icons/icone.svg', './icons/icone-192.png',
  './js/main.js', './js/util.js', './js/store.js', './js/etat.js', './js/scoring.js', './js/coach.js', './js/bilans.js',
  './js/charts.js', './js/off.js', './js/scan.js', './js/photo.js', './js/ia.js', './js/export.js', './js/sync.js',
  './js/server/adapter.js', './js/server/supabase.js',
  './js/data/referentiels.js', './js/data/aliments-generiques.js', './js/data/exemple.js',
  './js/views/commun.js', './js/views/accueil.js', './js/views/aujourdhui.js', './js/views/ajouter.js', './js/views/tendances.js',
  './js/views/bilans.js', './js/views/ia.js', './js/views/profils.js', './js/views/reglages.js', './js/views/plus.js',
  './js/views/nutriments.js',
  './js/views/photo.js',
  './js/ia-assiette.js',
  './js/visuels.js',
  './polices/baloo-2.woff2', './polices/fredoka.woff2', './polices/outfit.woff2', './polices/young-serif.woff2',
  './js/views/apparence.js',
  './icons/raccourci-photo.png',
  './icons/raccourci-ajouter.png',
  './icons/raccourci-jour.png',
];
const EXTERNES_OK = ['fonts.googleapis.com', 'fonts.gstatic.com', 'cdn.jsdelivr.net'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION)
    .then(c => c.addAll(COQUILLE.map(u => new Request(u, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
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
    if (memeOrigine) {
      // Fichiers de l'appli : uniquement ceux de la version installée.
      const enCache = await cache.match(req, { ignoreSearch: true })
        || (req.mode === 'navigate' ? await cache.match('./index.html') : null);
      if (enCache) return enCache;
      try {
        const r = await fetch(req, { cache: 'no-cache' });
        if (r.ok) cache.put(req, r.clone());
        return r;
      } catch {
        return req.mode === 'navigate' ? ((await cache.match('./index.html')) || Response.error()) : Response.error();
      }
    }
    // Polices et bibliothèques externes : cache d'abord, rafraîchi en arrière-plan.
    const enCache = await cache.match(req);
    const reseau = fetch(req).then(r => { if (r && (r.ok || r.type === 'opaque')) cache.put(req, r.clone()); return r; }).catch(() => null);
    if (enCache) { e.waitUntil(reseau); return enCache; }
    return (await reseau) || Response.error();
  })());
});

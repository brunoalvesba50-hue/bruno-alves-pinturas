// Cache do aplicativo para funcionar sem internet.
// Ao publicar uma nova versão, aumente VERSION.
const VERSION = 'bap-v5';
const ASSETS = [
  './',
  "./assets/apple-touch-icon.png",
  "./assets/icon-192.png",
  "./assets/icon-512.png",
  "./assets/icon-maskable-512.png",
  "./assets/logo-512.png",
  "./css/app.css",
  "./fonts/barlow-semi-condensed-latin-600-normal.woff2",
  "./fonts/barlow-semi-condensed-latin-700-normal.woff2",
  "./fonts/inter-latin-400-normal.woff2",
  "./fonts/inter-latin-500-normal.woff2",
  "./fonts/inter-latin-600-normal.woff2",
  "./fonts/inter-latin-700-normal.woff2",
  "./index.html",
  "./js/app.js",
  "./js/brand.js",
  "./js/calc.js",
  "./js/db.js",
  "./js/format.js",
  "./js/messages.js",
  "./js/pdf.js",
  "./js/photos.js",
  "./js/store.js",
  "./js/ui.js",
  "./js/views/cardsim.js",
  "./js/views/clients.js",
  "./js/views/dashboard.js",
  "./js/views/finance.js",
  "./js/views/jobs.js",
  "./js/views/messages.js",
  "./js/views/more.js",
  "./js/views/portfolio.js",
  "./js/views/quotes.js",
  "./js/views/reports.js",
  "./js/views/services.js",
  "./js/views/settings.js",
  "./manifest.webmanifest",
  "./vendor/jspdf.plugin.autotable.min.js",
  "./vendor/jspdf.umd.min.js",
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

// Primeiro o cache (rápido e offline); atualiza em segundo plano quando houver internet.
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(async cache => {
    const cached = await cache.match(req, { ignoreSearch: true });
    const network = fetch(req).then(res => {
      if (res && res.ok) cache.put(req, res.clone());
      return res;
    }).catch(() => null);
    if (cached) { e.waitUntil(network); return cached; }
    const res = await network;
    if (res) return res;
    if (req.mode === 'navigate') return (await cache.match('./index.html')) || Response.error();
    return Response.error();
  }));
});

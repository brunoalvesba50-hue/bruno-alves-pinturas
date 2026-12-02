// Cache do aplicativo para funcionar sem internet.
// Ao publicar uma nova versão, aumente VERSION.
const VERSION = 'bap-v14';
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

// Baixa TODOS os arquivos da versão direto do servidor (sem o cache do navegador).
// A versão nova só entra quando todos chegaram: nunca mistura arquivo novo com antigo.
self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION)
    .then(c => c.addAll(ASSETS.map(u => new Request(u, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('bap-') && k !== VERSION) /* só deste app */.map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

// Usa só os arquivos desta versão (rápido e offline). Arquivos não guardados vêm da internet.
// As atualizações chegam inteiras, por um sw.js novo (aumente VERSION ao publicar).
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(async cache => {
    const cached = await cache.match(req, { ignoreSearch: true })
      || (req.mode === 'navigate' ? await cache.match('./index.html') : null);
    if (cached) return cached;
    try { return await fetch(req); } catch { return Response.error(); }
  }));
});

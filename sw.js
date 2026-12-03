// Cache do app para funcionar offline. Os dados financeiros NÃO passam por aqui (ficam no IndexedDB, criptografados).
const CACHE = 'minhas-contas-v11';
const FILES = ['./', 'index.html', 'styles.css', 'app.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png',
  'pdfimport.js', 'vendor/pdf.min.js', 'vendor/pdf.worker.min.js', 'vendor/chart.umd.js', 'vendor/jspdf.umd.min.js', 'vendor/jspdf.plugin.autotable.min.js', 'vendor/xlsx.full.min.js',
  'vendor/manrope-latin-400-normal.woff2', 'vendor/manrope-latin-600-normal.woff2', 'vendor/manrope-latin-700-normal.woff2', 'vendor/manrope-latin-800-normal.woff2'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))); self.clients.claim(); });
// Rede primeiro (sempre confere se há versão nova), cache se estiver offline.
// Só arquivos do próprio app: a sincronização com o GitHub não passa pelo cache.
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  const fresh = req.mode === 'navigate' ? new Request(req.url, { cache: 'no-cache' }) : new Request(req, { cache: 'no-cache' });
  e.respondWith(fetch(fresh).then(r => { const cp = r.clone(); caches.open(CACHE).then(c => c.put(req, cp)); return r; })
    .catch(() => caches.match(req, { ignoreSearch: true })));
});

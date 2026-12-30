// Service worker: deja la app disponible sin conexión. Subir VERSION en cada publicación.
const VERSION = 'myclass-v14';
const ESPERA_RED_MS = 3000;
const ARCHIVOS = ['./', 'index.html', 'css/app.css', 'js/app.js', 'js/bpm.js', 'js/canciones.js', 'js/data.js', 'js/figure.js', 'js/gen.js', 'js/rutinas.js',
  'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(ARCHIVOS)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin || e.request.url.includes('/api/')) return;
  // Red primero, para que cada publicación se vea al instante; la copia guardada cubre sin conexión o red lenta.
  e.respondWith(caches.open(VERSION).then(async c => {
    const hit = await c.match(e.request);
    const red = fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; });
    if (!hit) return red;
    const lenta = new Promise(ok => setTimeout(ok, ESPERA_RED_MS, hit));
    return Promise.race([red.catch(() => hit), lenta]);
  }));
});

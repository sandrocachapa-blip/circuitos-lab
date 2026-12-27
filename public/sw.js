// Circuitos Lab — cache para funcionar sem rede (rede primeiro, cache como alternativa)
const CACHE = 'circuitos-lab-v14';
const FILES = ['/', '/index.html', '/css/app.css', '/js/ui.js', '/js/scene.js', '/js/sim.js', '/js/board.js', '/js/parts.js', '/js/circuit.js',
  '/js/lessons.js', '/js/schematic.js', '/js/api.js', '/js/packages.js', '/js/instruments.js', '/js/colorcode.js', '/js/diagnostico.js', '/formador.html', '/js/formador.js', '/css/formador.css', '/vendor/three.module.min.js', '/vendor/OrbitControls.js', '/icon-192.png', '/manifest.webmanifest'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.pathname.startsWith('/api/') || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request)));
});

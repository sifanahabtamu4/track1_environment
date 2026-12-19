/* Athar offline support.
 * App files: network first, so a new version is used as soon as it is online; the saved copy is used when there is no signal.
 * Map tiles, imagery and fonts: saved the first time they are seen, then read from the phone (oldest removed past the limit).
 * Routing, place search and live data: always from the network. */
const V = 'athar-app-20261219abxm', TILES = 'athar-tiles-1', MAX_TILES = 2500;
const CORE = ['./', 'index.html', 'style.css', 'maplibre-gl.css', 'maplibre-gl.js', 'proj4.js', 'geo.js', 'engine.js', 'live.js', 'roads.js', 'keys.js', 'layer3d.js', 'circuits.js', 'i18n.js', 'services.js', 'app.js', 'qrcode.js', 'features.js', 'guide.js', 'img/rc/shrub.webp', 'img/rc/tree.webp', 'img/rc/burqa.webp', 'img/rc/wadi.webp', 'img/rc/gravel.webp', 'img/rc/lith.webp', 'img/rc/pa.webp', 'img/rc/shield.webp', 'img/rc/road.webp', 'img/rc/leaf.webp', 'img/rc/wheel.webp', 'img/rc/car.webp', 'img/rc/routeic.webp', 
  'asab_exact.js', 'habitat_overview.js', 'inter.woff2', 'falcon.webp', 'desert.webp', 'dune.webp', 'habitat.webp', 'shrub.webp', 'icon-192.png', 'manifest.webmanifest', 'monitor_data.json', 'monitor_patches.json'];
const TILE_HOSTS = ['tiles.openfreemap.org', 'tiles.maps.eox.at', 's3.amazonaws.com', 'ibasemaps-api.arcgis.com', 'server.arcgisonline.com', 'services.arcgisonline.com'];

self.addEventListener('install', (e) => e.waitUntil(caches.open(V).then((c) => Promise.all(CORE.map((u) => c.add(new Request(u, { cache: 'reload' })).catch(() => {})))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('athar-app-') && k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim())));

const timeout = (p, ms) => new Promise((y, n) => { const t = setTimeout(() => n(new Error('slow')), ms); p.then((r) => { clearTimeout(t); y(r); }, (e) => { clearTimeout(t); n(e); }); });
async function appFile(req) {
  const c = await caches.open(V);
  try { const r = await timeout(fetch(req, req.mode === 'navigate' ? { cache: 'no-cache' } : undefined), 6000); if (r.ok) c.put(req, r.clone()); return r; }
  catch (e) { const m = (await c.match(req)) || (await c.match(req, { ignoreSearch: true })) || (req.mode === 'navigate' ? await c.match('index.html') : null); if (m) return m; throw e; }
}
let trimming = false;
async function trim(c) { if (trimming) return; trimming = true; try { const ks = await c.keys(); for (let i = 0; i < ks.length - MAX_TILES; i++) await c.delete(ks[i]); } finally { trimming = false; } }
async function tile(req) {
  const c = await caches.open(TILES), m = await c.match(req); if (m) return m;
  const r = await fetch(req); if (r.ok || r.type === 'opaque') { c.put(req, r.clone()).then(() => trim(c)).catch(() => {}); } return r;
}
self.addEventListener('fetch', (e) => {
  const req = e.request; if (req.method !== 'GET') return; const u = new URL(req.url);
  if (u.origin === location.origin) { if (u.pathname.endsWith('/sw.js') || u.pathname.includes('/home/') || u.pathname.includes('/media/') || u.pathname.endsWith('/judges.html') || u.searchParams.has('t')) return; return e.respondWith(appFile(req)); }
  if (TILE_HOSTS.includes(u.hostname) && !/\.json($|\?)/.test(u.pathname)) return e.respondWith(tile(req));
  if (u.hostname === 'tiles.openfreemap.org') return e.respondWith(appFile(req)); // style / TileJSON: fresh when online, saved copy offline
});

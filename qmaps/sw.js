const CACHE_NAME = 'qmaps-portal-v202701010130';
const V = '202701010130';

const CORE_ASSETS = [
  './',
  'index.html',
  `css/tailwind.min.css?v=${V}`,
  `css/qmaps-theme.css?v=${V}`,
  `js/login-fx.js?v=${V}`,
  `js/dashboard-shell.js?v=${V}`,
  `js/org-system.js?v=${V}`,
  `js/org-system-styles.js?v=${V}`,
  `js/org-chart-view.js?v=${V}`,
  `js/spatial-gis.js?v=${V}`,
  `js/earth-intro.js?v=${V}`,
  'qmapsportal.png',
  'logo-ktng.png',
  'assets/holo-click.mp3',
  'transform.mp3',
  'boot-whoosh.mp3'
];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(
    caches.open(CACHE_NAME).then((c) => Promise.allSettled(CORE_ASSETS.map((u) => c.add(u).catch(() => {}))))
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.endsWith('/mobile.html') ||
    url.pathname.endsWith('/manifest.json') ||
    url.pathname.endsWith('/sw-mobile.js') ||
    url.hostname.includes('nominatim.openstreetmap.org') ||
    url.hostname.includes('router.project-osrm.org')
  ) return;

  if (url.origin === self.location.origin) {
    e.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        cache.match(req).then((cached) => {
          const net = fetch(req).then((res) => {
            if (res && res.ok && res.status === 200) cache.put(req, res.clone());
            return res;
          }).catch(() => cached);
          return cached || net;
        })
      )
    );
  }
});
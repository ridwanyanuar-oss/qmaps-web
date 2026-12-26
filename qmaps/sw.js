const CACHE_NAME = 'qmaps-portal-v202612261649';

const CORE_ASSETS = [
  './',
  'index.html',
  'css/tailwind.min.css?v=202612261649',
  'css/qmaps-theme.css?v=202612261649',
  'js/login-fx.js?v=202612261649',
  'js/dashboard-shell.js?v=202612261649',
  'js/org-system.js?v=202612261649',
  'js/org-system-styles.js?v=202612261649',
  'js/org-chart-view.js?v=202612261649',
  'js/spatial-gis.js?v=202612261649',
  'js/earth-intro.js?v=202612261649',
  'qmapsportal.png',
  'logo-ktng.png',
  'assets/holo-click.mp3',
  'transform.mp3',
  'boot-whoosh.mp3'
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return Promise.allSettled(
        CORE_ASSETS.map((url) => cache.add(url).catch(() => {}))
      );
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Jangan pernah men-cache panggilan API live Cloudflare D1 atau layanan routing eksternal
  if (
    url.pathname.startsWith('/api/') ||
    url.hostname.includes('nominatim.openstreetmap.org') ||
    url.hostname.includes('router.project-osrm.org')
  ) {
    return;
  }

  // Untuk file aplikasi statis lokal (HTML, CSS, JS, Logo, Audio):
  // langsung buka dari cache lokal (0ms) lalu perbarui di latar belakang
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        cache.match(req).then((cachedResponse) => {
          const networkFetch = fetch(req)
            .then((networkResponse) => {
              if (networkResponse && networkResponse.ok && networkResponse.status === 200) {
                cache.put(req, networkResponse.clone());
              }
              return networkResponse;
            })
            .catch(() => cachedResponse);

          return cachedResponse || networkFetch;
        })
      )
    );
  }
});

const CACHE_NAME = 'qmaps-portal-v202612101343';

const CORE_ASSETS = [
  './',
  'index.html',
  'css/tailwind.min.css?v=202612101343',
  'css/qmaps-theme.css?v=202612101343',
  'js/spatial-gis.js?v=202612101343',
  'js/org-system.js?v=202612101343',
  'js/erp-reports.js?v=202612101343',
  'js/earth-intro.js?v=202612101343',
  'qmapsportal.png',
  'logo-ktng.png',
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

  // Jangan pernah men-cache panggilan API live atau Google Apps Script
  if (
    url.pathname.startsWith('/api/') ||
    url.hostname.includes('script.google.com') ||
    url.hostname.includes('nominatim.openstreetmap.org') ||
    url.hostname.includes('router.project-osrm.org')
  ) {
    return;
  }

  // Untuk file aplikasi (HTML, CSS, JS, Logo): langsung buka dari cache lokal (0ms) lalu perbarui di latar belakang
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        cache.match(req).then((cachedResponse) => {
          const networkFetch = fetch(req)
            .then((networkResponse) => {
              if (networkResponse && networkResponse.ok) {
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

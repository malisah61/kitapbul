// kitapbul service worker: uygulama kabuğunu çevrimdışı kullanım için önbelleğe alır
const VERSION = 'kitapbul-v1.0.0';
const SHELL_CACHE = `${VERSION}-shell`;
const RUNTIME_CACHE = `${VERSION}-runtime`;
const IMAGE_CACHE = 'kitapbul-images';
const MAX_IMAGES = 200;

const SHELL = [
  './',
  'index.html',
  'manifest.json',
  'css/base.css',
  'css/layout.css',
  'css/components.css',
  'js/app.js',
  'js/config.js',
  'js/utils.js',
  'js/ui/toast.js',
  'js/ui/theme.js',
  'js/ui/states.js',
  'js/ui/card.js',
  'js/store/local.js',
  'js/store/remote.js',
  'js/search/index.js',
  'js/search/archive.js',
  'js/search/openlibrary.js',
  'js/search/gutendex.js',
  'js/reader/pdfReader.js',
  'js/views/search.js',
  'js/views/detail.js',
  'js/views/reader.js',
  'js/views/community.js',
  'js/views/add.js',
  'js/views/collection.js',
  'js/views/report.js',
  'js/views/about.js',
  'assets/icons/icon.svg',
  'assets/icons/icon-192.png',
  'assets/icons/icon-512.png',
  'assets/icons/maskable-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys
        .filter((k) => k !== SHELL_CACHE && k !== RUNTIME_CACHE && k !== IMAGE_CACHE)
        .map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function trimCache(name, max) {
  const cache = await caches.open(name);
  const keys = await cache.keys();
  if (keys.length > max) {
    await Promise.all(keys.slice(0, keys.length - max).map((k) => cache.delete(k)));
  }
}

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  const network = fetch(request)
    .then((res) => {
      if (res && res.ok) cache.put(request, res.clone());
      return res;
    })
    .catch(() => cached);
  return cached || network;
}

async function cacheFirst(request, cacheName, maxEntries) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;
  const res = await fetch(request);
  if (res && (res.ok || res.type === 'opaque')) {
    cache.put(request, res.clone());
    if (maxEntries) trimCache(cacheName, maxEntries);
  }
  return res;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  // Parçalı (Range) indirmeler önbelleğe alınmaz
  if (request.headers.has('range')) return;
  const url = new URL(request.url);

  // Sayfa gezintisi: önce ağ, olmazsa önbellekteki kabuk
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(() => caches.match('index.html', { ignoreSearch: true }))
    );
    return;
  }

  // Uygulamanın kendi dosyaları
  if (url.origin === self.location.origin) {
    event.respondWith(staleWhileRevalidate(request, SHELL_CACHE));
    return;
  }

  // PDF.js bileşenleri (sürüm sabit olduğu için önbellekten)
  if (url.hostname === 'cdn.jsdelivr.net' && url.pathname.includes('/pdfjs-dist@')) {
    event.respondWith(cacheFirst(request, RUNTIME_CACHE));
    return;
  }

  // Kapak resimleri
  if (request.destination === 'image' && (url.hostname === 'covers.openlibrary.org' || url.hostname === 'archive.org' || url.hostname.endsWith('gutenberg.org'))) {
    event.respondWith(cacheFirst(request, IMAGE_CACHE, MAX_IMAGES).catch(() => fetch(request)));
  }
  // Diğer istekler (API'ler, PDF'ler) doğrudan ağdan gider
});

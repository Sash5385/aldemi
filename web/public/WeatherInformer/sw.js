// Service worker: оболочка приложения работает офлайн; данные кэширует само приложение (localStorage).
const VERSION = 'wi-v8';
const SHELL = ['/WeatherInformer', 'css/app.css', 'js/app.js', 'js/themes.js', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png',
  ...['clear_day', 'bedtime', 'partly_cloudy_day', 'partly_cloudy_night', 'cloud', 'foggy', 'rainy', 'weather_snowy', 'thunderstorm', 'air'].map((n) => `icons/w/${n}.svg`)];

// Шрифты лежат в отдельном кэше и сохраняются сразу: без них офлайн вместо значков видны их названия.
const FONTS = 'wi-fonts';
async function saveFonts() {
  const html = await (await fetch('/WeatherInformer', { cache: 'no-cache' })).text();
  const cache = await caches.open(FONTS);
  const links = [...html.matchAll(/href="(https:\/\/fonts\.googleapis\.com\/css2[^"]+)"/g)].map((m) => m[1].replaceAll('&amp;', '&'));
  await Promise.all(links.map(async (url) => {
    const res = await fetch(url);
    if (!res.ok) return;
    await cache.put(url, res.clone());
    const files = [...new Set([...(await res.text()).matchAll(/url\((https:[^)]+)\)/g)].map((m) => m[1]))];
    await Promise.all(files.map(async (f) => { if (!(await cache.match(f, { ignoreVary: true }))) await cache.add(f); }));
  }));
}

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'no-cache' })))).then(() => saveFonts().catch(() => {})).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('wi-') && k !== VERSION && k !== FONTS).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;
  const isFont = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  // API (новости, погода) — всегда сеть: офлайн-данные держит приложение.
  if (sameOrigin && url.pathname.includes('/api/')) return;
  if (!sameOrigin && !isFont) return;
  // stale-while-revalidate: быстро из кэша, обновление в фоне.
  e.respondWith(caches.open(isFont ? FONTS : VERSION).then(async (cache) => {
    const cached = await cache.match(req, { ignoreSearch: sameOrigin, ignoreVary: isFont });
    const net = fetch(req).then((res) => {
      if (res.ok || res.type === 'opaque') cache.put(req, res.clone());
      return res;
    }).catch(() => cached);
    return cached || net;
  }));
});

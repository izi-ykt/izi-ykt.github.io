// sw.js - офлайн-режим izi.
// Оболочка и меню кэшируются при установке. Страница: сначала сеть, без сети - кэш.
// Файлы сайта и шрифты: отдаём из кэша мгновенно и тихо обновляем в фоне.
// При изменении любых файлов поднимите VERSION - старый кэш удалится.

const VERSION = 'izi-v11';
const SHELL_CACHE = `${VERSION}-shell`;
const RUNTIME_CACHE = `${VERSION}-runtime`;

const SHELL = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './ui.js',
  './config.js',
  './menu.js',
  './cart.js',
  './order.js',
  './streets.js',
  './img/promo-crispy.webp',
  './manifest.json',
  './icons/logo.webp',
  './icons/favicon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE)
      // cache: 'reload' - мимо HTTP-кэша браузера, чтобы новая версия точно была свежей
      .then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
      .then(() => { warmPhotos(); }), // фото - в фоне, активацию не задерживаем
  );
});

// Фото блюд докачиваем в кэш после установки, чтобы меню офлайн было с картинками.
// Список берём из menu.js - второй список вести не нужно.
async function warmPhotos() {
  try {
    const res = await caches.match('./menu.js');
    if (!res) return;
    const paths = [...new Set((await res.text()).match(/img\/[\w-]+\.webp/g) || [])];
    const cache = await caches.open(SHELL_CACHE);
    for (const p of paths) {
      const url = new URL(p, self.registration.scope).href;
      if (!(await cache.match(url))) await cache.add(url).catch(() => {});
    }
  } catch { /* офлайн или нет места - не страшно, догрузятся при просмотре */ }
}

// Медленная сеть: если страница не пришла за 3 с - показываем кэш, не ждём.
const timeout = (ms) => new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms));

async function networkFirstPage(request) {
  try {
    const hasCache = await caches.match('./index.html');
    const res = await (hasCache ? Promise.race([fetch(request), timeout(3000)]) : fetch(request));
    if (res.ok) {
      const cache = await caches.open(SHELL_CACHE);
      cache.put('./index.html', res.clone());
    }
    return res;
  } catch {
    return (await caches.match('./index.html')) || Response.error();
  }
}

async function staleWhileRevalidate(event, cacheName) {
  const { request } = event;
  const cached = await caches.match(request, { ignoreSearch: true });
  const update = fetch(request)
    .then(async (res) => {
      if (res && (res.ok || res.type === 'opaque')) {
        const cache = await caches.open(cacheName);
        await cache.put(request, res.clone());
      }
      return res;
    })
    .catch(() => cached);
  if (cached) {
    event.waitUntil(update);
    return cached;
  }
  return update;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  if (request.mode === 'navigate' && url.origin === location.origin) {
    event.respondWith(networkFirstPage(request));
    return;
  }
  if (url.origin === location.origin) {
    event.respondWith(staleWhileRevalidate(event, SHELL_CACHE));
    return;
  }
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(staleWhileRevalidate(event, RUNTIME_CACHE));
  }
  // Остальное (wa.me, t.me, 2gis) - напрямую в сеть.
});

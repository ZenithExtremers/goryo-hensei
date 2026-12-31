// オフライン用。いつも先にサーバーの新しい版を確かめ、だめなときだけ保存した版を使う
const CACHE = 'goryo-v11';
const FILES = ['./', 'index.html', 'analyze.js', 'art.js', 'game.js', 'editor.js', 'bgm.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); });
self.addEventListener('activate', e => e.waitUntil((async () => { for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k); await self.clients.claim(); })()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith((async () => { try { const r = await fetch(e.request, { cache: 'no-cache' }); if (r.ok) (await caches.open(CACHE)).put(e.request, r.clone()); return r; } catch { return (await caches.match(e.request, { ignoreSearch: true })) || caches.match('index.html'); } })());
});

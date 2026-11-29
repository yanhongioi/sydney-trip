/* 離線：網頁本身先抓網路上的最新版（4 秒沒回應就用存著的），地圖圖磚看過就存起來（最多 600 張）。
   GitHub 同步和天氣不經過這裡（天氣網頁自己有存）。 */
const PAGE = 'page', TILES = 'tiles-v1', TILE_MAX = 600;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(PAGE).then(c => c.addAll(['./', 'apple-touch-icon.png'])).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => { e.waitUntil(self.clients.claim()); });

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    if (req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('/index.html')) e.respondWith(page(req));
    else e.respondWith(caches.match(req, {ignoreSearch: true}).then(r => r || fetch(req)));
  } else if (url.hostname === 'server.arcgisonline.com') {
    e.respondWith(tile(req));
  }
});

async function page(req) {
  const c = await caches.open(PAGE);
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 4000);
  try {
    const r = await fetch(req.url, {signal: ctl.signal, cache: 'no-cache', credentials: 'same-origin'});
    clearTimeout(t);
    if (r.ok) await c.put('./', r.clone());
    return r;
  } catch (err) {
    clearTimeout(t);
    return (await c.match('./')) || Response.error();
  }
}

let trimming = false;
async function tile(req) {
  const c = await caches.open(TILES);
  const hit = await c.match(req);
  if (hit) return hit;
  try {
    const r = await fetch(req);
    if (r.ok || r.type === 'opaque') {
      await c.put(req, r.clone());
      if (!trimming) { trimming = true; c.keys().then(ks => Promise.all(ks.slice(0, Math.max(0, ks.length - TILE_MAX)).map(k => c.delete(k)))).finally(() => { trimming = false; }); }
    }
    return r;
  } catch (err) {
    return Response.error();
  }
}

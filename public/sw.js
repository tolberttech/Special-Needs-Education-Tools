// Service worker: keeps the whole app on the phone so it opens with no network.
const VERSION = '__VERSION__', SHELL = '__SHELL__';
const CACHE = `app-${VERSION}`;

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE), old = (await caches.keys()).filter((k) => k.startsWith('app-') && k !== CACHE);
    await Promise.all(SHELL.map(async (url) => {
      // An unchanged file costs one tiny "not changed" reply instead of a download.
      const res = await fetch(url, { cache: 'no-cache' });
      if (!res.ok) throw new Error(url);
      await cache.put(url, res);
    }));
    if (!old.length) await self.skipWaiting(); // First visit. Later versions wait for the person to agree.
  })());
});
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('app-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});
self.addEventListener('message', (e) => { if (e.data === 'update') self.skipWaiting(); });

async function savedMedia(req) {
  const hit = await (await caches.open('saved')).match(new URL(req.url).pathname);
  if (!hit) return fetch(req);
  const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.get('range') || '');
  if (!range) return hit;
  // Audio and video players ask for pieces of a file, so cut the saved copy to match.
  const blob = await hit.blob(), start = +range[1], end = range[2] ? Math.min(+range[2], blob.size - 1) : blob.size - 1;
  return new Response(blob.slice(start, end + 1), { status: 206, headers: {
    'Content-Type': hit.headers.get('Content-Type') || '', 'Content-Range': `bytes ${start}-${end}/${blob.size}`, 'Content-Length': String(end - start + 1), 'Accept-Ranges': 'bytes' } });
}

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  if (url.pathname.startsWith('/media/') || url.pathname.startsWith('/audio/')) return e.respondWith(savedMedia(e.request));
  const key = e.request.mode === 'navigate' ? '/' : url.pathname;
  e.respondWith(caches.open(CACHE).then((c) => c.match(key)).then((hit) => hit || fetch(e.request)));
});

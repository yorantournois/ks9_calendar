// Two things: notifications, and opening the app without internet. With internet the newest version always comes first;
// what is kept here is put there by components/offline.ts, and only on a phone that is signed in.
const APP = 'ks9-app', DATA = 'ks9-data', FILES = 'ks9-files'
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()))

/** The network, or what was kept when that fails or takes too long. */
async function orKept(request, cache, key, wait) {
  const kept = await (await caches.open(cache)).match(key, { ignoreVary: true })
  if (!kept) return fetch(request)
  const stop = new AbortController(), t = setTimeout(() => stop.abort(), wait)
  try { return await fetch(request, { signal: stop.signal }) } catch { return kept } finally { clearTimeout(t) }
}
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url)
  if (r.method !== 'GET' || u.origin !== location.origin) return
  if (r.mode === 'navigate' && u.pathname === '/') e.respondWith(orKept(r.url, APP, '/', 6000))
  else if (u.pathname.startsWith('/_next/static/')) e.respondWith(caches.open(APP).then(c => c.match(u.pathname, { ignoreVary: true })).then(kept => kept || fetch(r)))
  else if (u.pathname === '/api/data') e.respondWith(orKept(r, DATA, '/api/data', 10000))
  else if (u.pathname === '/api/files') e.respondWith(caches.open(FILES).then(c => c.match(u.pathname + u.search, { ignoreVary: true })).then(kept => kept || fetch(r)))
})

self.addEventListener('push', e => {
  let m = {}
  try { m = e.data.json() } catch {}
  e.waitUntil(self.registration.showNotification(m.title || 'KS9 Home', { body: m.body || '', tag: m.tag, renotify: !!m.tag, icon: '/icon-192.png', badge: '/icon-192.png', data: { url: m.url || '/' } }))
})
self.addEventListener('notificationclick', e => {
  e.notification.close()
  e.waitUntil((async () => {
    const open = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true }))[0]
    return open ? open.focus() : self.clients.openWindow(e.notification.data?.url || '/')
  })())
})

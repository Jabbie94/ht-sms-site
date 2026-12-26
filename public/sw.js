/* Hilltop SMS service worker.
   It keeps only the files that make the app open quickly (the page shell, scripts, styles and icons).
   It NEVER stores results, names, photos or any answer from the database: those requests go straight to the network. */
const VERSION = 'v1'
const SHELL = 'ht-shell-' + VERSION
const ASSETS = 'ht-assets-' + VERSION
const OFFLINE = new URL('offline.html', self.registration.scope).href
const ICON = new URL('icons/icon-192.png', self.registration.scope).href

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL).then((c) => c.addAll([OFFLINE, ICON])).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('ht-') && k !== SHELL && k !== ASSETS).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  // Only files from our own website. Everything else (the database, sign-in, storage) is never touched.
  if (url.origin !== self.location.origin) return

  // Opening a page: always try the network first, so a new version is never hidden. Show the offline page if there is none.
  if (req.mode === 'navigate') {
    event.respondWith(fetch(req).catch(() => caches.match(OFFLINE)))
    return
  }

  // Built script, style and image files have a hash in their name, so a saved copy is always the right one.
  if (url.pathname.includes('/assets/') || url.pathname.includes('/icons/')) {
    event.respondWith(
      caches.open(ASSETS).then((cache) =>
        cache.match(req).then((hit) => hit || fetch(req).then((res) => {
          if (res.ok && res.type === 'basic') cache.put(req, res.clone())
          return res
        }))
      )
    )
  }
})

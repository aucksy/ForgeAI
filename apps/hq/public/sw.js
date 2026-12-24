// MettleUp HQ service worker. It makes HQ installable, shows a plain page when the phone has no
// internet, and shows the alarms of our own server when HQ is closed (R-1238). It NEVER stores an API answer or any page of HQ: everything goes
// straight to the network. The only things kept are the three public offline files below.
const CACHE = 'hq-offline-v2';
const OFFLINE = '/offline.html';
const PRECACHE = [OFFLINE, '/offline.css', '/icons/icon-192-v2.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  // Only a page being opened can fall back to the offline page. Everything else (the API, scripts,
  // styles, pictures) is left alone, so the browser asks the network as if there were no worker.
  if (req.mode !== 'navigate') return;
  event.respondWith(fetch(req).catch(() => caches.match(OFFLINE).then((r) => r || Response.error())));
});

// R-1238: an alarm from our own server (deploy/hq/alarmPhones.js): { title, body, tag }. A browser wants a pop-up for
// each push, so one that cannot be read still shows a plain line.
self.addEventListener('push', (event) => {
  let m = null;
  try {
    m = event.data ? event.data.json() : null;
  } catch (e) {
    console.warn('[hq] the alarm could not be read', e);
  }
  event.waitUntil(self.registration.showNotification((m && m.title) || 'MettleUp HQ: needs you', {
    body: (m && m.body) || 'Open HQ to see it.',
    tag: (m && m.tag) || 'hq-needs',
    renotify: true, // a new alarm in the place of an unread one must sound again
    icon: '/icons/icon-192-v2.png',
  }));
});

// A tap opens "Needs you" (or the page that the alert names): in the HQ window that is open already, or in a new one. The open
// window decides itself (app.js), so a reply that is half typed there is not lost.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const href = (event.notification.data && event.notification.data.href) || '#needs';
  event.waitUntil((async () => {
    const open = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of open.filter((w) => new URL(w.url).pathname === '/')) {
      try {
        const seen = await c.focus();
        c.postMessage({ open: href });
        return seen;
      } catch (e) {
        console.warn('[hq] that window could not be used', e);
      }
    }
    return self.clients.openWindow(`/${href}`);
  })());
});

// The panel's service worker.
//  - 14 Oct 2026: Chrome offers its one-tap "Install app" sheet only to a site with a service worker
//    that handles fetch.
//  - R-55 (22 Oct 2026, offline front desk step 1, owner #7): it also keeps the panel's own page and
//    its files, so the panel OPENS with no internet and shows the copy of the gym kept on this
//    device (src/crm/data/savedCopy.ts). The page is asked first, always: online, the newest deploy is used
//    and kept; the kept copy is used only when the network fails or gives no answer for 6 seconds (R-1392), so a new deploy is never hidden
//    behind an old one. R-1264: also when our site is ill or its free requests of the day are used up (429, 500 and
//    more), and a kept script when our site has only an error or a page in its place. Never kept: the gym server (/sb), the Worker's own pages (/api, /j, /c, /app),
//    the landing page (/home), the stand-alone join, check-in, privacy, terms and data agreement
//    pages (#59), and anything not on this site (R-76: the site serves /privacy.html at /privacy,
//    which would otherwise be kept as the panel's own page).
const CACHE = 'forgeai-panel-v1';
const SHELL = '/';
/** R-1392: weak internet. After this long with no answer the kept page opens, when all of its files are kept too. */
const PAGE_WAIT_MS = 6000;
// F147: /f/<CODE> and friend.html, a member's "bring a friend" page, are never the panel's page either.
// R-480 (13 Nov 2026): the 4 policy pages (refund, delivery, contact, about) and delete-account are site pages too.
// R-513 (14 Nov 2026): /m/<CODE> and join-online.html, a gym's "Become a member" page, the same.
// F484 (23 Dec 2026): /r and receipt.html, a member's private receipt page: never answered or kept by the installed panel.
// R-1264: /dl/ gives our own release files. When one fails, the browser says so; the kept panel is no answer for it.
const SKIP = /^\/(sb|api|j|c|f|m|r|dl|app|home)(\/|$)|^\/(join|join-online|checkin|friend|receipt|privacy|terms|data-agreement|delete-account|refund|delivery|contact|about)(\.html)?$/;

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(keepShell());
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
      await self.clients.claim();
    })(),
  );
});

/** Our site answers a file that is gone with the normal page, status 200 (R-1202): that is never kept as the file. */
const isPage = (res) => /text\/html/i.test(res.headers.get('Content-Type') || '');

/** The page and every /assets/ file it names, kept now (so the very first visit already works offline). */
async function keepShell(html) {
  try {
    const cache = await caches.open(CACHE);
    if (html === undefined) {
      const res = await fetch(SHELL, { cache: 'no-store' });
      if (!res.ok) return;
      html = await res.clone().text();
      await cache.put(SHELL, res);
    }
    const files = new Set([...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]));
    await Promise.all(
      [...files].map(async (f) => {
        if (await cache.match(f)) return;
        const res = await fetch(f);
        // Stops here, before the old files are dropped: the page asked for next time tries again.
        if (!res.ok || isPage(res)) throw new Error(`${f} is not there`);
        await cache.put(f, res);
      }),
    );
    // A deploy's old files are dropped once the page no longer names them.
    for (const req of await cache.keys()) {
      const path = new URL(req.url).pathname;
      if (path.startsWith('/assets/') && !files.has(path)) await cache.delete(req);
    }
  } catch (err) {
    console.warn('[sw] the panel could not be kept for offline use', err);
  }
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || SKIP.test(url.pathname)) return;
  if (req.mode === 'navigate') {
    if (url.pathname.endsWith('.html')) return;
    e.respondWith(page(e));
    return;
  }
  if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/icons/') || url.pathname.startsWith('/brand/') || url.pathname.startsWith('/favicon.') || url.pathname === '/manifest.webmanifest') {
    e.respondWith(file(req));
  }
});

/** The kept page, when each script and style that it names is kept too and is not a page; else null. Never throws. */
async function wholeKept() {
  try {
    const hit = await caches.match(SHELL);
    if (!hit) return null;
    const html = await hit.clone().text();
    for (const [, f] of html.matchAll(/(?:src|href)="(\/assets\/[^"]+\.(?:js|css))"/g)) {
      const kept = await caches.match(f);
      if (!kept || isPage(kept)) return null;
    }
    return hit;
  } catch (err) {
    console.warn('[sw] the kept page could not be read', err);
    return null;
  }
}

/** A panel page: our site's answer. On weak internet the kept page after 6 seconds; the late answer is kept for next time. */
function page(e) {
  const asked = fromSite(e);
  e.waitUntil(asked.catch(() => undefined));
  let timer;
  const slow = new Promise((resolve) => {
    timer = setTimeout(() => void wholeKept().then(resolve), PAGE_WAIT_MS);
  });
  return Promise.race([asked, slow])
    .then((res) => res || asked)
    .finally(() => clearTimeout(timer));
}

/** The page (every route is the same single page): the network's, else the kept one. */
async function fromSite(e) {
  const req = e.request;
  try {
    const res = await fetch(req);
    const type = res.headers.get('Content-Type') || '';
    if (res.ok && type.includes('text/html')) {
      const copy = res.clone();
      e.waitUntil(
        copy
          .text()
          .then((html) => caches.open(CACHE).then((c) => c.put(SHELL, new Response(html, { headers: { 'Content-Type': type } })).then(() => keepShell(html))))
          .catch((err) => console.warn('[sw] page not kept', err)),
      );
    }
    // R-1264: a limit day, or our server is ill: the kept page works, because the gym's records come by the direct way.
    if (res.status === 429 || res.status >= 500) return (await caches.match(SHELL)) || res;
    return res;
  } catch (err) {
    const hit = await caches.match(SHELL);
    if (hit) return hit;
    throw err;
  }
}

/** A build file has its own content's mark in its name, so it never changes. fonts.css and the icons have none. */
const FIXED_FILE = /^\/assets\/[^/]+-[A-Za-z0-9_-]{8}\.(js|css)$/;

async function file(req) {
  if (FIXED_FILE.test(new URL(req.url).pathname)) {
    const kept = await caches.match(req).catch(() => undefined);
    if (kept && !isPage(kept)) return kept;
  }
  try {
    const res = await fetch(req);
    if (res.ok && !isPage(res)) {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(req, copy)).catch((err) => console.warn('[sw] not kept', req.url, err));
    } else if (new URL(req.url).pathname.startsWith('/assets/')) {
      // R-1264: the kept page can name a script that our site does not have any more (a deploy since then).
      return (await caches.match(req)) || res;
    }
    return res;
  } catch (err) {
    const hit = await caches.match(req);
    if (hit) return hit;
    throw err;
  }
}

// R-506 phase 3 (supabase 0076): the gym's alerts with the admin app CLOSED (Web Push from the HQ Worker,
// deploy/hq/panelPush.js). A message is { title, body, route, tag }. The tag is the same one the open page's own notice
// uses (ui/NeedsYou.tsx), so one alert never shows twice. A tap opens that page of the admin app (openPanel).
const ROUTE = /^\/[A-Za-z0-9/_-]{0,100}$/;
// R-1124 (owner, 22 Dec 2026): an alert about ONE thing whose page is Today carries its own id in its tag; the panel opens
// that request (/request/<id>: ui/RequestLander.tsx), or plain Today when the alert is of another kind. A summary
// ('mettleup-digest') and a test keep their page.
const ONE_ALERT_TAG = /^mettleup-alert-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;
// F482 (supabase 0175): "<name> joined your gym in the MettleUp app. ..." names one person, so the tap opens Members using
// the app at that person (the same page the bell opens, logic/alertInbox.ts cardRoute). A Hindi letter takes 9 characters
// in an address. A name that does not fit opens the list.
const PERSON_ROUTE = /^\/members\/app\/find\/[A-Za-z0-9%._~!'()*-]{1,400}$/;
const JOINED = /^(.{1,60}?) joined your gym in the MettleUp app/;

/** The page of the person who joined, or null (nobody named, or a name that does not fit). Pure. */
function joinedRoute(body) {
  const m = JOINED.exec(typeof body === 'string' ? body : '');
  if (!m || /^an? /i.test(m[1])) return null;
  try {
    const to = `/members/app/find/${encodeURIComponent(m[1])}`;
    return PERSON_ROUTE.test(to) ? to : null;
  } catch {
    // A broken letter cannot be written into an address: the list opens.
    return null;
  }
}

/** A push's words and page, checked (pure; also read by test/crm/webPush.test.ts). */
function pushNotice(m) {
  const o = m && typeof m === 'object' ? m : {};
  const route = typeof o.route === 'string' && (ROUTE.test(o.route) || PERSON_ROUTE.test(o.route)) ? o.route : '/';
  const tag = typeof o.tag === 'string' && o.tag ? o.tag.slice(0, 80) : 'mettleup-alert';
  const one = route === '/' ? ONE_ALERT_TAG.exec(tag) : null;
  const joined = route === '/members/app' && ONE_ALERT_TAG.test(tag) ? joinedRoute(o.body) : null;
  return {
    title: typeof o.title === 'string' && o.title.trim() ? o.title.slice(0, 80) : 'MettleUp: news from your members',
    body: typeof o.body === 'string' && o.body.trim() ? o.body.slice(0, 240) : 'Open the admin app to see what is new.',
    route: one ? `/request/${one[1]}` : joined || route,
    tag,
  };
}

// R-578 (supabase 0095): "Send a test alert". A test's tag is 'mettleup-test-<alert id>'. Once it is shown, this
// worker tells the gym server (panel_test_alert_shown: the alert id only, nothing about the person or the device) and
// any open admin app tab, so the alerts card can say "It showed on this device at 7:41 pm". The gym server is reached
// the way the page reaches it: our own address (/sb) on our site, Supabase's own address otherwise or if that fails.
// The key is the public one the page ships with (src/lib/supabase.ts); the call checks nothing but the alert id.
const TEST_TAG = /^mettleup-test-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;
const OUR_HOSTS = ['app.mettleup.fit', 'forgeai.aakashpahuja.in'];
const GYM_SERVER = 'https://hdxzqbdiokjklnypfisq.supabase.co';
const PUBLIC_KEY = 'sb_publishable_-GBJ1u036bdCX2mtff3ghQ_Gx-hZyGo';

/** The test alert's id in a notice tag, or null (pure; also read by test/crm/webPush.test.ts). */
function testAlertId(tag) {
  const m = TEST_TAG.exec(typeof tag === 'string' ? tag : '');
  return m ? m[1] : null;
}

/** Tell the gym server, then any open tab, that this test was shown. Never throws. */
async function testShown(id) {
  const host = new URL(self.location.origin).hostname;
  const bases = OUR_HOSTS.includes(host) ? [`${self.location.origin}/sb`, GYM_SERVER] : [GYM_SERVER];
  const opts = { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: PUBLIC_KEY }, body: JSON.stringify({ p_alert: id }) };
  for (const base of bases) {
    try {
      const res = await fetch(`${base}/rest/v1/rpc/panel_test_alert_shown`, opts);
      if (res.ok) break;
      console.warn('[sw] the test alert was shown, but the gym server answered', res.status);
    } catch (err) {
      console.warn('[sw] the test alert was shown, but the gym server could not be told', err);
    }
  }
  try {
    for (const c of await self.clients.matchAll({ type: 'window', includeUncontrolled: true })) c.postMessage({ type: 'mettleup-test-shown', id });
  } catch (err) {
    console.warn('[sw] could not tell the open admin app about the test alert', err);
  }
}

// R-1256 (F270, owner's list, 27 Nov 2026): the alert rang, and the list on the open page still said the old thing for up to
// 2 minutes. An open page reads its lists at once when an alert comes in (src/crm/logic/panelNews.ts). It says only "there
// is something new", never what.
/** Tell every open page of the admin app that something is new. Never throws. */
async function tellPages() {
  try {
    for (const c of panelWindows(await self.clients.matchAll({ type: 'window', includeUncontrolled: true }))) c.postMessage({ type: 'mettleup-news' });
  } catch (err) {
    console.warn('[sw] could not tell the open admin app that something is new', err);
  }
}

self.addEventListener('push', (e) => {
  let m = null;
  try {
    m = e.data ? e.data.json() : null;
  } catch (err) {
    console.warn('[sw] a push that is not JSON', err);
  }
  const n = pushNotice(m);
  e.waitUntil(
    (async () => {
      await self.registration.showNotification(n.title, { body: n.body, tag: n.tag, icon: '/brand/admin-icon-192.png', badge: '/brand/admin-badge-96.png', data: { route: n.route } });
      const test = testAlertId(n.tag);
      if (test) await testShown(test);
      else await tellPages();
    })(),
  );
});

// R-1189 (F582, owner, 23 Dec 2026): "tapping the notification on the phone did not really take me to the desired place,
// but just on the today section". A tap ends at its page in every case that a browser allows.
/** How long the open page may take to say that it opens the alert itself. */
const ASK_MS = 700;
/** The kind of the message. A new kind of address needs a higher number, here and in src/crm/ui/alertTaps.ts. */
const ASK_V = 1;
/** How long an old page may load new before it comes to the front (the load then ends in front of the desk). */
const LOAD_MS = 1000;

/** The open windows of the admin app. Never a gym's join page or the demo gym. Pure. */
function panelWindows(list) {
  return list.filter((c) => {
    const u = new URL(c.url);
    return u.origin === self.location.origin && (u.pathname === '/' || u.pathname === '/index.html') && u.searchParams.get('demo') !== '1';
  });
}

/** Of these windows, the one in use, else one that can be seen, else the first. Pure. */
function panelWindow(ours) {
  return ours.find((c) => c.focused) || ours.find((c) => c.visibilityState === 'visible') || ours[0] || null;
}

/**
 * True when every open page of the admin app is of a version that takes this kind of message, also when one is busy now:
 * a browser question is open on it, the phone put it to sleep, or the computer is slow. Such a page holds one lock of its
 * version (src/crm/ui/alertTaps.ts TAPS_LOCK) for as long as it lives. It is never loaded new, so nothing typed is lost:
 * the message waits in it. The locks are counted: Chrome gives a lock another id than the page (cloud run 51419730508).
 * False in a browser without locks. Never throws.
 */
async function takesTaps(pages) {
  try {
    const { held } = await self.navigator.locks.query();
    return held.filter((l) => l.name === `mettleup-alert-taps-v${ASK_V}`).length >= pages.length;
  } catch {
    // No locks in this browser: the page is taken as an old one, as before.
    return false;
  }
}

/** Ask the open page to open the alert (src/crm/ui/alertTaps.ts): true when it answered in time. Never throws. */
function askPage(page, route) {
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    const end = (ok) => {
      clearTimeout(timer);
      channel.port1.close();
      resolve(ok);
    };
    const timer = setTimeout(() => end(false), ASK_MS);
    channel.port1.onmessage = (e) => {
      if (e.data && e.data.ok === true) end(true);
    };
    try {
      page.postMessage({ type: 'mettleup-open', v: ASK_V, route, at: Date.now() }, [channel.port2]);
    } catch (err) {
      console.warn('[sw] could not ask the open page', err);
      end(false);
    }
  });
}

/** Load an old page new at the alert: its window, 'slow' when the load takes long, or null when the browser refuses. Never throws. */
function loadNew(page, route) {
  const moved = (async () => {
    try {
      const win = await page.navigate(new URL(`/?open=${Date.now()}#${route}`, self.location.origin).href);
      if (win) return win;
      console.warn('[sw] the browser did not move the open page');
    } catch (err) {
      console.warn('[sw] could not open the page in the open tab', err);
    }
    return null;
  })();
  let timer;
  const slow = new Promise((resolve) => {
    timer = setTimeout(() => resolve('slow'), LOAD_MS);
  });
  return Promise.race([moved, slow]).finally(() => clearTimeout(timer));
}

/**
 * A tap on an alert. Chrome gives ONE right for a tap, for 10 seconds, and focus() and openWindow() both use it up;
 * navigate() needs none. So the page is asked and moved first, and the window comes to the front last.
 */
async function openPanel(route) {
  const url = new URL(`/#${route}`, self.location.origin).href;
  const newWindow = async () => {
    try {
      await self.clients.openWindow(url);
      return true;
    } catch (err) {
      console.warn('[sw] could not open a new window', err);
      return false;
    }
  };
  const pages = panelWindows(await self.clients.matchAll({ type: 'window', includeUncontrolled: true }));
  const page = panelWindow(pages);
  if (!page) {
    await newWindow();
    return;
  }
  const win = (await askPage(page, route)) || (await takesTaps(pages)) ? page : await loadNew(page, route);
  if (win) {
    try {
      await (win === 'slow' ? page : win).focus();
    } catch (err) {
      console.warn('[sw] could not bring the admin app to the front', err);
      await newWindow();
    }
    return;
  }
  if (await newWindow()) return;
  // The last way: a page of this version still has the question of askPage, and takes it when it wakes.
  try {
    await page.focus();
  } catch (err) {
    console.warn('[sw] could not bring the admin app to the front', err);
  }
}

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const route = pushNotice({ route: e.notification.data && e.notification.data.route }).route;
  e.waitUntil(openPanel(route));
});

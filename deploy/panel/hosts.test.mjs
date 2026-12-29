// node --test deploy/panel  (CI: ci.yml "Panel Worker tests"). MettleUp's addresses, R-105.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { APP_ORIGIN, GYMS_HOST, GYMS_ORIGIN, JOIN_LINK_PATHS, MOVE_KEYS, OLD_HOST, handleMove, joinOrigin, linksAnswer, routeFor, safePath } from './hosts.js';
import { videosNow } from './helpVideos.js';
import worker from './worker.js';
import { STAMP } from './proxy.js';
import { ASSET_LINKS, PLAY_PREVIOUS_SIGNING_SHA256, PLAY_SIGNING_SHA256, PREVIEW_KEY_SHA256, RELEASE_KEY_SHA256 } from './wellKnown.js';

const go = (host, path, search = '', method = 'GET', opts) => routeFor(host, path, search, method, opts);

test('mettleup.in and both www hosts send people to mettleup.fit, same path', () => {
  for (const h of ['www.mettleup.fit', 'mettleup.in', 'www.mettleup.in', 'WWW.METTLEUP.IN']) {
    assert.deepEqual(go(h, '/'), { kind: 'redirect', to: 'https://mettleup.fit/', status: 301 });
    assert.deepEqual(go(h, '/j/ABC123', '?x=1'), { kind: 'redirect', to: 'https://mettleup.fit/j/ABC123?x=1', status: 301 });
  }
  // A POST keeps its method (308), never turned into a GET.
  assert.equal(go('mettleup.in', '/api/lead', '', 'POST').status, 308);
});

test('mettleup.fit is the member page (F184); /gyms and the old /home go to gyms.mettleup.fit; the rest moves to app.mettleup.fit', () => {
  assert.deepEqual(go('mettleup.fit', '/'), { kind: 'members' });
  assert.deepEqual(go('mettleup.fit', '/', '?utm=ig'), { kind: 'members' });
  for (const p of ['/gyms', '/gyms/', '/gyms/index.html', '/home', '/home/', '/home/index.html']) {
    assert.deepEqual(go('mettleup.fit', p), { kind: 'redirect', to: 'https://gyms.mettleup.fit/', status: 301 }, p);
  }
  // The query rides along (a member's ?from=member, a campaign's ?utm=...).
  assert.deepEqual(go('mettleup.fit', '/gyms', '?from=member'), { kind: 'redirect', to: 'https://gyms.mettleup.fit/?from=member', status: 301 });
  assert.deepEqual(go('mettleup.fit', '/home', '?utm=wa'), { kind: 'redirect', to: 'https://gyms.mettleup.fit/?utm=wa', status: 301 });
  // The member page's own files, and the gym page's files and demo form (an old open tab still works).
  for (const keep of ['/member-site/member.js', '/member-site/shot-workout.webp', '/home/home.js', '/home/tiles.webp', '/api/lead', '/icons/admin-192.png', '/brand/mark.svg', '/.well-known/assetlinks.json', '/privacy', '/terms.html', '/data-agreement.html', '/delete-account', '/favicon.ico', '/refund', '/delivery.html', '/contact', '/about.html']) {
    assert.deepEqual(go('mettleup.fit', keep), { kind: 'app' }, keep);
  }
  assert.deepEqual(go('mettleup.fit', '/start'), { kind: 'redirect', to: `${APP_ORIGIN}/start`, status: 301 });
  assert.deepEqual(go('mettleup.fit', '/j/ABC123'), { kind: 'redirect', to: `${APP_ORIGIN}/j/ABC123`, status: 301 });
  // R-119: the demo gym lives at app.mettleup.fit/demo; an old link on the landing host lands there too.
  assert.deepEqual(go('mettleup.fit', '/demo'), { kind: 'redirect', to: `${APP_ORIGIN}/demo`, status: 301 });
  assert.deepEqual(go('mettleup.fit', '/sb/rest/v1/x', '', 'POST'), { kind: 'redirect', to: `${APP_ORIGIN}/sb/rest/v1/x`, status: 308 });
});

test('gyms.mettleup.fit is the gym landing page with its files and demo form (F184)', () => {
  assert.equal(GYMS_HOST, 'gyms.mettleup.fit');
  assert.deepEqual(go('gyms.mettleup.fit', '/'), { kind: 'landing' });
  assert.deepEqual(go('GYMS.METTLEUP.FIT', '/', '?from=member'), { kind: 'landing' });
  for (const keep of ['/home/home.js', '/home/dues-list.webp', '/api/lead', '/icons/admin-192.png', '/brand/mark.svg', '/favicon.ico', '/privacy', '/terms', '/data-agreement.html', '/delete-account.html', '/.well-known/assetlinks.json', '/refund.html', '/delivery', '/contact.html', '/about']) {
    assert.deepEqual(go('gyms.mettleup.fit', keep), { kind: 'app' }, keep);
  }
  assert.equal(go('gyms.mettleup.fit', '/api/lead', '', 'POST').kind, 'app');
  for (const p of ['/home', '/home/', '/gyms']) {
    assert.deepEqual(go('gyms.mettleup.fit', p, '?from=member'), { kind: 'redirect', to: `${GYMS_ORIGIN}/?from=member`, status: 301 }, p);
  }
  // The gym page's buttons lead to the admin app; a stray path there lands on the admin app too.
  assert.deepEqual(go('gyms.mettleup.fit', '/start'), { kind: 'redirect', to: `${APP_ORIGIN}/start`, status: 301 });
  assert.deepEqual(go('gyms.mettleup.fit', '/j/ABC123'), { kind: 'redirect', to: `${APP_ORIGIN}/j/ABC123`, status: 301 });
});

test('app.mettleup.fit is the admin app with everything it had; /home goes to gyms.mettleup.fit', () => {
  for (const p of ['/', '/start', '/demo', '/demo/', '/members/abc', '/sb/auth/v1/health', '/j/ABC123', '/c/ABC123', '/api/feedback', '/api/move', '/app', '/sw.js', '/privacy.html', '/.well-known/assetlinks.json']) {
    assert.deepEqual(go('app.mettleup.fit', p), { kind: 'app' }, p);
  }
  assert.deepEqual(go('app.mettleup.fit', '/home/'), { kind: 'redirect', to: `${GYMS_ORIGIN}/`, status: 301 });
  assert.deepEqual(go('app.mettleup.fit', '/home/home.js'), { kind: 'redirect', to: `${GYMS_ORIGIN}/home/home.js`, status: 301 });
});

test('the old address keeps everything for good; only /home moves (and not while MOVE is "off")', () => {
  for (const p of ['/', '/start', '/sb', '/sb/rest/v1/rpc/member_me', '/j/ABC123', '/c/ABC123', '/api/feedback', '/checkin', '/join', '/sw.js', '/app']) {
    assert.deepEqual(go(OLD_HOST, p), { kind: 'app' }, p);
  }
  assert.deepEqual(go(OLD_HOST, '/home'), { kind: 'redirect', to: 'https://gyms.mettleup.fit/', status: 301 });
  assert.deepEqual(go(OLD_HOST, '/home/'), { kind: 'redirect', to: 'https://gyms.mettleup.fit/', status: 301 });
  assert.deepEqual(go(OLD_HOST, '/home/', '', 'GET', { moveOld: false }), { kind: 'app' });
  // A laptop's wrangler dev or workers.dev: as before.
  assert.deepEqual(go('localhost', '/home/'), { kind: 'app' });
});

// ------------------------------------------------------------------ the sign-in hand-over

const payload = Buffer.from(JSON.stringify({ 'forgeai.cloudGym.v1': '{"gymId":"g1"}' })).toString('base64url');
const movePost = (origin, body, type = 'application/x-www-form-urlencoded') =>
  new Request(`${APP_ORIGIN}/api/move`, { method: 'POST', headers: { Origin: origin, 'Content-Type': type }, body });

test('the hand-over takes a form only from the old address, and writes nothing but the page', async () => {
  const ok = await handleMove(movePost(`https://${OLD_HOST}`, `m=${payload}&to=${encodeURIComponent('/members?x=1')}`));
  assert.equal(ok.status, 200);
  const html = await ok.text();
  assert.match(html, new RegExp(`<meta name="mettleup-move" content="${payload}">`));
  assert.match(html, /<meta name="mettleup-to" content="\/members\?x=1">/);
  assert.match(html, /<script src="\/move\.js"><\/script>/);
  assert.match(ok.headers.get('Content-Security-Policy'), /script-src 'self'/);
  assert.equal(ok.headers.get('Cache-Control'), 'no-store');
  assert.equal(ok.headers.get('Set-Cookie'), null);

  assert.equal((await handleMove(movePost('https://evil.example', `m=${payload}`))).status, 303); // refused: back to sign-in, nothing written
  assert.equal((await handleMove(movePost(null, `m=${payload}`))).status, 303); // refused: back to sign-in, nothing written
  assert.equal((await handleMove(new Request(`${APP_ORIGIN}/api/move`))).status, 303); // refused: back to sign-in, nothing written
  // Only base64url letters ride in the page: nothing can break out of the tag.
  assert.equal((await handleMove(movePost(`https://${OLD_HOST}`, 'm=%22%3E%3Cscript%3E'))).status, 303); // refused: back to sign-in, nothing written
  assert.equal((await handleMove(movePost(`https://${OLD_HOST}`, `m=${'a'.repeat(16_001)}`))).status, 303); // refused: back to sign-in, nothing written
  // Another site's address is never opened afterwards.
  const away = await (await handleMove(movePost(`https://${OLD_HOST}`, `m=${payload}&to=${encodeURIComponent('//evil.example/x')}`))).text();
  assert.match(away, /<meta name="mettleup-to" content="\/">/);
});

test('safePath keeps only this site’s own pages', () => {
  assert.equal(safePath('/start'), '/start');
  assert.equal(safePath('/members/abc?x=1'), '/members/abc?x=1');
  for (const bad of ['https://evil.example', '//evil.example', '/\\evil.example', 'start', '', '/a b', '/api/feedback', `/${'a'.repeat(400)}`]) {
    assert.equal(safePath(bad), '/', bad);
  }
});

test('the keys the hand-over may carry match the admin app and public/move.js', () => {
  const app = readFileSync(new URL('../../apps/dashboard/src/crm/move/move.ts', import.meta.url), 'utf8');
  const page = readFileSync(new URL('../../apps/dashboard/public/move.js', import.meta.url), 'utf8');
  assert.deepEqual(MOVE_KEYS, ['forgeai.cloudGym.v1', 'forgeai.branchKeys.v1', 'forgeai.theme.v1', 'forgeai.lang.v1']);
  assert.match(app, /MOVE_KEYS = \[CLOUD_GYM_KEY, BRANCH_KEYS, THEME_KEY, LANG_KEY\]/);
  // R-1000: the language goes along like dark/light, even when the new address is signed in already.
  assert.match(page, /key !== 'forgeai\.theme\.v1' && key !== 'forgeai\.lang\.v1'/);
  for (const k of MOVE_KEYS) assert.ok(page.includes(`'${k}'`), k);
});

// ------------------------------------------------------------------ the Worker end to end

function fakeEnv(vars = {}) {
  const seen = [];
  return {
    seen,
    env: {
      LANDING: 'live',
      MOVE: 'on',
      ...vars,
      ASSETS: { fetch: async (req) => (seen.push(new URL(req.url).pathname), new Response(`asset ${new URL(req.url).pathname}`, { headers: { 'Content-Type': 'text/html' } })) },
    },
  };
}
const ctx = { waitUntil() {} };

test('Worker: app.mettleup.fit/sb reaches the gym server with the stamp, exactly like the old address', async () => {
  const real = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (target, init) => (calls.push(String(target)), new Response('{"ok":true}', { status: 200, headers: { 'Content-Type': 'application/json' } }));
  try {
    for (const host of ['app.mettleup.fit', OLD_HOST]) {
      const { env } = fakeEnv();
      const res = await worker.fetch(new Request(`https://${host}/sb/auth/v1/health`), env, ctx);
      assert.equal(res.status, 200, host);
      assert.equal(res.headers.get(STAMP), '1', host);
    }
    assert.equal(calls.length, 2);
    assert.ok(calls.every((c) => c.endsWith('/auth/v1/health')));
  } finally {
    globalThis.fetch = real;
  }
});

test('Worker: "Get the app" (/app) goes to the Google Play page on Android (owner, 14 Nov 2026; every device: appLink.test.mjs)', async () => {
  const { env } = fakeEnv();
  const android = { 'User-Agent': 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Mobile Safari/537.36' };
  for (const p of ['/app', '/app/']) {
    const res = await worker.fetch(new Request(`https://app.mettleup.fit${p}`, { headers: android }), env, ctx);
    assert.equal(res.status, 302, p);
    assert.equal(res.headers.get('Location'), 'https://play.google.com/store/apps/details?id=com.mettleup.app', p);
  }
  // The member page's buttons and the join and check-in pages all link here, never to GitHub.
  for (const f of ['apps/dashboard/public/member-site/index.html', 'apps/dashboard/public/join.html', 'apps/dashboard/public/checkin.html']) {
    const html = readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');
    assert.ok(!/github\.com|coming soon\.<\/p>|downloaded file/i.test(html.replace(/iPhone[^<]*coming soon/gi, '')), f);
  }
});

test('Worker: member page at mettleup.fit, gym page at gyms.mettleup.fit, redirects, /api/moved and the hand-over host', async () => {
  let { env, seen } = fakeEnv();
  const members = await worker.fetch(new Request('https://mettleup.fit/'), env, ctx);
  assert.equal(await members.text(), 'asset /member-site/');
  const landing = await worker.fetch(new Request('https://gyms.mettleup.fit/?from=member'), env, ctx);
  assert.equal(await landing.text(), 'asset /home/');
  assert.deepEqual(seen, ['/member-site/', '/home/']);
  const gyms = await worker.fetch(new Request('https://mettleup.fit/gyms?from=member'), env, ctx);
  assert.equal(gyms.status, 301);
  assert.equal(gyms.headers.get('Location'), 'https://gyms.mettleup.fit/?from=member');

  const www = await worker.fetch(new Request('https://www.mettleup.in/j/ABC123'), env, ctx);
  assert.equal(www.status, 301);
  assert.equal(www.headers.get('Location'), 'https://mettleup.fit/j/ABC123');

  const oldHome = await worker.fetch(new Request(`https://${OLD_HOST}/home/`), env, ctx);
  assert.equal(oldHome.status, 301);
  assert.equal(oldHome.headers.get('Location'), 'https://gyms.mettleup.fit/');

  const moved = await (await worker.fetch(new Request(`https://${OLD_HOST}/api/moved`), env, ctx)).json();
  assert.deepEqual(moved, { move: true, to: APP_ORIGIN });
  ({ env } = fakeEnv({ MOVE: 'off' }));
  assert.deepEqual(await (await worker.fetch(new Request(`https://${OLD_HOST}/api/moved`), env, ctx)).json(), { move: false, to: APP_ORIGIN });
  // MOVE off: the old address's landing page stays where it was.
  assert.equal(await (await worker.fetch(new Request(`https://${OLD_HOST}/home/`), env, ctx)).text(), 'asset /home/');

  // The hand-over is answered only on app.mettleup.fit.
  const post = (host) => new Request(`https://${host}/api/move`, { method: 'POST', headers: { Origin: `https://${OLD_HOST}`, 'Content-Type': 'application/x-www-form-urlencoded' }, body: `m=${payload}` });
  assert.equal((await worker.fetch(post('app.mettleup.fit'), env, ctx)).status, 200);
  assert.equal((await worker.fetch(post(OLD_HOST), env, ctx)).status, 404);

  // The landing page hidden (LANDING off): mettleup.fit sends people to the admin app.
  ({ env } = fakeEnv({ LANDING: 'off' }));
  for (const host of ['mettleup.fit', 'gyms.mettleup.fit']) {
    const hidden = await worker.fetch(new Request(`https://${host}/`), env, ctx);
    assert.equal(hidden.status, 302, host);
    assert.equal(hidden.headers.get('Location'), `${APP_ORIGIN}/`, host);
  }
  assert.equal((await worker.fetch(new Request('https://app.mettleup.fit/member-site/'), env, ctx)).status, 404);
  // R-1418 (audit B-17): and a demo request that is still sent then is refused, not kept and not thanked.
  const lead = (LANDING) => worker.fetch(new Request('https://gyms.mettleup.fit/api/lead', { method: 'POST', body: JSON.stringify({ phone: '9829012345' }) }), fakeEnv({ LANDING }).env, ctx);
  assert.equal((await lead('off')).status, 404);
  assert.equal((await lead('live')).status, 503, 'the form itself answers when the page is live (no database in this test)');
});

test('audit B-18: the app file: /app/apk leads to the newest release, and to the list of releases when GitHub does not say which one it is', async () => {
  const real = [globalThis.fetch, globalThis.caches];
  const kept = new Map();
  const waits = [];
  globalThis.caches = { default: { match: async (r) => kept.get(r.url)?.clone(), put: async (r, a) => void kept.set(r.url, a) } };
  const apk = async (said) => {
    globalThis.fetch = said;
    const r = await worker.fetch(new Request('https://app.mettleup.fit/app/apk'), fakeEnv().env, { waitUntil: (p) => waits.push(p) });
    await Promise.all(waits);
    return [r.status, r.headers.get('Location'), r.headers.get('Cache-Control')];
  };
  const REPO = 'https://github.com/aucksy/ForgeAI/releases';
  const down = async () => { throw new Error('no answer'); };
  try {
    assert.deepEqual(await apk(down), [302, `${REPO}/latest`, 'no-store']);
    assert.deepEqual(await apk(async () => new Response(null, { status: 302, headers: { Location: `${REPO}/tag/v9.8.7` } })), [302, `${REPO}/download/v9.8.7/mettleup-v9.8.7.apk`, 'no-store']);
    assert.deepEqual(await apk(down), [302, `${REPO}/download/v9.8.7/mettleup-v9.8.7.apk`, 'no-store'], 'the version is kept for 10 minutes');
  } finally {
    [globalThis.fetch, globalThis.caches] = real;
  }
});

test('audit B-18: the file for Google Play: only the console page of Google may read it, only with GET, and a version that is not there says so', async () => {
  const real = globalThis.fetch;
  const asked = [];
  globalThis.fetch = async (u) => (asked.push(String(u)), String(u).includes('v9.8.7') ? new Response('bundle', { headers: { 'Content-Length': '6' } }) : new Response('no', { status: 404 }));
  const get = (path, method = 'GET') => worker.fetch(new Request(`https://app.mettleup.fit${path}`, { method }), fakeEnv().env, ctx);
  try {
    const ok = await get('/dl/v9.8.7.aab');
    assert.deepEqual([ok.status, await ok.text(), ok.headers.get('Access-Control-Allow-Origin'), ok.headers.get('Content-Type')], [200, 'bundle', 'https://play.google.com', 'application/octet-stream']);
    assert.equal((await get('/dl/v9.8.7/store-icon.png')).headers.get('Content-Type'), 'image/png');
    assert.equal((await get('/dl/v1.0.0.aab')).status, 404);
    assert.equal((await get('/dl/v9.8.7.aab', 'POST')).status, 405);
    assert.equal((await get('/dl/v9.8.7.aab', 'OPTIONS')).status, 204);
    const before = asked.length;
    await get('/dl/v9.8.7/../../other.aab');
    await get('/dl/v9.8.7/other-file.png');
    assert.equal(asked.length, before, 'no other file of the release can be asked for');
  } finally {
    globalThis.fetch = real;
  }
});

test('wrangler: every address is a custom domain, the old one kept; the Worker runs first except for plain files', () => {
  const raw = readFileSync(new URL('./wrangler.jsonc', import.meta.url), 'utf8');
  for (const h of ['forgeai.aakashpahuja.in', 'app.mettleup.fit', 'mettleup.fit', 'gyms.mettleup.fit', 'www.mettleup.fit', 'mettleup.in', 'www.mettleup.in']) {
    assert.match(raw, new RegExp(`\\{ "pattern": "${h.replace(/\./g, '\\.')}", "custom_domain": true \\}`), h);
  }
  // R-1264 (D4): the small files that are the same on every host are free too; wranglerFiles.test.mjs holds the reasons.
  assert.ok(raw.includes('"run_worker_first": ["/*", "!/assets/*", "!/sw.js", "!/manifest.webmanifest", "!/favicon.ico", "!/favicon.svg", "!/icons/*", "!/brand/*", "!/vendor/*", "!/move.js"]'));
  assert.match(raw, /"MOVE": "on"/);
});

// F396 (R-1085): the file now comes from wellKnown.js (the Worker answers it first); the old ForgeAI app is left out
// and Google Play's signing keys sit beside our release key; the Preview app has its own statement (preview key).
test('Android link check: the MettleUp app, our release key and Play\'s signing keys, one file for every address', () => {
  const links = ASSET_LINKS;
  const pkgs = links.map((l) => l.target.package_name).sort();
  assert.deepEqual(pkgs, ['com.mettleup.app', 'com.mettleup.app.preview']);
  const prints = new Set(links.flatMap((l) => l.target.sha256_cert_fingerprints));
  for (const fp of [RELEASE_KEY_SHA256, PLAY_SIGNING_SHA256, PLAY_PREVIOUS_SIGNING_SHA256, PREVIEW_KEY_SHA256]) assert.ok(prints.has(fp), fp);
  assert.equal(RELEASE_KEY_SHA256, 'B2:B0:C2:11:5C:A2:13:62:D4:EB:50:C0:70:97:5C:74:8E:2E:9B:37:93:DC:87:32:53:17:43:B5:2D:85:75:B2');
  for (const l of links) assert.deepEqual(l.relation, ['delegate_permission/common.handle_all_urls']);
});

// ------------------------------------------------------------------ R-539: join.mettleup.fit's two public pages

test('join.mettleup.fit: the friend invite and "Become a member" pages and only their calls; the rest is the gym pages', () => {
  for (const p of ['/f/ABCD2345', '/f/ABCD2345/', '/f/', '/m/QA0002', '/m/QA0002/', '/api/friend', '/api/self-join', '/api/self-join/pay-info', '/api/self-join/pay-check', '/api/phone-code/inbound/start', '/api/phone-code/inbound/status', '/privacy', '/privacy.html', '/favicon.ico', '/vendor/qrcode-generator-2.0.4.js']) {
    assert.deepEqual(go('join.mettleup.fit', p, '', p.startsWith('/api/') ? 'POST' : 'GET'), { kind: 'joinlink' }, p);
  }
  assert.deepEqual(go('JOIN.METTLEUP.FIT', '/f/ABCD2345'), { kind: 'joinlink' });
  // Nothing else of the admin app: its pages, sign-in, gym server, other links, other calls.
  for (const p of ['/', '/start', '/demo', '/members/abc', '/index.html', '/sw.js', '/manifest.webmanifest', '/sb/rest/v1/rpc/crm_pull', '/j/ABC123', '/c/ABC123', '/api/feedback', '/api/move', '/api/moved', '/api/links', '/api/phone-code/send', '/api/assist', '/api/pay/x', '/app', '/f/ABCD2345/x', '/f/../sb', '/terms', '/shakti-gym', '/gym-page/page.js', '/robots.txt']) {
    assert.deepEqual(go('join.mettleup.fit', p), { kind: 'gympage' }, p);
  }
  // app.mettleup.fit keeps both pages for good (every link already sent).
  for (const p of ['/f/ABCD2345', '/m/QA0002', '/api/friend', '/api/self-join', '/api/links']) assert.deepEqual(go('app.mettleup.fit', p), { kind: 'app' }, p);
});

test('the friend and "Become a member" pages call only what join.mettleup.fit serves', () => {
  const pub = (f) => readFileSync(new URL(`../../apps/dashboard/public/${f}`, import.meta.url), 'utf8');
  for (const f of ['friend.html', 'join-online.html']) {
    // Every same-site address in the page: fetch('/...'), href="/...", '/api/self-join/' + what.
    const paths = [...pub(f).matchAll(/["'](\/[A-Za-z0-9/_.-]*)/g)].map((m) => m[1].replace(/\/$/, '/pay-info'));
    assert.ok(paths.length > 0, f);
    for (const p of paths) assert.ok(JOIN_LINK_PATHS.some((re) => re.test(p)), `${f}: ${p} is not served on join.mettleup.fit`);
  }
});

test('joinOrigin: join.mettleup.fit only when JOIN_HOST says exactly that; else app.mettleup.fit', () => {
  assert.equal(joinOrigin({}), APP_ORIGIN);
  assert.equal(joinOrigin(undefined), APP_ORIGIN);
  assert.equal(joinOrigin({ JOIN_HOST: '' }), APP_ORIGIN);
  assert.equal(joinOrigin({ JOIN_HOST: 'evil.example' }), APP_ORIGIN);
  assert.equal(joinOrigin({ JOIN_HOST: 'https://join.mettleup.fit' }), APP_ORIGIN);
  assert.equal(joinOrigin({ JOIN_HOST: 'join.mettleup.fit' }), 'https://join.mettleup.fit');
  assert.equal(joinOrigin({ JOIN_HOST: ' JOIN.mettleup.fit ' }), 'https://join.mettleup.fit');
});

test('Worker: /api/videos gives the two names with no sign-in, also with no link set, and only for a read (R-1334)', async () => {
  const { env } = fakeEnv();
  const res = await worker.fetch(new Request('https://app.mettleup.fit/api/videos'), env, ctx);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), videosNow());
  assert.equal((await worker.fetch(new Request('https://app.mettleup.fit/api/videos', { method: 'POST', body: '{}' }), env, ctx)).status, 405);
});

test('Worker: /api/links says where the links point; join.mettleup.fit refuses everything but its two pages', async () => {
  let { env, seen } = fakeEnv();
  assert.deepEqual(await (await linksAnswer(env)).json(), { join: APP_ORIGIN });
  const links = await worker.fetch(new Request('https://app.mettleup.fit/api/links'), env, ctx);
  assert.equal(links.status, 200);
  assert.equal(links.headers.get('Access-Control-Allow-Origin'), '*');
  assert.deepEqual(await links.json(), { join: APP_ORIGIN });
  assert.deepEqual(await (await worker.fetch(new Request(`https://${OLD_HOST}/api/links`), env, ctx)).json(), { join: APP_ORIGIN });
  ({ env, seen } = fakeEnv({ JOIN_HOST: 'join.mettleup.fit' }));
  assert.deepEqual(await (await worker.fetch(new Request('https://app.mettleup.fit/api/links'), env, ctx)).json(), { join: 'https://join.mettleup.fit' });

  // join.mettleup.fit with the gym pages off (today): the admin app, its gym server and its other calls are "not here".
  for (const p of ['/', '/start', '/index.html', '/sw.js', '/sb/rest/v1/rpc/crm_pull', '/j/ABC123', '/c/ABC123', '/api/feedback', '/api/links', '/api/videos', '/api/moved']) {
    const res = await worker.fetch(new Request(`https://join.mettleup.fit${p}`), env, ctx);
    assert.equal(res.status, 404, p);
    assert.match(await res.text(), /This gym page is not here/, p);
  }
  assert.deepEqual(seen, []);
  // Its two pages' own parts are served as on app.mettleup.fit.
  assert.equal(await (await worker.fetch(new Request('https://join.mettleup.fit/privacy'), env, ctx)).text(), 'asset /privacy');
  const post = (path, body) => new Request(`https://join.mettleup.fit${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
  // A broken form reaches the friend form's own checks (400), not "not here".
  const friend = await worker.fetch(post('/api/friend', 'not json'), env, ctx);
  assert.equal(friend.status, 400);
  assert.deepEqual(await friend.json(), { error: 'BAD_REQUEST' });
  const join = await worker.fetch(post('/api/self-join', 'not json'), env, ctx);
  assert.notEqual(join.status, 404);
});

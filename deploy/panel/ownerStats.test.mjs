// node --test deploy/panel  (CI: ci.yml "Panel Worker tests"). F689 (R-1435): the public stats page mettleup.fit/@aucksy.
// EXAMPLES ONLY: the numbers, days and kinds here are made up (this repository is public).
import assert from 'node:assert/strict';
import { afterEach, beforeEach, mock, test } from 'node:test';

import { PAGE_CSP } from './gymPageServe.js';
import { checkStats, didNotOpen, handleOwnerStats, notHere, renderStatsPage } from './ownerStats.js';
import worker from './worker.js';

const OK = {
  state: 'ok', v: 1, kg: 2700000, workouts: 540, hours: 700, weeks: 60, since: '2022-05',
  years: [[2024, 200], [2025, 240], [2026, 100]],
  best: [['leg_press', 120, 12], ['sumo_deadlift', 92.5, 1]],
  recent: [['2026-12-28', 'push'], ['2026-12-26', 'other']],
  updated: '2026-12-29',
};
const SITE = 'https://mettleup.fit';

// ------------------------------------------------------------------ a pretend edge and a pretend database

const real = { caches: globalThis.caches, fetch: globalThis.fetch, warn: console.warn, error: console.error };
let store;
let calls;
let jobs;
let clock;
let reply;
const ctx = { waitUntil: (p) => jobs.push(p) };

beforeEach(() => {
  mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-29T12:00:00+05:30') }); // the page is drawn on this day
  store = new Map();
  calls = [];
  jobs = [];
  clock = 0;
  reply = () => OK;
  console.warn = () => {};
  console.error = () => {};
  globalThis.caches = {
    default: {
      match: async (req) => {
        const e = store.get(req.url);
        return e && e.until > clock ? new Response(e.body) : undefined;
      },
      put: async (req, res) => {
        const age = Number(/max-age=(\d+)/.exec(res.headers.get('Cache-Control'))[1]);
        store.set(req.url, { body: await res.text(), until: clock + age });
      },
      delete: async (req) => store.delete(req.url),
    },
  };
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    const r = await reply(init);
    return r instanceof Response ? r : new Response(JSON.stringify(r), { status: 200 });
  };
});
afterEach(() => {
  mock.timers.reset();
  globalThis.caches = real.caches;
  globalThis.fetch = real.fetch;
  console.warn = real.warn;
  console.error = real.error;
});

async function open(path, init) {
  const request = new Request(`${SITE}${path}`, init);
  const res = await handleOwnerStats(request, ctx, new URL(request.url));
  await Promise.all(jobs.splice(0));
  return res;
}
const silent = () => { throw new TypeError('no connection'); };
const HOUR = 3600;

// ------------------------------------------------------------------ the page and the numbers

test('the page: every number with its label, our headers, and one question to the database without any input', async () => {
  const res = await open('/@aucksy?utm=x');
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('Content-Type'), 'text/html; charset=utf-8');
  assert.equal(res.headers.get('Cache-Control'), 'public, max-age=300');
  assert.equal(res.headers.get('X-Robots-Tag'), null);
  assert.equal(res.headers.get('X-Content-Type-Options'), 'nosniff');
  assert.equal(res.headers.get('Referrer-Policy'), 'strict-origin-when-cross-origin');
  // The policy of the gym pages, but with no script at all.
  assert.equal(res.headers.get('Content-Security-Policy'), PAGE_CSP.replace("script-src 'self'", "script-src 'none'"));
  const html = await res.text();
  for (const want of ['Aakash Pahuja', 'Lifting since May 2022.', '<b>2,700,000</b><span>kg lifted in total</span>', '<dt>workouts</dt><dd>540</dd>', '<dt>hours of training</dt><dd>700</dd>',
    '<dt>weeks in a row, his best streak</dt><dd>60</dd>', '<span>Leg press</span><b>120 kg x 12 reps</b>', '<span>Sumo deadlift</span><b>92.5 kg x 1 rep</b>', '<span>Push</span><span class="soft">28 Dec 2026</span>',
    '<span>Workout</span><span class="soft">26 Dec 2026</span>', 'Updated 29 Dec 2026.', '2026 so far', 'Get the app, free', '<link rel="canonical" href="https://mettleup.fit/@aucksy">']) assert.ok(html.includes(want), want);
  assert.doesNotMatch(html, /<script|noindex|utm=x/);
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /\/rest\/v1\/rpc\/public_stats_page$/);
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(calls[0].init.body, '{}');
});

test('the rocket line only from 2,608,000 kg up', () => {
  const now = new Date('2026-12-29T12:00:00Z');
  assert.match(renderStatsPage(checkStats({ ...OK, kg: 2608000 }), now), /SLS Moon rocket/);
  assert.doesNotMatch(renderStatsPage(checkStats({ ...OK, kg: 2607999 }), now), /rocket/);
});

test('the numbers for another site: the same as the page, and any site may read them', async () => {
  for (const path of ['/@aucksy.json', '/@AUCKSY.json']) {
    const res = await open(path);
    assert.equal(res.status, 200, path);
    assert.equal(res.headers.get('Access-Control-Allow-Origin'), '*');
    assert.equal(res.headers.get('Cache-Control'), 'public, max-age=300');
    assert.match(res.headers.get('Content-Type'), /^application\/json/);
    assert.deepEqual(await res.json(), { kg: 2700000, workouts: 540, hours: 700, weeks: 60, updated: '2026-12-29' });
  }
});

test('big letters and a / at the end open the same page; %40 goes to the form with @ and keeps the query', async () => {
  const first = await (await open('/@aucksy')).text();
  for (const path of ['/@AUCKSY', '/@Aucksy/', '/@aucksy/']) {
    const res = await open(path);
    assert.equal(res.status, 200, path);
    assert.equal(await res.text(), first, path);
  }
  for (const [path, to] of [['/%40aucksy', '/@aucksy'], ['/%40AUCKSY/?a=1', '/@aucksy?a=1'], ['/%40aucksy.json?a=1', '/@aucksy.json?a=1']]) {
    const res = await open(path);
    assert.equal(res.status, 301, path);
    assert.equal(res.headers.get('Location'), `${SITE}${to}`);
  }
  assert.equal(calls.length, 1);
});

test('30 other names: the same "not here" for each one, and the database is never asked', async () => {
  const names = ['/@', '/@someone', '/@aucksy2', '/@aucks', '/@xaucksy', '/@aucksy.', '/@aucksy.jso', '/@aucksy.json/', '/@aucksy.json2', '/@aucksy/x', '/@aucksy//', '/@aucksy/@aucksy',
    '/@person@example.com', '/@+919800000000', '/@9800000000', '/@00000000-0000-4000-8000-000000000000', '/@..', '/@%00', '/@aucksy%00', '/@%E0%A4%A', '/@%61ucksy', '/@aucksy%20', '/@aucksy%2F', '/@admin',
    '/@null', '/@public_stats_page', '/%40', '/%40someone', '/%40aucksy/x', '/@%3Cscript%3Ealert(1)%3C/script%3E'];
  assert.equal(names.length, 30);
  for (const path of names) {
    const res = await open(path);
    assert.equal(res.status, 404, path);
    assert.equal(res.headers.get('Cache-Control'), 'public, max-age=60', path);
    assert.equal(res.headers.get('X-Robots-Tag'), 'noindex', path);
    assert.match(res.headers.get('Content-Security-Policy'), /script-src 'none'/);
    assert.equal(await res.text(), notHere(), path);
  }
  assert.equal(calls.length, 0);
  assert.equal(store.size, 0);
});

test('only GET and HEAD: HEAD has the headers and no text, everything else is 405', async () => {
  const head = await open('/@aucksy', { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(await head.text(), '');
  assert.equal((await open('/@someone', { method: 'HEAD' })).status, 404);
  calls = [];
  for (const path of ['/@aucksy', '/@aucksy.json', '/%40aucksy', '/@someone']) {
    for (const method of ['POST', 'PUT', 'DELETE', 'OPTIONS']) {
      const res = await open(path, { method });
      assert.equal(res.status, 405, `${method} ${path}`);
      assert.equal(res.headers.get('Allow'), 'GET, HEAD');
    }
  }
  assert.equal(calls.length, 0);
});

// ------------------------------------------------------------------ what is kept, and what happens when something is wrong

test('a good answer is kept 1 hour, then the database is asked again', async () => {
  await open('/@aucksy');
  clock = HOUR - 1;
  await open('/@aucksy.json');
  assert.equal(calls.length, 1);
  clock = HOUR + 1;
  reply = () => ({ ...OK, workouts: 541 });
  assert.equal((await (await open('/@aucksy.json')).json()).workouts, 541);
  assert.equal(calls.length, 2);
});

const BAD = {
  silent,
  'error 500': () => new Response('{"message":"x"}', { status: 500 }),
  'no such function yet': () => new Response('{"code":"PGRST202"}', { status: 404 }),
  'not JSON': () => new Response('<html>', { status: 200 }),
  'an off inside an error': () => new Response('{"state":"off"}', { status: 500 }),
  busy: () => ({ state: 'busy' }),
  nothing: () => null,
  'a list': () => [OK],
  'an unknown state': () => ({ state: 'later' }),
  'a text for a number': () => ({ ...OK, kg: '2700000' }),
  'a field less': () => { const { weeks, ...rest } = OK; return rest; },
};
for (const [name, bad] of Object.entries(BAD)) {
  test(`${name}: with nothing kept it "did not open" (503); with a spare the older numbers and their own date`, async () => {
    reply = bad;
    for (const path of ['/@aucksy', '/@aucksy.json']) {
      const res = await open(path);
      assert.equal(res.status, 503, path);
      assert.equal(res.headers.get('Cache-Control'), 'no-store');
      assert.equal(res.headers.get('Retry-After'), '60');
      if (path.endsWith('.json')) {
        assert.deepEqual(await res.json(), { error: 'TRY_AGAIN' });
        assert.equal(res.headers.get('Access-Control-Allow-Origin'), '*');
      } else {
        assert.equal(await res.text(), didNotOpen());
        assert.equal(res.headers.get('X-Robots-Tag'), 'noindex');
      }
    }
    assert.equal(calls.length, 1, 'the second visitor in the same minute asks nothing');
    clock = 61;
    reply = () => OK;
    assert.equal((await open('/@aucksy')).status, 200);
    // Six days later: the kept answer is over, the spare still stands.
    clock += 6 * 24 * HOUR;
    reply = bad;
    const res = await open('/@aucksy');
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('Cache-Control'), 'public, max-age=300');
    assert.match(await res.text(), /Updated 29 Dec 2026\./);
    assert.equal((await open('/@aucksy.json')).status, 200);
    assert.equal(calls.length, 3);
    // After 7 days the spare is over too.
    clock += 2 * 24 * HOUR;
    assert.equal((await open('/@aucksy')).status, 503);
  });
}

test('switched off: "not here" for 1 minute, the spare goes, and a silent database does not bring the numbers back', async () => {
  await open('/@aucksy');
  clock = HOUR + 1;
  reply = () => ({ state: 'off' });
  const page = await open('/@aucksy');
  assert.equal(page.status, 404);
  assert.equal(page.headers.get('Cache-Control'), 'public, max-age=60');
  assert.equal(page.headers.get('X-Robots-Tag'), 'noindex');
  assert.equal(await page.text(), notHere());
  const json = await open('/@aucksy.json');
  assert.equal(json.status, 404);
  assert.equal(json.headers.get('Access-Control-Allow-Origin'), '*');
  assert.match(json.headers.get('Cache-Control'), /max-age=60/);
  assert.deepEqual(await json.json(), { error: 'NOT_HERE' });
  assert.equal(calls.length, 2);
  clock += 61;
  reply = silent;
  assert.equal((await open('/@aucksy')).status, 503);
  clock += 61;
  reply = () => OK;
  assert.equal((await open('/@aucksy')).status, 200);
});

test('a database that needs more than 3 seconds is left; the next visitor in the same minute does not wait', async () => {
  let keep;
  reply = (init) => new Promise((_, no) => {
    keep = setInterval(() => no(new Error('the page waited too long')), 8000);
    init.signal.addEventListener('abort', () => { clearInterval(keep); no(init.signal.reason); });
  });
  const start = performance.now();
  assert.equal((await open('/@aucksy')).status, 503);
  const waited = performance.now() - start;
  assert.ok(waited > 2500 && waited < 5000, `${waited} ms`);
  const again = performance.now();
  assert.equal((await open('/@aucksy')).status, 503);
  assert.ok(performance.now() - again < 500);
  assert.equal(calls.length, 1);
});

test('an edge that cannot keep anything still gives the page', async () => {
  const broken = async () => { throw new Error('edge'); };
  globalThis.caches = { default: { match: broken, put: broken, delete: broken } };
  assert.equal((await open('/@aucksy')).status, 200);
  globalThis.caches = undefined;
  assert.equal((await open('/@aucksy')).status, 200);
});

// ------------------------------------------------------------------ years and foreign text

test('"so far" stands only at the year that it is now in India', () => {
  const draw = (years, at) => renderStatsPage(checkStats({ ...OK, years }), new Date(at));
  const years = [[2025, 240], [2026, 100]];
  assert.match(draw(years, '2026-12-31T18:29:00Z'), /2026 so far/); // 23:59 on 31 December in India
  assert.doesNotMatch(draw(years, '2026-12-31T18:31:00Z'), /so far/); // 00:01 on 1 January: no workout yet
  assert.match(draw([...years, [2027, 1]], '2027-01-01T06:00:00Z'), /2027 so far/);
  // A year without a workout has no bar.
  const gap = draw([[2023, 5], [2024, 0], [2026, 7]], '2026-06-01T06:00:00Z');
  assert.doesNotMatch(gap, />2024/);
  assert.doesNotMatch(gap, />2025/);
  assert.match(gap, />2023</);
});

test('a script tag in any field never gets into the page: the answer is refused', async () => {
  const tag = '<script>alert(1)</script>';
  for (const field of Object.keys(OK).filter((k) => k !== 'state' && k !== 'v')) {
    for (const value of [tag, [[tag, 1, 1]], [[2026, tag]], [['leg_press', tag, 1]], [['2026-12-28', tag]]]) assert.equal(checkStats({ ...OK, [field]: value }), null, field);
  }
  for (const key of ['constructor', '__proto__', 'toString']) {
    assert.equal(checkStats({ ...OK, best: [[key, 1, 1]] }), null);
    assert.equal(checkStats({ ...OK, recent: [['2026-12-28', key]] }), null);
  }
  // A field that we do not know is left out.
  reply = () => ({ ...OK, note: tag });
  assert.ok(!(await (await open('/@aucksy')).text()).includes('<script'));
});

// ------------------------------------------------------------------ through the Worker

test('Worker: the page on mettleup.fit, the short address, other names, and no change on the other addresses', async () => {
  const env = { LANDING: 'live', MOVE: 'on', ASSETS: { fetch: async (r) => new Response(`asset ${new URL(r.url).pathname}`) } };
  const get = (url, init) => worker.fetch(new Request(url, init), env, ctx);
  const page = await get(`${SITE}/@aucksy`);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /kg lifted in total/);
  const short = await get(`${SITE}/aucksy?a=1`);
  assert.equal(short.status, 301);
  assert.equal(short.headers.get('Location'), `${SITE}/@aucksy?a=1`);
  calls = [];
  const other = await get(`${SITE}/@someone`);
  assert.equal(other.status, 404);
  assert.equal(await other.text(), notHere());
  assert.equal((await get(`${SITE}/@aucksy`, { method: 'POST', body: '{}' })).status, 405);
  assert.equal(await (await get(`${SITE}/`)).text(), 'asset /member-site/');
  assert.equal(await (await get(`${SITE}/privacy`)).text(), 'asset /privacy');
  assert.equal(await (await get('https://app.mettleup.fit/@aucksy')).text(), 'asset /@aucksy');
  assert.equal(calls.length, 0);
});

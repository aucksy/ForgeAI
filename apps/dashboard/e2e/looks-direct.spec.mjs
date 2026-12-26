// R-1264 (openspec fewer-calls-from-a-desk): what an open panel asks again and again goes to the gym server directly, and our
// own server is the second way. The panel runs here under its real address, https://app.mettleup.fit, because only there it
// uses two ways. NOTHING of this file reaches the live site: the first rule answers or stops every request itself, and the
// offline helper is switched off, because it would go round the rules.
import { expect, test } from '@playwright/test';

import { FakeServer, NoSuchFunction, addMember, addPlan, open, openApp, see, sell, settle, startOnlineGym, wait } from './support.mjs';

const OUR_HOST = 'app.mettleup.fit';
const GYM_SERVER = 'hdxzqbdiokjklnypfisq.supabase.co';
const LOCAL = 'http://localhost:4181'; // the built panel (playwright.config.mjs)
const RPC = /\/rest\/v1\/rpc\/([a-z0-9_]+)/;
/** Files that come without a run of our Worker (deploy/panel/wrangler.jsonc). */
const FREE = /^\/(assets|icons|brand|vendor)\/|^\/(sw\.js|manifest\.webmanifest|favicon\.(ico|svg)|move\.js)$/;
const RECORDS_AND_LISTS = ['crm_pull', 'owner_orders', 'owner_alert_list', 'owner_alerts', 'owner_plan_requests', 'owner_talk_count', 'owner_offers', 'staff_new_pin_asks'];

test.use({ baseURL: `https://${OUR_HOST}/`, serviceWorkers: 'block' });
test.setTimeout(180_000);

/** The two ways to one pretend gym server. `way.direct`: 'ok' | 'refused' | 'hangs'. `way.ours`: 'ok' | 'limit' (Cloudflare's 429). */
async function twoWays(page) {
  const way = { direct: 'ok', ours: 'ok' };
  /** Every question that starts our Worker: a function's name, or a path. And the functions asked directly. */
  const ours = [];
  const direct = [];
  const held = [];
  page.on('request', (r) => {
    const u = new URL(r.url());
    const fn = RPC.exec(u.pathname)?.[1];
    if (u.hostname === GYM_SERVER) direct.push(fn ?? u.pathname);
    else if (u.hostname === OUR_HOST && !FREE.test(u.pathname)) ours.push(fn ?? u.pathname);
  });

  const context = page.context();
  await context.route('**/*', async (route) => {
    const u = new URL(route.request().url());
    if (u.hostname !== OUR_HOST) return route.abort();
    if (u.pathname === '/api/switches') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ gymPages: false }) });
    if (u.pathname.startsWith('/api/')) return route.fulfill({ status: 404, contentType: 'text/plain', body: 'not here' });
    return route.fulfill({ response: await route.fetch({ url: `${LOCAL}${u.pathname}${u.search}` }) });
  });

  const server = new FakeServer();
  const attach = server.attach.bind(server);
  // openApp attaches the pretend server; our rule for the functions comes after it, so it wins.
  server.attach = async (ctx) => {
    await attach(ctx);
    await ctx.route(RPC, async (route) => {
      const u = new URL(route.request().url());
      const isDirect = u.hostname === GYM_SERVER;
      if (isDirect && way.direct === 'refused') return route.abort('connectionrefused');
      if (isDirect && way.direct === 'hangs') return void held.push(route);
      if (!isDirect && way.ours === 'limit') return route.fulfill({ status: 429, contentType: 'text/html', body: 'error code: 1027' });
      const headers = isDirect ? {} : { 'X-Forge-Proxy': '1' };
      const say = (status, body) => route.fulfill({ status, headers, contentType: 'application/json', body: JSON.stringify(body) });
      try {
        return await say(200, server.answer(RPC.exec(u.pathname)[1], route.request().postDataJSON() ?? {}) ?? null);
      } catch (e) {
        if (e instanceof NoSuchFunction) return say(404, { code: 'PGRST202', message: e.message, details: null, hint: null });
        return say(400, { message: String(e?.message ?? e), code: 'P0001', details: null, hint: null });
      }
    });
  };
  const end = async () => {
    for (const r of held) await r.abort().catch(() => undefined); // already stopped by the panel
  };
  return { way, ours, direct, server, end };
}

const offlineBar = (page) => page.getByRole('status').filter({ hasText: 'Offline: ' });

test('LOOKS-1 an hour on Today: at most 10 requests to our server, and none for records, alerts or orders', async ({ page }) => {
  const net = await twoWays(page);
  await openApp(page, { server: net.server });
  await startOnlineGym(page);
  // A gym with no record at all asks for "everything since 0": that is the first whole load, and it goes by our server on
  // purpose (serverAddress.ts lookOf). So this gym has a member, as every gym has soon after its first minutes.
  await addMember(page, { name: 'Asha Verma', phone: '98290 11111' });
  await open(page, 'Today');
  // One round of every look, so the direct way is proven and the one-time reads are done.
  await wait(page, 60_000);
  await settle(page);
  net.ours.length = 0;
  net.direct.length = 0;
  // Step by step: a jump over a whole hour would run out the 4 seconds of a question that is on its way.
  for (let minute = 0; minute < 60; minute += 1) await wait(page, 60_000);
  await settle(page);
  expect(net.ours.filter((q) => RECORDS_AND_LISTS.includes(q)), 'looks through our server').toEqual([]);
  expect(net.ours.length, net.ours.join(', ')).toBeLessThanOrEqual(10);
  expect(net.direct.filter((q) => q === 'crm_pull').length).toBeGreaterThanOrEqual(55);
  expect(net.direct.filter((q) => q === 'owner_orders').length).toBeGreaterThanOrEqual(55);
  await net.end();
});

test('LOOKS-2 a network refuses the gym server: no error on the page, and the records come through our server', async ({ page }) => {
  const net = await twoWays(page);
  net.way.direct = 'refused';
  await openApp(page, { server: net.server });
  await startOnlineGym(page);
  await addMember(page, { name: 'Asha Verma', phone: '98290 11111' });
  await wait(page, 60_000);
  await settle(page);
  await expect(offlineBar(page)).toHaveCount(0);
  for (const fn of ['crm_pull', 'owner_orders', 'staff_new_pin_asks']) expect(net.ours, fn).toContain(fn);
  // The first questions of the opening go together; after that the direct way rests for 10 minutes.
  const asked = net.direct.length;
  await wait(page, 60_000);
  await settle(page);
  expect(net.direct.length).toBe(asked);
  await page.reload();
  await open(page, 'Members');
  await see(page.getByRole('main').getByRole('link', { name: /Asha Verma/ }), { timeout: 15_000 });
  await expect(offlineBar(page)).toHaveCount(0);
  await net.end();
});

test('LOOKS-3 the gym server never answers directly: a check-in 12 minutes later is saved at once', async ({ page }) => {
  const net = await twoWays(page);
  await openApp(page, { server: net.server });
  await startOnlineGym(page);
  await addPlan(page, { name: 'Monthly', price: '1500', months: '1' });
  await addMember(page, { name: 'Asha Verma', phone: '98290 11111' });
  await sell(page, { received: '1500' });
  const checkIn = page.getByRole('main').getByRole('button', { name: 'Check in', exact: true });
  await see(checkIn);

  net.way.direct = 'hangs';
  await wait(page, 60_000); // the looks go out and hang
  await wait(page, 5_000); // the 4 seconds are over: our server is asked
  await settle(page);
  await expect(offlineBar(page)).toHaveCount(0);
  await wait(page, 12 * 60_000); // one look tries the direct way again now, and hangs
  const tapped = Date.now();
  await checkIn.tap();
  await expect.poll(() => net.server.rows('visit').length, { timeout: 10_000, intervals: [50] }).toBe(1);
  expect(Date.now() - tapped, 'milliseconds from the tap to the save').toBeLessThan(2_000);
  await net.end();
  expect(net.server.rows('visit')).toHaveLength(1);
});

test('LOOKS-4 the free requests of the day are used up: a payment is saved one time and its receipt shows', async ({ page }) => {
  const net = await twoWays(page);
  await openApp(page, { server: net.server });
  await startOnlineGym(page);
  await addPlan(page, { name: 'Monthly', price: '1500', months: '1' });
  await addMember(page, { name: 'Asha Verma', phone: '98290 11111' });
  net.way.ours = 'limit';
  const said = await sell(page, { received: '1500' });
  expect(said).toMatch(/^Membership saved\. Receipt /);
  await wait(page, 60_000);
  await settle(page);
  expect(net.server.rows('payment').map((p) => p.amountP)).toEqual([150_000]);
  expect(net.server.pushes.filter((p) => p.some((r) => r.k === 'payment'))).toHaveLength(1);
  await expect(offlineBar(page)).toHaveCount(0);
  await net.end();
});

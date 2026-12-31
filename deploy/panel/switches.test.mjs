// node --test deploy/panel/switches.test.mjs (CI: ci.yml "Panel Worker tests").
// F207 (coordinator, 14 Nov 2026, the owner's hard rule "show a feature only when it is on"): the gym web page's
// assistant page and help article are hidden while GYM_PAGES is off and shown as soon as it is "live", with no
// release. The admin app's own parts (menu row, Set up step, enquiry label) are proved in
// apps/dashboard/e2e/webpage-uat.spec.mjs (WEBPAGE-0), against the answer of GET /api/switches tested here.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { assistSystem, cleanAction, readActions } from './assist.js';
import { AI_PAGE_IDS, aiPageIdsFor, pageShown, pageById, toolsForClaude } from './assistCatalogue.js';
import { helpSystem } from './help.js';
import { ALL_HELP_ARTICLES, HELP_ARTICLES, helpArticlesFor } from './helpArticles.js';
import { matchPages } from './helpPages.js';
import { aiChargeOn, gymPagesOpen, joinPayOpen, pageAiOn, switchOn, switchesAnswer, withNewApp } from './switches.js';
import worker, { selfJoinDesc } from './worker.js';
import { readFileSync } from 'node:fs';

const OFF = [undefined, null, {}, { GYM_PAGES: '' }, { GYM_PAGES: 'off' }, { GYM_PAGES: 'LIVE' }, { GYM_PAGES: true }];
const ON = { GYM_PAGES: 'live' };
const ctx = { waitUntil() {}, passThroughOnException() {} };

const openPageEnum = (env) => toolsForClaude(env).find((t) => t.name === 'open_page').input_schema.properties.page.enum;
const article = ALL_HELP_ARTICLES.find((a) => a.id === 'gym-web-page');

test('only GYM_PAGES = "live" opens gym web pages', () => {
  for (const env of OFF) assert.equal(gymPagesOpen(env), false, JSON.stringify(env));
  assert.equal(gymPagesOpen(ON), true);
  assert.equal(switchOn(ON, 'SOMETHING_ELSE'), false);
});

const NONE_ON = { gymPages: false, joinPay: false, aiCharge: false, pageAi: false, newApp: false };

test('GET /api/switches says gymPages false while off and true once on, never cached', async () => {
  for (const env of [{}, { GYM_PAGES: 'off' }]) {
    const r = await worker.fetch(new Request('https://app.mettleup.fit/api/switches'), env, ctx);
    assert.equal(r.status, 200);
    assert.match(r.headers.get('Content-Type') ?? '', /json/);
    assert.equal(r.headers.get('Cache-Control'), 'no-store');
    assert.deepEqual(await r.json(), NONE_ON);
  }
  const on = await worker.fetch(new Request('https://app.mettleup.fit/api/switches'), ON, ctx);
  assert.deepEqual(await on.json(), { ...NONE_ON, gymPages: true });
  assert.deepEqual(await switchesAnswer(ON).json(), { ...NONE_ON, gymPages: true });
});

// F208: the page's AI helper chat opens only with PAGE_AI exactly "live" AND the pages themselves open.
test('PAGE_AI only "live", and only with GYM_PAGES live: GET /api/switches says pageAi', async () => {
  for (const v of [undefined, '', 'off', 'on', 'LIVE', true]) assert.equal(pageAiOn({ GYM_PAGES: 'live', PAGE_AI: v }), false, String(v));
  assert.equal(pageAiOn({ GYM_PAGES: 'off', PAGE_AI: 'live' }), false);
  assert.equal(pageAiOn({ GYM_PAGES: 'live', PAGE_AI: 'live' }), true);
  assert.equal(pageAiOn(undefined), false);
  const wr = readFileSync(new URL('./wrangler.jsonc', import.meta.url), 'utf8');
  assert.match(wr, /"PAGE_AI": "off"/);
  const ask = async (env) => (await worker.fetch(new Request('https://app.mettleup.fit/api/switches'), env, ctx)).json();
  assert.deepEqual(await ask({ PAGE_AI: 'live' }), NONE_ON);
  assert.deepEqual(await ask({ GYM_PAGES: 'live', PAGE_AI: 'live' }), { ...NONE_ON, gymPages: true, pageAi: true });
});

// R-555: join payments (held by the owner) and AI credits charging, each told to the admin app on its own.
// R-1113 slice 0 (owner, 21 Dec 2026 19:40 IST, "Yes, desk only"): online payment at join is OFF until F429-F432 ship.
// The join page then says "Pay at the gym desk.", offers no UPI or company link, and online renewal is held too.
test('R-1113 slice 0: wrangler.jsonc keeps JOIN_PAY "off" (desk only) until the pay-to-join fix ships', () => {
  const wr = readFileSync(new URL('./wrangler.jsonc', import.meta.url), 'utf8');
  assert.match(wr, /"JOIN_PAY": "off"/);
  assert.doesNotMatch(wr, /"JOIN_PAY": "live"/);
  const vars = { JOIN_PAY: (/"JOIN_PAY": "([^"]*)"/.exec(wr) || [])[1] };
  assert.equal(joinPayOpen(vars), false);
  assert.match(selfJoinDesc({ gymName: 'Shakti Gym' }, vars), /Pay at the gym desk\.$/);
  // R-1325: no plan and no free trial = the page is a dead end, and the preview says so; a trial alone is something to pick.
  assert.equal(selfJoinDesc({ gymName: 'Shakti Gym', plans: [] }, vars), 'Shakti Gym is not taking sign-ups online right now.');
  assert.match(selfJoinDesc({ gymName: 'Shakti Gym', plans: [], trial: { days: 3 } }, vars), /^You can try Shakti Gym free for 3 days/);
});

test('JOIN_PAY only "live" and AI_CREDITS_CHARGE only "on": GET /api/switches says each one alone', async () => {
  for (const v of [undefined, '', 'off', 'on', 'LIVE', true]) assert.equal(joinPayOpen({ JOIN_PAY: v }), false, String(v));
  assert.equal(joinPayOpen({ JOIN_PAY: 'live' }), true);
  for (const v of [undefined, '', 'off', 'live', 'ON', true]) assert.equal(aiChargeOn({ AI_CREDITS_CHARGE: v }), false, String(v));
  assert.equal(aiChargeOn({ AI_CREDITS_CHARGE: 'on' }), true);
  assert.equal(joinPayOpen(undefined), false);
  assert.equal(aiChargeOn(null), false);
  const ask = async (env) => (await worker.fetch(new Request('https://app.mettleup.fit/api/switches'), env, ctx)).json();
  assert.deepEqual(await ask({ JOIN_PAY: 'live' }), { ...NONE_ON, joinPay: true });
  assert.deepEqual(await ask({ AI_CREDITS_CHARGE: 'on' }), { ...NONE_ON, aiCharge: true });
  assert.deepEqual(await ask({ JOIN_PAY: 'off', AI_CREDITS_CHARGE: 'on', GYM_PAGES: 'off' }), { ...NONE_ON, aiCharge: true });
});

test('the join page preview says "Pay at the gym desk." only while join payments are off', () => {
  const g = { gymName: 'Shakti Gym' };
  for (const env of [undefined, {}, { JOIN_PAY: 'off' }]) {
    assert.equal(selfJoinDesc(g, env), 'Pick a plan and send your details to Shakti Gym. Pay at the gym desk.');
  }
  assert.equal(selfJoinDesc(g, { JOIN_PAY: 'live' }), 'Pick a plan and send your details to Shakti Gym.');
  assert.equal(selfJoinDesc({ ...g, closed: true }, {}), 'Shakti Gym is not taking sign-ups online right now.');
});

test('F210: the join page preview names the free trial only when the owner switched it on (0088)', () => {
  const g = { gymName: 'Shakti Gym' };
  assert.equal(selfJoinDesc({ ...g, trial: null }, {}), 'Pick a plan and send your details to Shakti Gym. Pay at the gym desk.');
  assert.equal(selfJoinDesc({ ...g, trial: { days: 3, feeP: 0 } }, {}), 'You can try Shakti Gym free for 3 days, or pick a plan and send your details. Pay at the gym desk.');
  assert.equal(selfJoinDesc({ ...g, trial: { days: 1, feeP: 0 } }, { JOIN_PAY: 'live' }), 'You can try Shakti Gym free for 1 day, or pick a plan and send your details.');
  assert.equal(selfJoinDesc({ ...g, closed: true, trial: { days: 3 } }, {}), 'Shakti Gym is not taking sign-ups online right now.');
});

test('the help article "Let new people pay online when they join" is in the live help only while JOIN_PAY is live', () => {
  const pay = ALL_HELP_ARTICLES.find((a) => a.id === 'join-pay-online-admin');
  assert.equal(pay.onlyWhen, 'JOIN_PAY');
  assert.equal(pay.unreleased, undefined);
  for (const env of OFF.concat([{ JOIN_PAY: 'on' }, { GYM_PAGES: 'live' }])) assert.ok(!helpArticlesFor(env).includes(pay), JSON.stringify(env));
  assert.ok(helpArticlesFor({ JOIN_PAY: 'live' }).includes(pay));
  assert.ok(!HELP_ARTICLES.includes(pay));
  // Live with this deploy (R-555): Join online and the AI Assistant are in the live help, switch or no switch.
  for (const id of ['join-online-admin', 'ai-assistant']) {
    const a = ALL_HELP_ARTICLES.find((x) => x.id === id);
    assert.equal(a.unreleased, undefined, id);
    assert.equal(a.onlyWhen, undefined, id);
    assert.ok(HELP_ARTICLES.includes(a), id);
  }
});

// R-555: no keep_vars, so every deploy sets the Worker's vars to exactly this file's list. Each switch is written here.
test('wrangler.jsonc names every switch with its value today, and has no keep_vars', () => {
  const raw = readFileSync(new URL('./wrangler.jsonc', import.meta.url), 'utf8');
  assert.doesNotMatch(raw, /"keep_vars"/);
  assert.match(raw, /SWITCHES CHANGE IN THIS FILE, NOT IN THE CLOUDFLARE DASHBOARD/);
  const vars = JSON.parse(/"vars": (\{[^}]*\})/.exec(raw)[1]);
  assert.equal(vars.JOIN_PAY, 'off', 'R-1113 (21 Dec 2026 19:40 IST, "Yes, desk only"): join payments off until F429-F432 ship (was live since R-625)');
  assert.equal(vars.GYM_PAGES, 'off');
  assert.equal(vars.PAGE_AI, 'off', 'F208: the AI helper chat waits for the owner');
  assert.equal(vars.LOCATION_APP_OUT, 'off', 'R-1424: this panel may be live before app 0.89.0 is on Google Play for everyone; the setup step and its 2 help articles wait for HQ (withNewApp)');
  assert.equal(vars.PAY_LIVE, 'off');
  assert.equal(vars.PAY_OAUTH_RAZORPAY, 'off');
  assert.equal(vars.PAY_OAUTH_CASHFREE, 'off');
  assert.equal(vars.AI_CREDITS_CHARGE, 'on');
  assert.equal(vars.JOIN_HOST, '');
  assert.equal(vars.MOVE, 'on');
  assert.equal(vars.LANDING, 'live');
  // What the admin app is told with exactly these vars: nothing held is shown (join payments are held: R-1113,
  // "Yes, desk only"); members' AI answers are charged.
  assert.deepEqual(JSON.parse(JSON.stringify({ gymPages: gymPagesOpen(vars), joinPay: joinPayOpen(vars), aiCharge: aiChargeOn(vars) })), { gymPages: false, joinPay: false, aiCharge: true });
  // No secret is ever a plain var.
  for (const k of Object.keys(vars)) assert.doesNotMatch(k, /KEY|SECRET|TOKEN/, k);
});

test('the assistant cannot name "Your web page" while gym web pages are off, and can once they are on', () => {
  const page = pageById('web-page');
  assert.equal(page.onlyWhen, 'GYM_PAGES');
  assert.ok(AI_PAGE_IDS.includes('web-page'), 'still in the full list (the menu check needs it)');
  const call = { page: 'web-page', steps: ['Tick Show my page'], why: 'Your page' };
  for (const env of OFF) {
    assert.equal(pageShown(page, env), false);
    assert.ok(!aiPageIdsFor(env).includes('web-page'));
    assert.ok(!openPageEnum(env).includes('web-page'), 'open_page list');
    assert.ok(!assistSystem(env).includes('- web-page:'), 'the prompt');
    assert.equal(cleanAction('open_page', call, env), null, 'an answer naming it is dropped');
  }
  assert.ok(aiPageIdsFor(ON).includes('web-page'));
  assert.ok(openPageEnum(ON).includes('web-page'));
  assert.ok(assistSystem(ON).includes('- web-page: Your web page.'));
  assert.equal(cleanAction('open_page', call, ON)?.input.page, 'web-page');
  assert.equal(readActions([{ type: 'tool_use', name: 'open_page', input: call }], ON).actions.length, 1);
  assert.equal(readActions([{ type: 'tool_use', name: 'open_page', input: call }], {}).actions.length, 0);
  // Every other page is the same either way.
  assert.deepEqual(aiPageIdsFor({}), AI_PAGE_IDS.filter((id) => id !== 'web-page'));
  assert.deepEqual(aiPageIdsFor(ON), [...AI_PAGE_IDS]);
});

test('the help article "Make your free gym web page" is in the live help only while gym web pages are on', () => {
  assert.ok(article, 'article gym-web-page');
  assert.equal(article.onlyWhen, 'GYM_PAGES');
  assert.equal(article.unreleased, undefined);
  assert.ok(!HELP_ARTICLES.includes(article), 'the switch-off list');
  for (const env of OFF) {
    const live = helpArticlesFor(env);
    assert.ok(!live.includes(article));
    assert.ok(!helpSystem(live).includes(article.title), 'the AI help prompt');
    assert.ok(!matchPages('how do I make my gym web page', 'admin', live).some((p) => p.id === article.id), 'the help pages');
  }
  const live = helpArticlesFor(ON);
  assert.ok(live.includes(article));
  assert.ok(helpSystem(live).includes(article.title));
  assert.ok(matchPages('how do I make my gym web page', 'admin', live).some((p) => p.id === article.id), 'the help pages find it');
  assert.deepEqual(live.filter((a) => a !== article && !a.onlyVideos), HELP_ARTICLES, 'nothing else changes'); // onlyVideos: R-1334
  // An unreleased article stays out whatever the switches say.
  for (const a of ALL_HELP_ARTICLES.filter((x) => x.unreleased)) assert.ok(!live.includes(a), a.id);
});

test('the 2 help articles about check-in by location are in the live help only while LOCATION_APP_OUT is live', () => {
  for (const id of ['check-in-by-location', 'your-gym-visit-and-your-workout']) {
    const a = ALL_HELP_ARTICLES.find((x) => x.id === id);
    assert.equal(a.onlyWhen, 'LOCATION_APP_OUT', id);
    for (const env of [...OFF, { LOCATION_APP_OUT: 'off' }, { LOCATION_APP_OUT: 'on' }]) assert.ok(!helpArticlesFor(env).includes(a), id);
    assert.ok(helpArticlesFor({ LOCATION_APP_OUT: 'live' }).includes(a), id);
    assert.ok(!helpSystem(helpArticlesFor({})).includes(a.title), id);
  }
});

test('R-1408 the 2 articles open without a deploy: HQ says that the new app is out; no answer changes nothing', async (t) => {
  t.mock.method(console, 'warn', () => {});
  let asked = 0;
  const env = (reply, more) => ({ LOCATION_APP_OUT: 'off', X: 1, HQ_PUSH: { fetch: async (url) => { asked += 1; assert.equal(url, 'https://hq.mettleup.fit/new-app/status'); return reply(); } }, ...more });
  const says = (body, status = 200) => () => new Response(JSON.stringify(body), { status });
  const open = await withNewApp(env(says({ out: true })));
  assert.deepEqual([open.LOCATION_APP_OUT, open.X, typeof open.HQ_PUSH.fetch], ['live', 1, 'function']);
  assert.ok(helpArticlesFor(open).some((a) => a.id === 'check-in-by-location'));
  for (const reply of [says({ out: false }), says({ out: 'true' }), says({ error: 'NOT_FOUND' }, 404), says(null), () => { throw new Error('down'); }]) {
    assert.equal((await withNewApp(env(reply))).LOCATION_APP_OUT, 'off');
  }
  assert.equal(asked, 6);
  // HQ is slow: the help waits 1.5 seconds, not longer, and answers as before.
  const t0 = Date.now();
  const slow = { ...env(), HQ_PUSH: { fetch: (_url, init) => new Promise((_ok, no) => {
    const keepAlive = setInterval(() => {}, 100);
    init.signal.addEventListener('abort', () => { clearInterval(keepAlive); no(init.signal.reason); });
  }) } };
  assert.equal((await withNewApp(slow)).LOCATION_APP_OUT, 'off');
  assert.ok(Date.now() - t0 < 3_500, 'no longer wait');
  await withNewApp(env(() => assert.fail('the var says it already'), { LOCATION_APP_OUT: 'live' }));
  assert.equal(await withNewApp(undefined), undefined);
  // The admin app hears the same signal: the step "Let members check in by location" waits for it (R-1424, S15, S16).
  const tells = async (e) => (await worker.fetch(new Request('https://app.mettleup.fit/api/switches'), e, ctx)).json();
  assert.deepEqual(await tells(env(says({ out: true }))), { ...NONE_ON, newApp: true });
  assert.deepEqual(await tells(env(says({ out: false }), { AI_CREDITS_CHARGE: 'on' })), { ...NONE_ON, aiCharge: true });
  assert.deepEqual(await tells(env(() => { throw new Error('down'); }, { AI_CREDITS_CHARGE: 'on' })), { ...NONE_ON, aiCharge: true }, 'HQ is down: the other switches are told as before');
  assert.deepEqual(await tells({ LOCATION_APP_OUT: 'live' }), { ...NONE_ON, newApp: true });
  // The help asks before it reads its articles.
  assert.match(readFileSync(new URL('./help.js', import.meta.url), 'utf8'), /if \(taken\.refused\) return taken\.refused;\s+env = await withNewApp\(env\);/);
});

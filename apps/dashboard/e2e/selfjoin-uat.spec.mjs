// R-513 Join online, phase 1 (14 Nov 2026), UAT. Every step taps the real screen; pictures go to e2e/.results/uat
// (CI uploads them as "dashboard-uat-pictures").
//
// The person's side: public/join-online.html at app.mettleup.fit/m/<code>, served the way the Worker serves it (the
// gym and its plans written in as window.__GYM__, no CSP), with the WhatsApp check and /api/self-join answered here.
// A phone (390 x 844) and a computer (1280 x 900), English and Hindi, light and dark. The cases: happy path, wrong
// code, already a member, an open enquiry (linked), a paused gym, a reload half-way, under 18, the WhatsApp check
// not done (and a message from the wrong number).
// The gym's side: the request on Today ("Joined online": plan, start day, total, "Not paid yet"), "Make member" ->
// Add member filled in -> Sell membership on their plan and day, nothing collected -> their page; on a computer a
// friend a member invited, linked to that member's enquiry, then the F147 thank-you.
import { mkdirSync, readFileSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { expectJoinerGone, expectJoinerHeld } from './joinerGone.mjs';
import {
  NOW,
  TODAY,
  addMember,
  addPlan,
  clockTo,
  expectFitsPhone,
  fixClock,
  openApp,
  openRequests,
  see,
  sell,
  sheet,
  startOnlineGym,
  formStep,
  requestOpensAt,
  toCheck,
  openPageAfterSave,
  runClock,
  wait,
} from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });

async function shot(page, name, fullPage = true) {
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${DIR}/${name}.png`, fullPage });
}

async function noSideways(page) {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over).toBeLessThanOrEqual(1);
}

// ---------------------------------------------------------------- the person's page

const PUB = new URL('../public/', import.meta.url);
const PROOF = `v1.join.9000077001.1999999999.${'a'.repeat(32)}.${'b'.repeat(64)}`;
const GYM = {
  gymName: 'Shakti Gym',
  joinCode: 'QA0002',
  brand: { accent: '#0E7C66' },
  closed: false,
  today: '2026-11-14',
  lastDay: '2026-12-14',
  plans: [
    { id: 'plan-month', name: 'Monthly', durationUnit: 'month', durationCount: 1, priceP: 150000, joiningFeeP: 50000, totalP: 200000 },
    { id: 'plan-quarter', name: 'Quarterly', durationUnit: 'month', durationCount: 3, priceP: 400000, joiningFeeP: 0, totalP: 400000 },
  ],
};
const TOO_MANY_EN = 'Too many tries for this number. Wait an hour and try again. If that does not work, join at the gym desk.';
const TOO_MANY_HI = 'इस नंबर से बहुत बार कोशिश हो चुकी है। एक घंटे बाद फिर कोशिश करें। तब भी न हो, तो जिम के काउंटर पर जॉइन करें।';
const SENT_OK = [201, { ok: true, gymName: 'Shakti Gym', planName: 'Monthly', startsOn: '2026-11-20', totalP: 200000, linked: false }];

/**
 * app.mettleup.fit/m/<code> (and /j/<code>) the way the Worker serves them. `checks`: the WhatsApp check's status
 * answers in order (the last one repeats; a test may push more); `sends`: /api/self-join's answers in order;
 * `refuse`: refusals of the start of the WhatsApp check, used up first. R-1325: `hold`: how long each status answer takes
 * on the way, in ms ('never' = it does not come back); `proofMs`: how long the proof lives; `codeMs`: how long the code lives.
 * R-1329: `answer(q)` says each status answer instead of `checks`: a state, 'lost' (it never reaches the page), '503', 'given'
 * (verified, but the proof was given more than 2 minutes ago), or a promise
 * of one (held). q: `n` = which start it asks about (1, 2, ...), `late` = asked after the end of that code. `startAnswer(n)`
 * does the same for start n: 'ok', 'lost', or a promise. `pageClock`: every time comes from the page's own clock (a test
 * that moves it with clockTo). With `answer`, `asks` holds the questions; `ends[n]` = the end of code n.
 */
async function servePage(page, gym, { checks = ['waiting', 'waiting', 'verified'], sends = [SENT_OK], has0077 = true, refuse = [], hold = [], proofMs = 15 * 60000, codeMs = 600_000, answer = null, startAnswer = null, pageClock = false } = {}) {
  const sent = [];
  const started = [];
  const asks = [];
  const ends = {};
  let polls = 0;
  const nowThere = async () => (pageClock ? page.evaluate(() => Date.now()) : Date.now());
  // The invite page /j/ asks the gym server itself whether "Become a member" works (0077 applied, gym open).
  await page.route('https://hdxzqbdiokjklnypfisq.supabase.co/rest/v1/rpc/self_join_preview', (r) =>
    has0077
      ? r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(gym) })
      : r.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ code: 'PGRST202', message: 'Could not find the function' }) }),
  );
  await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.route(/^https:\/\/app\.mettleup\.fit\//, async (route) => {
    const url = new URL(route.request().url());
    const json = (status, body) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (url.pathname === '/api/phone-code/inbound/start') {
      const b = route.request().postDataJSON();
      started.push(b);
      const n = started.length;
      polls = 0;
      if (refuse.length > 0) return json(429, { error: refuse.shift() });
      if (startAnswer && (await startAnswer(n)) === 'lost') return route.abort('internetdisconnected');
      ends[n] = (await nowThere()) + codeMs;
      return json(200, { ok: true, id: `0b7c6f0e-1111-4222-8333-${String(n).padStart(12, '0')}`, code: '123456', waNumber: '919000000000', waText: 'MettleUp code 123456 to join a gym. Send this only if you asked for it. Then go back to the MettleUp page.', expiresAt: ends[n] });
    }
    if (url.pathname === '/api/phone-code/inbound/status' && answer) {
      const n = Number(String(url.searchParams.get('id')).slice(-12));
      const q = { n, late: false };
      asks.push(q);
      // quiet (both): the page can close, or load new, while a question is on its way.
      const at = await nowThere().catch(() => 0);
      q.late = at >= ends[n];
      const state = await answer(q);
      if (state === 'lost') return route.abort('internetdisconnected').catch(() => {});
      if (state === '503') return json(503, { error: 'TRY_AGAIN' }).catch(() => {});
      if (state === 'given') return json(200, { ok: true, state: 'verified' }).catch(() => {});
      const proof = state === 'verified' ? { proof: PROOF, expiresAt: at + proofMs } : { expiresAt: ends[n] };
      return json(200, { ok: true, state, ...proof }).catch(() => {});
    }
    if (url.pathname === '/api/phone-code/inbound/status') {
      const state = checks[Math.min(polls, checks.length - 1)];
      const wait = hold[polls] ?? 0;
      polls += 1;
      asks.push(Date.now());
      if (wait === 'never') return undefined;
      if (wait > 0) await new Promise((done) => setTimeout(done, wait));
      if (state === 'verified') return json(200, { ok: true, state, proof: PROOF, expiresAt: Date.now() + proofMs });
      if (state === 'no_code') return json(200, { ok: true, state: 'waiting', hint: 'no_code', expiresAt: Date.now() + 600000 }); // as phoneInbound.js says it
      return json(200, { ok: true, state, expiresAt: Date.now() + 600000 });
    }
    if (url.pathname === '/api/self-join') {
      sent.push(route.request().postDataJSON());
      const next = sends.shift() ?? SENT_OK;
      // R-946: 'lost' = the server took the join but the answer never came back (a dropped line).
      if (next === 'lost') return route.abort('internetdisconnected');
      const [status, body] = next;
      return json(status, body);
    }
    if (/^\/m\/[A-Za-z0-9]{6}$/.test(url.pathname)) {
      return route.fulfill({ status: gym ? 200 : 404, contentType: 'text/html; charset=utf-8', body: readFileSync(new URL('join-online.html', PUB)) });
    }
    if (/^\/j\/[A-Za-z0-9]{6}$/.test(url.pathname)) {
      return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: readFileSync(new URL('join.html', PUB)) });
    }
    if (url.pathname === '/vendor/qrcode-generator-2.0.4.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: readFileSync(new URL('vendor/qrcode-generator-2.0.4.js', PUB)) });
    if (url.pathname === '/privacy') return route.fulfill({ status: 200, contentType: 'text/html', body: '<p>Privacy</p>' });
    return route.fulfill({ status: 404, body: 'Not found' });
  });
  // The Worker writes the gym into the page (joinPage); the same value, set before the page's script runs.
  await page.addInitScript((g) => {
    window.__GYM__ = g;
  }, gym);
  return { sent, started, asks, ends };
}

/** R-1226: Ravi Kumar, as the page could still hold him. */
const RAVI = ['Ravi', 'Kumar', '9000077001', '90000 77001', PROOF];

const SIZES = { phone: { width: 390, height: 844 }, computer: { width: 1280, height: 900 } };

/** Step 1 done: name, number, the WhatsApp check (waiting, then verified), gender. */
async function aboutYou(page, { name = 'Ravi Kumar', phone = '90000 77001' } = {}) {
  await page.locator('#first').fill(name.split(' ')[0]);
  await page.locator('#last').fill(name.split(' ').slice(1).join(' '));
  await page.locator('#phone').fill(phone);
  await page.locator('#verify').click();
  await expect(page.locator('#wa')).toBeVisible();
  await expect(page.locator('#wa-open')).toHaveAttribute('href', /^https:\/\/wa\.me\/919000000000\?text=MettleUp%20code%20123456/);
  await expect(page.locator('#checked')).toBeVisible({ timeout: 15_000 });
  await page.locator('input[name=gender][value=male]').check();
}

// The happy path in each look: phone light English, phone dark Hindi, computer light Hindi, computer dark English.
for (const [size, scheme, lang] of [
  ['phone', 'light', 'en'],
  ['phone', 'dark', 'hi'],
  ['computer', 'light', 'hi'],
  ['computer', 'dark', 'en'],
]) {
  test(`R-513 page, ${size} ${scheme} ${lang}: the 3 steps, the total before the last step, sent`, async ({ page }) => {
    await page.setViewportSize(SIZES[size]);
    await page.emulateMedia({ colorScheme: scheme });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const { sent, started } = await servePage(page, GYM);
    await page.goto('https://app.mettleup.fit/m/QA0002');
    // /m/ is the join form (join-online.html): its title is the gym's name. Only the /j/ gym link page says "Join <gym> on MettleUp".
    await expect(page.locator('#title')).toHaveText('Shakti Gym');
    if (lang === 'hi') {
      await page.locator('#lang').click();
      await expect(page.locator('#lang')).toHaveText('English');
      await expect(page.locator('#sub')).toHaveText('3 छोटे स्टेप में मेंबर बनें। पैसे जिम के काउंटर पर देने हैं।');
      await expect(page.locator('#verify')).toHaveText('WhatsApp से वेरिफ़ाई करें');
      await expect(page).toHaveTitle('Shakti Gym के मेंबर बनें');
    } else {
      await expect(page.locator('#sub')).toHaveText('Join in 3 short steps. You pay at the gym desk.');
      await expect(page).toHaveTitle('Become a member of Shakti Gym');
    }
    await noSideways(page);
    const tag = `${size}-${scheme}-${lang}`;
    await shot(page, `selfjoin-page-1-about-you-${tag}`);

    await page.locator('#first').fill('Ravi');

    await page.locator('#last').fill('Kumar');
    await page.locator('#phone').fill('90000 77001');
    await page.locator('#verify').click();
    await expect(page.locator('#wa')).toBeVisible();
    await expect(page.locator('#wa-manual')).toContainText('MettleUp code 123456');
    await shot(page, `selfjoin-page-2-whatsapp-waiting-${tag}`);
    await expect(page.locator('#checked')).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('#checked-line')).toContainText('+91 90000 77001');
    expect(started[0]).toEqual({ phone: '9000077001', purpose: 'join', lang: lang === 'hi' ? 'hinglish' : 'en', website: '' });
    await page.locator('input[name=gender][value=male]').check();
    await shot(page, `selfjoin-page-3-number-checked-${tag}`);
    await page.locator('#next1').click();

    // Step 2: the gym's own plans and prices; the total shows before the last step.
    await expect(page.locator('#step2')).toBeVisible();
    await expect(page.locator('#plans label')).toHaveCount(2);
    await expect(page.locator('#plans')).toContainText('₹1,500');
    await expect(page.locator('#plans')).toContainText('₹4,000');
    await expect(page.locator('#start')).toHaveValue('2026-11-14');
    await page.locator('input[name=plan][value=plan-month]').check();
    await expect(page.locator('#total')).toHaveText('₹2,000');
    await expect(page.locator('#total-parts')).toHaveText(lang === 'hi' ? 'प्लान ₹1,500 + जॉइनिंग फ़ीस ₹500' : 'Plan ₹1,500 + joining fee ₹500');
    await page.locator('#start').fill('2026-11-20');
    await noSideways(page);
    await shot(page, `selfjoin-page-4-plan-${tag}`);
    await page.locator('#next2').click();
    // R-950: the photo step (recommended, never required) comes before "Agree and send".
    await page.locator('#photo-skip').click();

    // Step 3: what they send, the two unticked boxes, pay at the desk only (this gym takes no online payments:
    // R-528's "Pay now" is in joinpay-uat.spec.mjs).
    await expect(page.locator('#step3')).toBeVisible();
    await expect(page.locator('#adult')).not.toBeChecked();
    await expect(page.locator('#health')).not.toBeChecked();
    await expect(page.locator('#pay-online-opt')).toBeHidden();
    await expect(page.locator('input[name=pay][value=desk]')).toBeChecked();
    await expect(page.locator('#summary')).toContainText('Ravi Kumar');
    await expect(page.locator('#summary')).toContainText('₹2,000');
    await expect(page.locator('#summary')).toContainText(lang === 'hi' ? '20 नवंबर 2026' : '20 Nov 2026');
    await page.locator('#adult').check();
    await page.locator('#health').check();
    await noSideways(page);
    await shot(page, `selfjoin-page-5-agree-${tag}`);
    await page.locator('#send').click();

    await expect(page.locator('#done')).toBeVisible();
    await expect(page.locator('#done-title')).toHaveText(lang === 'hi' ? 'Shakti Gym को भेज दिया' : 'Sent to Shakti Gym');
    await expect(page.locator('#done-pay')).toContainText('₹2,000');
    await expect(page.locator('#form')).toBeHidden();
    // Only the checked values go: never a price, a fee or a total (the gym server reads those itself).
    expect(sent).toEqual([{ code: 'QA0002', name: 'Ravi Kumar', proof: PROOF, gender: 'male', plan: 'plan-month', start: '2026-11-20', adult: true, health: true, lang, pay: 'desk', website: '', once: expect.stringMatching(/^[A-Za-z0-9]{16}-[0-9a-f]{8}$/) }]);
    // R-946: the once-only id (the same one on a Try again) is the only extra; it carries no personal data.
    await noSideways(page);
    await shot(page, `selfjoin-page-6-sent-${tag}`);
    expect(errors).toEqual([]);
  });
}

test('F590 page, phone: a message from another number, then the number is changed: the red line goes with the old number', async ({ page }) => {
  await servePage(page, GYM, { checks: ['wrong_number'] });
  await page.goto('https://app.mettleup.fit/m/QA0002');
  await page.locator('#first').fill('Ravi');
  await page.locator('#last').fill('Kumar');
  await page.locator('#phone').fill('90000 77001');
  await page.locator('#verify').click();
  await expect(page.locator('#phone-err')).toContainText('Your message came from another WhatsApp number.', { timeout: 15_000 });
  await page.locator('#phone').fill('90000 77002');
  await expect(page.locator('#phone-err')).toBeHidden();
  await expect(page.locator('#verify')).toBeVisible();
});

test('R-513 page, phone: the WhatsApp check not done, a message from the wrong number, then under 18', async ({ page }) => {
  const checks = ['waiting', 'wrong_number'];
  const { sent } = await servePage(page, GYM, { checks });
  await page.goto('https://app.mettleup.fit/m/QA0002');
  // Next with no check: refused here, nothing sent.
  await page.locator('#next1').click();
  await expect(page.locator('#first-err')).toHaveText('Type your first name.');
  await expect(page.locator('#last-err')).toHaveText('Type your last name.');
  await page.locator('#first').fill('Ravi');
  await page.locator('#last').fill('Kumar');
  await page.locator('#phone').fill('90000 77001');
  await page.locator('#next1').click();
  await expect(page.locator('#phone-err')).toHaveText('Verify your number with WhatsApp first.');
  await expect(page.locator('#step2')).toBeHidden();
  await shot(page, 'selfjoin-page-uat-whatsapp-not-done-phone');
  // The message came from another WhatsApp number: said plainly, still waiting; then the right one.
  await page.locator('#verify').click();
  await expect(page.locator('#phone-err')).toHaveText('Your message came from another WhatsApp number. Send it from the WhatsApp on +91 90000 77001, or change the number above and verify again.', { timeout: 15_000 });
  await expect(page.locator('#wa-open')).toHaveText('Open WhatsApp again');
  await shot(page, 'selfjoin-page-uat-wrong-number-phone');
  checks.push('verified');
  await expect(page.locator('#checked')).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('#phone-err')).toBeHidden();
  await page.locator('#next1').click();
  await page.locator('#next2').click();
  await expect(page.locator('#plan-err')).toHaveText('Pick a plan.');
  await page.locator('input[name=plan][value=plan-quarter]').check();
  await expect(page.locator('#total')).toHaveText('₹4,000');
  await expect(page.locator('#total-parts')).toHaveText('');
  await page.locator('#next2').click();
  // R-950: the photo step (recommended, never required) comes before "Agree and send".
  await page.locator('#photo-skip').click();
  // Under 18: the first box stays unticked; the page says to join at the desk with a parent. Nothing sent.
  await expect(page.locator('#step3')).toContainText('If you are under 18, please join at the gym desk with a parent or guardian.');
  await page.locator('#health').check();
  await page.locator('#send').click();
  await expect(page.locator('#send-err')).toHaveText('To join online, you must be 18 or older. If you are under 18, please join at the gym desk with a parent or guardian.');
  expect(sent).toHaveLength(0);
  await shot(page, 'selfjoin-page-uat-under-18-phone');
  // Hindi follows on the error already shown.
  await page.locator('#lang').click();
  await expect(page.locator('#send-err')).toContainText('ऑनलाइन जॉइन करने के लिए उम्र 18 साल');
  await shot(page, 'selfjoin-page-uat-under-18-phone-hi');
});

for (const { size, viewport } of [{ size: 'phone', viewport: { width: 360, height: 740 } }, { size: 'computer', viewport: { width: 1280, height: 800 } }]) {
  test(`F465 page, ${size}: too many people on one network, the page says to use mobile data or wait; then it works`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const { started } = await servePage(page, GYM, { refuse: ['BUSY_HERE'], checks: ['verified'] });
    await page.goto('https://app.mettleup.fit/m/QA0002');
    await page.locator('#first').fill('Ravi');
    await page.locator('#last').fill('Kumar');
    await page.locator('#phone').fill('90000 77001');
    await page.locator('#verify').click();
    await expect(page.locator('#phone-err')).toHaveText('Too many people tried to verify on this network in the last hour. Switch to mobile data and try again, or wait a few minutes.');
    await shot(page, `f465-page-uat-busy-network-${size}`);
    await page.locator('#lang').click();
    await expect(page.locator('#phone-err')).toHaveText('पिछले एक घंटे में इस नेटवर्क से बहुत लोगों ने नंबर वेरिफ़ाई करने की कोशिश की। मोबाइल डेटा चालू करके फिर कोशिश करें, या कुछ मिनट रुकें।');
    await shot(page, `f465-page-uat-busy-network-${size}-hi`);
    await page.locator('#lang').click();
    // The same button works again, with no reload and nothing typed twice.
    await page.locator('#verify').click();
    await expect(page.locator('#checked')).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('#phone-err')).toBeHidden();
    expect(started).toHaveLength(2);
  });
}

const HIS_PHONE = { width: 360, height: 800 };

test('R-1325 page, phone: a slow answer and a lost answer do not stop a verified person, and no red line comes', async ({ page }) => {
  await page.setViewportSize(HIS_PHONE);
  // The first answer never comes back and the second takes 4 seconds. The page asks every 2.5 seconds, and the Worker gives
  // the same proof to every question for 2 minutes (deploy/panel/phoneInbound.test.mjs), so the third one brings it.
  const { started, asks } = await servePage(page, GYM, { checks: ['verified'], hold: ['never', 4000] });
  await page.goto('https://app.mettleup.fit/m/QA0002');
  await page.locator('#first').fill('Ravi');
  await page.locator('#last').fill('Kumar');
  await page.locator('#phone').fill('90000 77001');
  await page.locator('#verify').click();
  await expect(page.locator('#checked')).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('#checked-line')).toContainText('90000 77001');
  await expect(page.locator('#phone-err')).toBeHidden();
  expect(started, 'verified with one message').toHaveLength(1);
  expect(asks.length).toBeGreaterThanOrEqual(2);
  // The late answer arrives now: nothing changes on the page.
  await page.waitForTimeout(3000);
  await see(page.locator('#checked'));
  await expect(page.locator('#phone-err')).toBeHidden();
  // "Female" stands on one line on a 360 wide phone (it broke into "Femal" and "e").
  const [male, female] = await page.locator('.opts.three span').evaluateAll((s) => s.map((x) => x.offsetHeight));
  expect(female).toBe(male);
  await shot(page, 'r1325-slow-answer-verified-phone');
  await page.locator('input[name=gender][value=male]').check();
  await page.locator('#next1').click();
  await see(page.locator('#step2'));
});

test('R-1325 page, phone: too many tries for one number says one hour or the desk, in both languages', async ({ page }) => {
  await page.setViewportSize(HIS_PHONE);
  await page.emulateMedia({ colorScheme: 'dark' });
  await servePage(page, GYM, { refuse: ['TOO_MANY'], checks: ['verified'] });
  await page.goto('https://app.mettleup.fit/m/QA0002');
  await page.locator('#phone').fill('90000 77001');
  await page.locator('#verify').click();
  await expect(page.locator('#phone-err')).toHaveText(TOO_MANY_EN);
  await noSideways(page);
  await shot(page, 'r1325-too-many-phone-dark');
  await page.locator('#lang').click();
  await expect(page.locator('#phone-err')).toHaveText(TOO_MANY_HI);
  await shot(page, 'r1325-too-many-phone-dark-hi');
  // The button still works after the wait.
  await page.locator('#verify').click();
  await see(page.locator('#checked'));
  await expect(page.locator('#phone-err')).toBeHidden();
});

test('R-1325 page, phone: when the proof has ended, the green tick goes and the button is back; then it works', async ({ page }) => {
  await page.setViewportSize(HIS_PHONE);
  // The page stops using a proof 30 seconds before its end, so this one is good for about 8 seconds.
  const { started } = await servePage(page, GYM, { checks: ['waiting', 'verified'], proofMs: 38_000 });
  await page.goto('https://app.mettleup.fit/m/QA0002');
  await aboutYou(page);
  await page.waitForTimeout(9000);
  await page.locator('#next1').click();
  await expect(page.locator('#phone-err')).toHaveText('Your verification has expired. Please verify your number with WhatsApp again.');
  await expect(page.locator('#checked')).toBeHidden();
  await see(page.locator('#verify'));
  await expect(page.locator('#step2')).toBeHidden();
  await shot(page, 'r1325-proof-ended-phone');
  // Verify again and go on; the proof ends on step 2, and Back shows the truth too.
  await page.locator('#verify').click();
  await see(page.locator('#checked'));
  await page.locator('#next1').click();
  await see(page.locator('#step2'));
  await page.waitForTimeout(9000);
  await page.locator('#back2').click();
  await see(page.locator('#verify'));
  await expect(page.locator('#checked')).toBeHidden();
  expect(started).toHaveLength(2);
});

test('R-1325 page, phone: back from WhatsApp after the 10 minutes: the page asks one more time before "Time ran out"', async ({ page }) => {
  await page.setViewportSize(HIS_PHONE);
  // The person sent the message in time and came back late: the code ends after 8 seconds here, WhatsApp is in front for 9.
  const front = (hidden) =>
    page.evaluate((h) => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') });
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
  const checks = ['waiting'];
  const { asks } = await servePage(page, GYM, { checks, codeMs: 8000 });
  await page.goto('https://app.mettleup.fit/m/QA0002');
  await page.locator('#phone').fill('90000 77001');
  await page.locator('#verify').click();
  await see(page.locator('#wa'));
  await front(true);
  checks.push('verified'); // the message arrives while WhatsApp is in front
  const before = asks.length;
  await page.waitForTimeout(9000);
  expect(asks, 'no question while WhatsApp is in front').toHaveLength(before);
  await front(false);
  await see(page.locator('#checked'));
  await expect(page.locator('#phone-err')).toBeHidden();
  expect(asks).toHaveLength(before + 1);
});

test('R-1325 page, phone: the phone loaded the page again after the 10 minutes: it asks one more time', async ({ page }) => {
  await page.setViewportSize(HIS_PHONE);
  const checks = ['waiting'];
  const { asks } = await servePage(page, GYM, { checks, codeMs: 6000 });
  await page.goto('https://app.mettleup.fit/m/QA0002');
  await page.locator('#phone').fill('90000 77001');
  await page.locator('#verify').click();
  await see(page.locator('#wa'));
  // WhatsApp is in front and the phone throws the page away; the message arrives, the code ends, then the page loads new.
  await page.goto('about:blank');
  checks.length = 0;
  checks.push('verified');
  await page.waitForTimeout(7000);
  const before = asks.length;
  await page.goto('https://app.mettleup.fit/m/QA0002');
  await see(page.locator('#checked'));
  await expect(page.locator('#phone-err')).toBeHidden();
  expect(asks).toHaveLength(before + 1);
});

// ---------------------------------------------------------------------------------------------------------------------
// R-1329: back at the join page after the 10 minutes of the code. A message that came in time counts for 17 minutes, a lost
// answer is asked again, a real answer is final. `clockTo` moves the page's clock and the test itself says when an answer
// comes, so nothing here depends on how fast the computer is. "Old page" = the join page before 49c1c1852.

const MIN = 60_000;
const TIME_OUT = 'Time ran out. Tap "Verify with WhatsApp" again.';

/** An answer that comes when the test says so: `promise` for servePage, `open(answer)` for the test. */
function gate() {
  let open;
  const promise = new Promise((done) => (open = done));
  return { promise, open };
}

/** WhatsApp is in front (true), or the person is back on the page (false). `also`: more window events in the same moment. */
const waInFront = (page, hidden, ...also) =>
  page.evaluate(([h, names]) => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') });
    document.dispatchEvent(new Event('visibilitychange'));
    for (const name of names) window.dispatchEvent(new Event(name));
  }, [hidden, also]);

const askedAt = (page) => page.evaluate(() => window.__left);
const pageTo = (page, ms) => clockTo(page, new Date(ms).toISOString());

/** The page with a code that waits for its message. `end` = the end of the code on the page's own clock. */
async function codeWaits(page, answers) {
  await page.setViewportSize(HIS_PHONE);
  await fixClock(page, null);
  const served = await servePage(page, GYM, { pageClock: true, ...answers });
  // When each question left, on the page's own clock (a slow computer changes only when it arrives here).
  await page.addInitScript(() => {
    const real = window.fetch;
    window.__left = [];
    window.fetch = (...a) => {
      if (String(a[0]).includes('/inbound/status')) window.__left.push(Date.now());
      return real.apply(window, a);
    };
  });
  await page.goto('https://app.mettleup.fit/m/QA0002');
  await page.locator('#phone').fill('90000 77001');
  await page.locator('#verify').click();
  await see(page.locator('#wa'));
  return { ...served, end: served.ends[1] };
}

// Old page: it asked only until 5 minutes after the end of the code, so here it asked nothing.
test('R-1329 page, phone: the phone loaded the page again in minute 26: it asks one more time and the person is verified', async ({ page }) => {
  let came = false;
  const { asks, end } = await codeWaits(page, { answer: () => (came ? 'verified' : 'waiting') });
  // Another page of the same site stands in for "the phone threw the page away" (it keeps the moved clock).
  await page.goto('https://app.mettleup.fit/privacy');
  came = true;
  await pageTo(page, end + 16 * MIN);
  const before = asks.length;
  await page.goto('https://app.mettleup.fit/m/QA0002');
  await see(page.locator('#checked'));
  await expect(page.locator('#phone-err')).toBeHidden();
  expect(asks).toHaveLength(before + 1);
  await page.screenshot({ path: `${DIR}/r1329-join-minute-26-phone.png`, fullPage: true, animations: 'disabled' });
});

// Old page: one late question only; when it was lost, a return asked nothing. The limit: the server gives the same proof for 2
// minutes only. So this helps a question that never reached the server (here); when only the answer was lost, the proof is gone.
test('R-1329 page, phone: the late question never reached the server, back again 3 min later: the person is verified', async ({ page }) => {
  let good = false;
  const { asks, end } = await codeWaits(page, { answer: (q) => (q.late ? (good ? 'verified' : 'lost') : 'waiting') });
  await waInFront(page, true);
  await pageTo(page, end + MIN);
  const before = asks.length;
  await waInFront(page, false);
  await expect.poll(() => asks.length).toBeGreaterThan(before);
  await waInFront(page, true);
  await pageTo(page, end + 4 * MIN);
  good = true;
  await waInFront(page, false);
  await see(page.locator('#checked'));
  await expect(page.locator('#phone-err')).toBeHidden();
});

// The next two: the page stays open and nothing happens to it (no return, no "online"). Old page: one late question, then silence.
test('R-1329 page, phone: the page is open: a fault of the server, then a lost answer, then the proof: verified', async ({ page }) => {
  const late = ['503', 'lost', 'verified'];
  const { end } = await codeWaits(page, { answer: (q) => (q.late ? late.shift() ?? 'verified' : 'waiting') });
  await pageTo(page, end + 1000);
  await see(page.locator('#checked'), { timeout: 40_000 });
  await expect(page.locator('#phone-err')).toBeHidden();
  const left = (await askedAt(page)).filter((at) => at >= end);
  expect(left).toHaveLength(3);
  for (const i of [1, 2]) expect(left[i] - left[i - 1], '5 seconds between two late questions (less a few ms: the page reads its clock twice)').toBeGreaterThan(4900);
});

test('R-1329 page, phone: the page is open, no late answer comes: "Time ran out", questions for 2 minutes, then none; the words come again after a reload', async ({ page }) => {
  const { end } = await codeWaits(page, { answer: (q) => (q.late ? 'lost' : 'waiting') });
  await pageTo(page, end + 1000);
  await expect(page.locator('#phone-err')).toHaveText(TIME_OUT, { timeout: 20_000 });
  const atWords = (await askedAt(page)).length;
  await runClock(page, MIN);
  expect((await askedAt(page)).length, 'the questions go on').toBeGreaterThan(atWords);
  await runClock(page, MIN);
  const after2 = (await askedAt(page)).length;
  await runClock(page, MIN);
  expect(await askedAt(page), 'silence after 2 minutes').toHaveLength(after2);
  // Loaded again in the late time: the words are said again after 5 seconds.
  await page.reload();
  await expect(page.locator('#phone-err')).toHaveText(TIME_OUT, { timeout: 20_000 });
  await see(page.locator('#phone-err'));
});

// Old page (and the first build of R-1329): the red line of the old code stood above the new code until its first answer.
test('R-1329 page, phone: "Time ran out" comes back while a new start is on its way: the new code shows with no red line', async ({ page }) => {
  const fresh = gate();
  const { started, end } = await codeWaits(page, {
    answer: (q) => (q.n === 2 ? new Promise(() => {}) : q.late ? 'lost' : 'waiting'), // the first answer about the new code never comes
    startAnswer: (n) => (n === 2 ? fresh.promise : 'ok'),
  });
  await waInFront(page, true);
  await pageTo(page, end + 2 * MIN);
  await waInFront(page, false);
  await page.locator('#verify').click();
  await expect.poll(() => started.length).toBe(2);
  // Away and back during the start: the 5 seconds begin again, also on a slow computer, so the line surely comes back.
  await waInFront(page, true);
  await waInFront(page, false);
  await expect(page.locator('#phone-err')).toHaveText(TIME_OUT, { timeout: 20_000 });
  fresh.open('ok');
  await see(page.locator('#wa'));
  await expect(page.locator('#phone-err')).toBeHidden();
});

for (const state of ['expired', 'waiting', 'given']) {
  // 'waiting' is red on the old page: the internet that came back asked again. The other two guard an existing behaviour.
  test(`R-1329 page, phone: a real late answer ("${state}") is final: "Time ran out", and a return asks nothing more`, async ({ page }) => {
    const { asks, end } = await codeWaits(page, { answer: (q) => (q.late ? state : 'waiting') });
    await waInFront(page, true);
    await pageTo(page, end + 2 * MIN);
    const before = asks.length;
    await waInFront(page, false);
    await expect(page.locator('#phone-err')).toHaveText(TIME_OUT);
    await see(page.locator('#verify'));
    await wait(page, 10_000);
    expect(asks).toHaveLength(before + 1);
    await waInFront(page, true);
    await waInFront(page, false, 'online');
    await wait(page, 10_000);
    expect(asks).toHaveLength(before + 1);
    await expect(page.locator('#phone-err')).toHaveText(TIME_OUT);
  });
}

for (const start of ['ok', 'lost']) {
  // Old page: a code for the first number came up; a person who sent it never got the green tick (the numbers differ).
  test(`R-1329 page, phone: another number is typed while the start hangs (${start === 'ok' ? 'then a code comes' : 'then no internet'}): nothing shows for the old number, the next tap is for the new one`, async ({ page }) => {
    const slow = gate();
    await page.setViewportSize(HIS_PHONE);
    const { asks, started } = await servePage(page, GYM, { answer: () => 'waiting', startAnswer: (n) => (n === 1 ? slow.promise : 'ok') });
    await page.goto('https://app.mettleup.fit/m/QA0002');
    await page.locator('#phone').fill('90000 77001');
    await page.locator('#verify').click();
    await expect.poll(() => started.length).toBe(1);
    await page.locator('#phone').fill('90000 77002');
    slow.open(start);
    await expect(page.locator('#verify')).toBeEnabled(); // the page has read the answer
    await expect(page.locator('#wa')).toBeHidden();
    await expect(page.locator('#phone-err')).toBeHidden();
    expect(asks, 'no question about a code nobody sees').toHaveLength(0);
    await page.locator('#verify').click();
    await see(page.locator('#wa'));
    expect(started.map((b) => b.phone)).toEqual(['9000077001', '9000077002']);
  });
}

for (const start of ['ok', 'lost']) {
  // Old page: the new start won: a new code (or a red line) came over the green tick, and the page asked on.
  test(`R-1329 page, phone: the old good answer comes before the new start (${start === 'ok' ? 'a new code' : 'no internet'}): the green tick stays alone`, async ({ page }) => {
    const old = gate();
    const fresh = gate();
    const { asks, started, end } = await codeWaits(page, {
      answer: (q) => (q.n === 1 && q.late ? old.promise : 'waiting'),
      startAnswer: (n) => (n === 2 ? fresh.promise : 'ok'),
    });
    await waInFront(page, true);
    await pageTo(page, end + 2 * MIN);
    await waInFront(page, false);
    await expect(page.locator('#phone-err')).toHaveText(TIME_OUT, { timeout: 20_000 }); // 5 seconds with no answer
    await page.locator('#verify').click();
    await expect.poll(() => started.length).toBe(2);
    old.open('verified');
    await see(page.locator('#checked'));
    fresh.open(start);
    await wait(page, 3000); // the page has read the answer of the new start
    const before = asks.length;
    await wait(page, 10_000);
    await see(page.locator('#checked'));
    await expect(page.locator('#wa')).toBeHidden();
    await expect(page.locator('#phone-err')).toBeHidden();
    expect(asks, 'no more questions').toHaveLength(before);
    expect(asks.filter((q) => q.n === 2), 'no question about the new code').toHaveLength(0);
    await page.screenshot({ path: `${DIR}/r1329-join-tick-alone-${start}-phone.png`, fullPage: true, animations: 'disabled' });
  });
}

// Old page: it asked one question here.
test('R-1329 page, phone: back 18 minutes after the end of the code: "Time ran out" and no question', async ({ page }) => {
  const { asks, end } = await codeWaits(page, { answer: (q) => (q.late ? 'verified' : 'waiting') });
  await waInFront(page, true);
  await pageTo(page, end + 18 * MIN);
  const before = asks.length;
  await waInFront(page, false);
  await expect(page.locator('#phone-err')).toHaveText(TIME_OUT);
  await see(page.locator('#verify'));
  await wait(page, 10_000);
  expect(asks).toHaveLength(before);
  await expect(page.locator('#checked')).toBeHidden();
});

test('R-1325 page, phone: a message without the code is said, the page goes on waiting, and the right message counts', async ({ page }) => {
  await page.setViewportSize(HIS_PHONE);
  const checks = ['waiting', 'no_code'];
  await servePage(page, GYM, { checks });
  await page.goto('https://app.mettleup.fit/m/QA0002');
  await page.locator('#phone').fill('90000 77001');
  await page.locator('#verify').click();
  await expect(page.locator('#phone-err')).toHaveText('We got your message, but the code was missing. Tap "Open WhatsApp again" and send the message without changes.');
  await see(page.locator('#wa-open'));
  await shot(page, 'r1325-no-code-phone');
  checks.push('verified');
  await see(page.locator('#checked'));
  await expect(page.locator('#phone-err')).toBeHidden();
});

test('R-1325 page, phone: a gym with no plan and no free trial says so at the start, before anyone types or verifies', async ({ page }) => {
  await page.setViewportSize(HIS_PHONE);
  const { started } = await servePage(page, { ...GYM, plans: [] });
  await page.goto('https://app.mettleup.fit/m/QA0002');
  await see(page.locator('#closed'));
  await expect(page.locator('#title')).toHaveText('Shakti Gym');
  await expect(page.locator('#closed-title')).toHaveText('Shakti Gym is not taking sign-ups online right now');
  await expect(page.locator('#closed')).toContainText('Please join at the gym desk.');
  await expect(page.locator('#form')).toBeHidden();
  expect(started).toHaveLength(0);
  await shot(page, 'r1325-no-plans-phone');
  await page.locator('#lang').click();
  await expect(page.locator('#closed')).toContainText('कृपया जिम के काउंटर पर जॉइन करें।');
  await expect(page.locator('#form')).toBeHidden();
  await shot(page, 'r1325-no-plans-phone-hi');

  // Only a free trial: there is something to pick, so the form stays.
  const trial = await page.context().newPage();
  await servePage(trial, { ...GYM, plans: [], trial: { days: 3 } });
  await trial.goto('https://app.mettleup.fit/m/QA0002');
  await see(trial.locator('#form'));
  await expect(trial.locator('#closed')).toBeHidden();
});

test('R-513 page, phone: a reload half-way keeps the steps done; an open enquiry is linked', async ({ page }) => {
  const { sent } = await servePage(page, GYM, { sends: [[201, { ok: true, gymName: 'Shakti Gym', planName: 'Monthly', startsOn: '2026-11-14', totalP: 200000, linked: true }]] });
  await page.goto('https://app.mettleup.fit/m/QA0002');
  await aboutYou(page);
  await page.locator('#next1').click();
  await page.locator('input[name=plan][value=plan-month]').check();
  await page.reload();
  await expect(page.locator('#step2')).toBeVisible();
  await expect(page.locator('input[name=plan][value=plan-month]')).toBeChecked();
  await expect(page.locator('#total')).toHaveText('₹2,000');
  await shot(page, 'selfjoin-page-uat-reload-halfway-phone');
  await page.locator('#back2').click();
  await expect(page.locator('#first')).toHaveValue('Ravi');
  await expect(page.locator('#last')).toHaveValue('Kumar');
  await see(page.locator('#checked'));
  await page.locator('#next1').click();
  await page.locator('#next2').click();
  // R-950: the photo step (recommended, never required) comes before "Agree and send".
  await page.locator('#photo-skip').click();
  await page.locator('#adult').check();
  await page.locator('#health').check();
  await expectJoinerHeld(page, RAVI);
  // Two taps on Send make one join (R-950).
  await page.locator('#send').evaluate((b) => {
    b.click();
    b.click();
  });
  await expect(page.locator('#done')).toBeVisible();
  await expect(page.locator('#done-plan')).toHaveText('Your plan: Monthly, starting 14 Nov 2026.');
  expect(sent).toHaveLength(1);
  // R-1226 (F555): the gym has the join, so this phone holds nothing of the person.
  await expectJoinerGone(page, RAVI);
  // A reload after sending still says it was sent.
  await page.reload();
  await expect(page.locator('#done')).toBeVisible();
  await expect(page.locator('#done-plan')).toHaveText('Your plan: Monthly, starting 14 Nov 2026.');
  await expectJoinerGone(page, RAVI);
  // R-1226: a tab from before this fix (a finished join that still holds the person) is emptied when it opens.
  await page.evaluate((proof) => {
    const key = 'mettleup.join.QA0002';
    const kept = JSON.parse(sessionStorage.getItem(key));
    Object.assign(kept, { name: 'Ravi Kumar', first: 'Ravi', last: 'Kumar', phone: '90000 77001', gender: 'male', proof, proofPhone: '9000077001', proofExp: Date.now() + 600000 });
    sessionStorage.setItem(key, JSON.stringify(kept));
  }, PROOF);
  await page.reload();
  await expect(page.locator('#done-plan')).toHaveText('Your plan: Monthly, starting 14 Nov 2026.');
  await expectJoinerGone(page, RAVI);
  await shot(page, 'selfjoin-page-uat-open-enquiry-sent-phone');
});

test('R-513 page, phone: already a member here, renew instead', async ({ page }) => {
  await servePage(page, GYM, { sends: [[409, { error: 'MEMBER' }]] });
  await page.goto('https://app.mettleup.fit/m/QA0002');
  await aboutYou(page, { name: 'Asha Verma', phone: '90000 77002' });
  await page.locator('#next1').click();
  await page.locator('input[name=plan][value=plan-month]').check();
  await page.locator('#next2').click();
  // R-950: the photo step (recommended, never required) comes before "Agree and send".
  await page.locator('#photo-skip').click();
  await page.locator('#adult').check();
  await page.locator('#health').check();
  await page.locator('#send').click();
  await expect(page.locator('#member')).toBeVisible();
  await expect(page.locator('#member')).toContainText('This number is already a member of this gym. You can renew your plan instead.');
  await expect(page.locator('#member')).toContainText('Renew at the gym desk, or in the MettleUp app: Gym → "My gym" → "Renew my plan".');
  // R-1226 (F555): the page says so and holds nothing of the person.
  await expectJoinerGone(page, ['Asha', 'Verma', '9000077002', '90000 77002', PROOF]);
  await shot(page, 'selfjoin-page-uat-already-member-phone');
  await page.locator('#lang').click();
  await expect(page.locator('#member h2')).toHaveText('यह नंबर पहले से इस जिम का मेंबर है। आप इसके बजाय अपना प्लान रिन्यू कर सकते हैं।');
  await shot(page, 'selfjoin-page-uat-already-member-phone-hi');
  await page.locator('#lang').click();
  await page.locator('#other-number').click();
  await expect(page.locator('#step1')).toBeVisible();
  await expect(page.locator('#phone')).toHaveValue('');
  await expect(page.locator('#first')).toHaveValue('');
  await expect(page.locator('#verify')).toBeVisible();
});

// R-1226 (F555): the gym closed joining, or its link ended, while the person typed. The page is a dead end there.
for (const [error, card] of [['CLOSED', '#closed'], ['NO_GYM', '#none']]) {
  test(`R-1226 page, phone: ${error} at Send, the page says so and forgets the person, also after a reload`, async ({ page }) => {
    await page.setViewportSize(SIZES.phone);
    await servePage(page, GYM, { sends: [[409, { error }]] });
    await page.goto('https://app.mettleup.fit/m/QA0002');
    await aboutYou(page);
    await page.locator('#next1').click();
    await page.locator('input[name=plan][value=plan-month]').check();
    await page.locator('#next2').click();
    await page.locator('#photo-skip').click();
    await page.locator('#adult').check();
    await page.locator('#health').check();
    await expectJoinerHeld(page, RAVI);
    await page.locator('#send').click();
    await see(page.locator(card));
    await expectJoinerGone(page, RAVI);
    await page.reload();
    await expect(page.locator('#title')).toHaveText('Shakti Gym');
    await expectJoinerGone(page, RAVI);
  });
}

test('R-513 page, phone and computer: a paused gym, and a wrong code', async ({ page }) => {
  await servePage(page, { gymName: 'Shakti Gym', joinCode: 'QA0002', brand: {}, closed: true });
  await page.goto('https://app.mettleup.fit/m/QA0002');
  await expect(page.locator('#closed')).toBeVisible();
  await expect(page.locator('#closed-title')).toHaveText('Shakti Gym is not taking sign-ups online right now');
  await expect(page.locator('#form')).toBeHidden();
  await shot(page, 'selfjoin-page-uat-paused-gym-phone');
  await page.setViewportSize(SIZES.computer);
  await page.emulateMedia({ colorScheme: 'dark' });
  await shot(page, 'selfjoin-page-uat-paused-gym-computer-dark');

  const other = await page.context().newPage();
  await servePage(other, null);
  await other.goto('https://app.mettleup.fit/m/ZZZZ99');
  await see(other.locator('#none'));
  await expect(other.locator('#title')).toHaveText('This gym link does not work.');
  await expect(other.getByText('This gym link does not work.'), 'R-1328: said one time').toHaveCount(1);
  await expect(other.locator('#form')).toBeHidden();
  await shot(other, 'selfjoin-page-uat-wrong-code-phone');
});

test('R-513 invite page /j/: "Become a member" opens the join page', async ({ page }) => {
  await servePage(page, GYM);
  await page.goto('https://app.mettleup.fit/j/QA0002');
  await see(page.locator('#become-wrap'));
  await expect(page.locator('#become')).toHaveAttribute('href', '/m/QA0002');
  await expect(page.locator('#become-wrap')).toContainText('Not a member yet?');
  await page.locator('#become-wrap').scrollIntoViewIfNeeded();
  await shot(page, 'selfjoin-invite-page-become-member-phone');
});

test('R-1328 invite page /j/: a gym with only a free trial shows "Become a member"; one with no plan and no trial does not', async ({ page }) => {
  await servePage(page, { ...GYM, plans: [], trial: { days: 3 } });
  await page.goto('https://app.mettleup.fit/j/QA0002');
  await see(page.locator('#become-wrap'));
  const other = await page.context().newPage();
  await servePage(other, { ...GYM, plans: [] });
  await other.goto('https://app.mettleup.fit/j/QA0002');
  await expect(other.locator('#title')).toHaveText('Join Shakti Gym on MettleUp');
  await other.waitForTimeout(800);
  await expect(other.locator('#become-wrap')).toBeHidden();
});

/** WCAG contrast of an element's words with the first solid colour behind them. */
const wordContrast = (locator) =>
  locator.evaluate((el) => {
    const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const rgba = (css) => {
      c.clearRect(0, 0, 1, 1);
      c.fillStyle = css;
      c.fillRect(0, 0, 1, 1);
      return [...c.getImageData(0, 0, 1, 1).data];
    };
    const lum = (css) => {
      const [r, g, b] = rgba(css).map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    let behind = el;
    while (behind.parentElement && rgba(getComputedStyle(behind).backgroundColor)[3] < 255) behind = behind.parentElement;
    const [a, b] = [lum(getComputedStyle(el).color), lum(getComputedStyle(behind).backgroundColor)].sort((x, y) => y - x);
    return (a + 0.05) / (b + 0.05);
  });

test('R-1328 join page and gym link page, phone, dark: with a green, a black or a navy gym colour the link words can be read', async ({ page }) => {
  await page.setViewportSize(HIS_PHONE);
  await page.emulateMedia({ colorScheme: 'dark' });
  for (const [name, accent] of [['green', '#0E7C66'], ['black', '#111111'], ['navy', '#0B1F4B']]) {
    const p = await page.context().newPage();
    await p.setViewportSize(HIS_PHONE);
    await p.emulateMedia({ colorScheme: 'dark' });
    await servePage(p, { ...GYM, brand: { accent } });
    await p.goto('https://app.mettleup.fit/m/QA0002');
    await aboutYou(p);
    expect(await wordContrast(p.locator('#change')), `join page, ${name}`).toBeGreaterThanOrEqual(4.5);
    await shot(p, `r1328-dark-link-${name}-phone`);
    await p.goto('https://app.mettleup.fit/j/QA0002');
    await see(p.locator('#become'));
    expect(await wordContrast(p.locator('#become')), `gym link page, ${name}`).toBeGreaterThanOrEqual(4.5);
    await p.locator('#become').scrollIntoViewIfNeeded();
    await shot(p, `r1328-dark-gym-link-${name}-phone`);
    await p.close();
  }
});

test('R-1328 page, phone: the language button never names a good link as a wrong one, and keeps the headline of the card that shows', async ({ page }) => {
  await servePage(page, null);
  await page.goto('https://app.mettleup.fit/m/ZZZZ99');
  await expect(page.locator('#title')).toHaveText('This gym link does not work.');
  await page.locator('#lang').click();
  await expect(page.locator('#title')).toHaveText('यह जिम लिंक काम नहीं कर रहा है।');

  // A slow phone: the gym's answer is still on its way when the button is tapped.
  const slow = await page.context().newPage();
  await servePage(slow, GYM);
  await slow.addInitScript(() => { delete window.__GYM__; }); // the page asks the gym server itself
  let answer;
  const held = new Promise((go) => { answer = go; });
  await slow.route('https://hdxzqbdiokjklnypfisq.supabase.co/rest/v1/rpc/self_join_preview', async (r) => { await held; await r.fallback(); });
  await slow.goto('https://app.mettleup.fit/m/QA0002');
  for (let i = 0; i < 2; i += 1) {
    await slow.locator('#lang').click();
    await expect(slow.locator('#title')).not.toHaveText(/यह जिम लिंक काम नहीं कर रहा है।|This gym link does not work\./);
  }
  answer();
  await expect(slow.locator('#title')).toHaveText('Shakti Gym');
});

test('R-513 invite page /j/: no "Become a member" before 0077 is live, or for a paused gym', async ({ page }) => {
  await servePage(page, GYM, { has0077: false });
  await page.goto('https://app.mettleup.fit/j/QA0002');
  await expect(page.locator('#title')).toHaveText('Join Shakti Gym on MettleUp');
  await page.waitForTimeout(800);
  await expect(page.locator('#become-wrap')).toBeHidden();
  await shot(page, 'selfjoin-invite-page-before-0077-phone');

  const paused = await page.context().newPage();
  await servePage(paused, { ...GYM, closed: true, plans: undefined });
  await paused.goto('https://app.mettleup.fit/j/QA0002');
  await expect(paused.locator('#title')).toHaveText('Join Shakti Gym on MettleUp');
  await paused.waitForTimeout(800);
  await expect(paused.locator('#become-wrap')).toBeHidden();
});

// ---------------------------------------------------------------- the gym's side

function rosterIdOf(server, fullName) {
  const r = [...server.records.values()].find((x) => x.k === 'member' && !x.x && x.d.fullName === fullName);
  if (!r) throw new Error(`no member ${fullName}`);
  return r.id;
}

function planIdOf(server, name) {
  const r = [...server.records.values()].find((x) => x.k === 'plan' && !x.x && x.d.name === name);
  if (!r) throw new Error(`no plan ${name}`);
  return r.id;
}

/** What 0077 self_join_send writes (a new record version, like the server). `prior` = an open enquiry it joins. */
function personSendsTheForm(server, { id, name, phone, gender = 'female', prior = null }) {
  server.version += 1;
  const planId = planIdOf(server, 'Monthly');
  const block = {
    v: 1, name, gender, planId, planName: 'Monthly', durationUnit: 'month', durationCount: 1,
    priceP: 150000, joiningFeeP: 50000, totalP: 200000, startsOn: '2026-10-20', pay: 'desk', paid: false,
    phoneChecked: true, lang: 'en', consents: { adultAt: NOW.getTime(), healthAt: NOW.getTime(), wording: '2026-11-14' }, at: NOW.getTime(),
  };
  const d = prior
    ? { ...prior, selfJoin: block, followUpOn: TODAY, updatedAt: NOW.getTime() }
    : {
        id, gymId: server.gym.gymId, name, phone, interest: 'Joined online: Monthly, starts 20 Oct. Pays at the desk.', followUpOn: TODAY,
        status: 'open', memberId: null, source: null, selfJoin: block, createdAt: NOW.getTime(), updatedAt: NOW.getTime(),
      };
  server.records.set(`enquiry:${d.id}`, { k: 'enquiry', id: d.id, x: false, ver: server.version, d });
}

// R-978: the one member form (person, plan and payment on one sheet). Nothing typed in "Received now": the membership
// is saved with the whole amount still to pay, and the main button says so.
async function approveRequest(page, due = '₹2,000') {
  const s = sheet(page, 'Membership request');
  await toCheck(s);
  await s.getByRole('button', { name: `Approve, ${due} still due` }).tap();
  await expect(s).toBeHidden({ timeout: 15_000 });
}

test.describe('the gym side', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('R-513 / R-978 phone: "Joined online" on Today, then Make member -> one form on their plan, nothing collected', async ({ page }) => {
    const server = await openApp(page);
    await startOnlineGym(page);
    await addPlan(page, { name: 'Monthly', price: '1500', joining: '500', months: '1' });
    personSendsTheForm(server, { id: 'join-0a1b2c3d4e5f60718293a4b5c6d7e8f9', name: 'Neha Singh', phone: '+919000077005', gender: 'female' });
    await page.evaluate(() => {
      window.location.hash = '/';
    });
    await page.reload();
    const card = page.locator('#needs-online-joins');
    await openRequests(page, 'online-join');
    await expect(card).toContainText('Joined online', { timeout: 15_000 });
    await expect(card).toContainText('Neha Singh');
    await expect(card).toContainText('Monthly · starts 20 Oct 2026');
    await expect(card).toContainText('₹2,000 to pay at the desk · Not paid yet');
    await card.scrollIntoViewIfNeeded();
    await expectFitsPhone(page, 'on Today with Joined online');
    await shot(page, 'phone-selfjoin-panel-1-today-card');

    // Hinglish.
    await page.evaluate(() => localStorage.setItem('forgeai.lang.v1', 'hinglish'));
    await page.reload();
    await openRequests(page, 'online-join');
    await expect(card).toContainText('Online join kiya', { timeout: 15_000 });
    await expect(card).toContainText('Desk par ₹2,000 dene hain · Abhi pay nahi kiya');
    await card.scrollIntoViewIfNeeded();
    await shot(page, 'phone-selfjoin-panel-1b-today-card-hinglish');
    await page.evaluate(() => localStorage.setItem('forgeai.lang.v1', 'en'));
    await page.reload();
    await openRequests(page, 'online-join');

    await card.getByRole('button', { name: 'Make Neha Singh a member' }).tap({ timeout: 15_000 });
    const add = sheet(page, 'Membership request');
    await expect(add).toContainText('Neha asked to become a member. They have not paid yet.');
    // R-978 redesign: the same steps, filled in from the request. R-1189: it opens at the payment.
    await requestOpensAt(add, 'payment', { phone: /90000\s?77005/, name: 'Neha Singh' });
    await formStep(add, 'plan');
    await expect(add.getByRole('radio', { name: 'Monthly' })).toHaveAttribute('aria-checked', 'true');
    await expect(add.getByLabel('Starts on')).toHaveValue('2026-10-20');
    await formStep(add, 'payment');
    await expect(add.getByLabel('Received now')).toHaveValue('');
    await expect(add.getByTestId('sale-total')).toContainText('₹2,000');
    await toCheck(add);
    await add.getByTestId('r978-more-details').tap();
    await expect(add.getByLabel('Gender (optional)')).toHaveValue('female');
    await expectFitsPhone(page, 'in the one member form from Joined online');
    await shot(page, 'phone-selfjoin-panel-2-add-member', false);
    await approveRequest(page);
    await openPageAfterSave(page, 'Neha Singh');
    await expect(page.getByRole('heading', { name: 'Neha Singh', exact: true })).toBeVisible();
    await shot(page, 'phone-selfjoin-panel-4-member-page');

    // The request is done: the enquiry is joined and linked, and the card has gone.
    const joinId = 'enquiry:join-0a1b2c3d4e5f60718293a4b5c6d7e8f9';
    await expect.poll(() => server.records.get(joinId)?.d?.status, { timeout: 15_000 }).toBe('joined');
    expect(server.records.get(joinId)?.d?.memberId).toBe(rosterIdOf(server, 'Neha Singh'));
    const sold = [...server.records.values()].filter((r) => r.k === 'membership' && !r.x && r.d.memberId === rosterIdOf(server, 'Neha Singh'));
    expect(sold.map((r) => r.d.startsOn)).toEqual(['2026-10-20']);
    expect(sold[0].d.planId).toBe(planIdOf(server, 'Monthly'));
    await page.evaluate(() => {
      window.location.hash = '/';
    });
    await expect(page.locator('#needs-online-joins')).toBeAttached({ timeout: 15_000 });
    await expect(page.locator('#needs-online-joins')).not.toContainText('Joined online');
  });

  test('R-513 computer: a friend a member invited asks to join online; linked, made a member, the thank-you', async ({ page }) => {
    const server = await openApp(page);
    await startOnlineGym(page);
    await addPlan(page, { name: 'Monthly', price: '1500', joining: '500', months: '1' });
    await addMember(page, { name: 'Asha Verma', phone: '98290 11111' });
    await sell(page, { received: '1500' });
    // The owner's free days for a friend (Settings -> Member app, as in friend-uat), then Ravi's earlier
    // "bring a friend" enquiry.
    server.friendServer = true;
    await page.reload();
    await page.evaluate(() => {
      window.location.hash = '/settings/app';
    });
    const days = page.getByLabel('Free days for each friend who joins');
    await expect(days).toBeVisible({ timeout: 15_000 });
    await days.fill('7');
    await page.getByRole('button', { name: 'Save free days' }).tap();
    await expect.poll(() => server.records.get('gym:gym')?.d?.friendRewardDays, { timeout: 15_000 }).toBe(7);
    const prior = {
      id: 'friend-0a1b2c3d4e5f60718293a4b5c6d7e8f9', gymId: server.gym.gymId, name: 'Ravi Kumar', phone: '+919000077004',
      interest: 'Best time to train: Evening', followUpOn: TODAY, status: 'open', memberId: null, source: 'friend',
      referral: { by: 'Asha Verma', memberId: rosterIdOf(server, 'Asha Verma'), time: 'evening' }, createdAt: NOW.getTime(), updatedAt: NOW.getTime(),
    };
    personSendsTheForm(server, { prior, name: 'Ravi Kumar', phone: '+919000077004', gender: 'male' });
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.evaluate(() => localStorage.setItem('forgeai.theme.v1', 'light'));
    await page.evaluate(() => {
      window.location.hash = '/';
    });
    await page.reload();
    const card = page.locator('#needs-online-joins');
    await openRequests(page, 'online-join');
    await expect(card).toContainText('Ravi Kumar', { timeout: 15_000 });
    await card.scrollIntoViewIfNeeded();
    await shot(page, 'computer-selfjoin-panel-1-today-card-light');

    // Enquiries shows the same request on the friend's row, with the referral kept.
    await page.evaluate(() => {
      window.location.hash = '/enquiries';
    });
    const row = page.getByRole('main').locator('div').filter({ has: page.getByText('Ravi Kumar', { exact: true }) }).filter({ has: page.getByRole('button', { name: 'Make Ravi Kumar a member' }) }).last();
    await expect(row).toContainText('Referred by Asha Verma', { timeout: 15_000 });
    await expect(row).toContainText('Asked to join online: Monthly, from 20 Oct 2026.');
    // R-950 piece D: how it is paid, on its own line (nothing paid online here).
    await expect(row.getByTestId('enquiry-join-pay')).toHaveText('Pays at the desk ₹2,000');
    await shot(page, 'computer-selfjoin-panel-2-enquiry-row-light');

    await page.evaluate(() => {
      window.location.hash = '/';
    });
    await openRequests(page, 'online-join');
    await card.getByRole('button', { name: 'Make Ravi Kumar a member' }).click({ timeout: 15_000 });
    const add = sheet(page, 'Membership request');
    await expect(add.getByTestId('r978-step-name')).toContainText('Ravi Kumar');
    await approveRequest(page);
    const thank = sheet(page, 'Thank Asha Verma');
    await expect(thank).toBeVisible({ timeout: 15_000 });
    await expect(thank).toContainText('Ravi Kumar joined. Asha Verma invited them from the MettleUp app.');
    await shot(page, 'computer-selfjoin-panel-3-thank-light', false);
    await thank.getByRole('button', { name: 'Not now' }).click();
    await openPageAfterSave(page, 'Ravi Kumar');
    await expect(page.getByRole('heading', { name: 'Ravi Kumar', exact: true })).toBeVisible();
    await expect.poll(() => server.records.get(`enquiry:${prior.id}`)?.d?.status, { timeout: 15_000 }).toBe('joined');
    // One enquiry for Ravi, not two.
    expect([...server.records.values()].filter((r) => r.k === 'enquiry' && r.d.name === 'Ravi Kumar')).toHaveLength(1);
    await shot(page, 'computer-selfjoin-panel-4-member-page-light');
  });
});

// R-946 G5/G6 (10 Dec 2026): Send after a lost answer, then while the first try still runs, then through. Every try
// carries the same once id, so the gym server keeps one join; the page says "Still saving" (English and Hindi), never
// "Try again" for a join that may have gone. Pictures r946-join-*.
for (const lang of ['en', 'hi']) {
  test(`R-946 page, phone ${lang}: a lost answer, Still saving, then sent; one id for every try`, async ({ page }) => {
    await page.setViewportSize(SIZES.phone);
    const { sent } = await servePage(page, GYM, { sends: ['lost', [409, { error: 'STILL_SAVING' }], SENT_OK] });
    await page.goto('https://app.mettleup.fit/m/QA0002');
    await expect(page.locator('#title')).toHaveText('Shakti Gym');
    if (lang === 'hi') {
      await page.locator('#lang').click();
      await expect(page.locator('#lang')).toHaveText('English');
    }
    await aboutYou(page);
    await page.locator('#next1').click();
    await page.locator('input[name=plan][value=plan-month]').check();
    await page.locator('#next2').click();
    await page.locator('#photo-skip').click();
    await page.locator('#adult').check();
    await page.locator('#health').check();

    await page.locator('#send').click();
    // G5 feel review: the join may have reached the gym, so the page never says "Could not send".
    await expect(page.locator('#send-err')).toHaveText(
      lang === 'hi' ? 'पक्का नहीं हो पाया कि यह भेजा गया या नहीं। फिर से कोशिश करें।' : 'We could not confirm this was sent. Try again.',
    );
    // R-1226: not sent for sure, so every typed box stays.
    await expectJoinerHeld(page, RAVI);
    await shot(page, `r946-join-1-lost-answer-phone-${lang}`);

    await page.locator('#send').click();
    await expect(page.locator('#send-err')).toHaveText(
      lang === 'hi' ? 'अभी सेव हो रहा है। थोड़ा रुकें, फिर दोबारा भेजने से पहले चेक करें।' : 'Still saving. Wait a moment, then check before sending again.',
    );
    await expectJoinerHeld(page, RAVI);
    await expect(page.locator('#health')).toBeChecked();
    await shot(page, `r946-join-2-still-saving-phone-${lang}`);

    await page.locator('#send').click();
    await expect(page.locator('#done')).toBeVisible(); // in-view
    await expectJoinerGone(page, RAVI);
    await shot(page, `r946-join-3-sent-phone-${lang}`);
    expect(sent).toHaveLength(3);
    expect(sent[0].once).toMatch(/^[A-Za-z0-9]{16}-[0-9a-f]{8}$/);
    expect(sent.map((x) => x.once)).toEqual([sent[0].once, sent[0].once, sent[0].once]);
  });
}

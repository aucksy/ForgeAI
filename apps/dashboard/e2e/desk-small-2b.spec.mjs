// R-1207 (openspec desk-small-2, part A), lines 2, 7 and 35, on the real screens of the gym panel, against the pretend gym
// server. Each test runs on a phone (360 x 800, dark) and on a computer (1280 x 800, light).
//  - the assistant: a member who owes on two plans gets one payment button for each, and the money goes on that plan;
//  - the alert sound: a page that nobody has tapped since it was loaded says that it could not ring;
//  - a receipt whose save is not confirmed is not sent on WhatsApp.
// Made-up people only. Pictures go to e2e/.results/uat/desk-small-2-*.png (CI keeps them as "dashboard-uat-pictures").
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { Refusal, TODAY, addMember, addPlan, expectFitsPhone, installAlertInbox, openApp, see, sell, sheet, startOnlineGym, wait } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
test.describe.configure({ timeout: 180_000 });
test.use({ serviceWorkers: 'block' });

const LOOKS = [
  { size: 'phone', theme: 'dark', width: 360, height: 800 },
  { size: 'computer', theme: 'light', width: 1280, height: 800 },
];
const main = (page) => page.getByRole('main');

async function shot(page, look, name) {
  if (look.size === 'phone') await expectFitsPhone(page, `(${name})`);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.screenshot({ path: `${DIR}/desk-small-2-${look.size}-${name}.png`, animations: 'disabled' });
}

/** The page at `path` (null: the same page), loaded new, in this size and these colours. The gym was made on the phone size. */
async function fresh(page, look, path, { lang = 'en' } = {}) {
  await page.setViewportSize({ width: look.width, height: look.height });
  await page.evaluate(
    ([mode, words, hash]) => {
      localStorage.setItem('forgeai.theme.v1', mode);
      localStorage.setItem('forgeai.lang.v1', words);
      if (hash !== null) window.location.hash = hash;
    },
    [look.theme, lang, path],
  );
  await page.reload();
}

// ---------------------------------------------------------------- line 2: the assistant

const AI_FNS = ['owner_ai_wallet', 'owner_ai_task_save', 'owner_ai_spend', 'owner_ai_refund', 'owner_ai_tasks', 'owner_ai_status'];
const NOTHING_OWED = 'Nothing is owed for this plan now. Open the member’s page to see what they still owe.';

/** The credits of the pretend server (0071), and a pretend AI: "paid 800" or "paid 1000" is a payment, all else asks who owes. */
async function assistantOn(page, server) {
  let balance = 84;
  const base = server.answer.bind(server);
  server.answer = (fn, args) => {
    if (!AI_FNS.includes(fn)) return base(fn, args);
    if (fn === 'owner_ai_wallet') {
      return { ok: true, balance, free_left: 34, monthly_free: 100, plan: 'pro', billing: 'yearly', trial: false, month: '2026-10', low_at: 5, packs: [], recent: [] };
    }
    if (fn === 'owner_ai_task_save') return { ok: true, id: args.p_id, status: 'drafted' };
    if (fn === 'owner_ai_spend') {
      balance -= args.p_credits;
      return { ok: true, task_id: args.p_task_id, credits: args.p_credits, balance, free_left: 33 };
    }
    if (fn === 'owner_ai_refund') throw new Refusal('NOT_FOUND');
    if (fn === 'owner_ai_tasks') return { ok: true, tasks: [] };
    return { ok: true, paid: true, trial: false };
  };
  const asked = [];
  await page.route('**/api/assist', (route) => {
    const text = String(route.request().postDataJSON()?.text ?? '');
    asked.push(text);
    const paid = /paid (800|1000)\b/.exec(text);
    const action = paid
      ? { tool: 'record_payment', input: { member: 'Asha Verma', amount: Number(paid[1]), method: 'upi', note: '' } }
      : { tool: text === 'Who is Asha?' ? 'member_lookup' : 'who_owes', input: { member: 'Asha Verma' } };
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ actions: [action], note: '', left: 40, masked: 0 }) });
  });
  return asked;
}

const COMPOSER = {
  en: { open: 'Open the AI Assistant', box: 'Ask or give a task', send: 'Ask the AI Assistant' },
  hinglish: { open: 'AI Assistant kholo', box: 'Poochho ya kaam do', send: 'AI Assistant se poochho' },
};

/** The assistant, loaded new (its own page on a phone, the side panel on a computer), asked `text`. Gives its part of the page. */
async function ask(page, look, text, lang = 'en') {
  const words = COMPOSER[lang];
  await fresh(page, look, look.size === 'phone' ? '/assistant' : '/', { lang });
  let scope = main(page);
  if (look.size === 'computer') {
    const open = page.getByRole('button', { name: words.open });
    await see(open, { timeout: 15_000 });
    await open.click();
    scope = page.getByRole('complementary', { name: 'AI Assistant' });
  }
  const box = scope.getByLabel(words.box, { exact: true }).last();
  await see(box, { timeout: 15_000 });
  await box.fill(text);
  await scope.getByRole('button', { name: words.send }).last().click();
  return scope;
}

/** A row of the card ("Amount", "For"): its words. */
const cardRow = (card, label) => card.locator('dl > div').filter({ has: card.page().getByText(label, { exact: true }) });

/** A gym plan as the gym server keeps it. Put there by hand: the sale screen has no plan that is over already. */
function putPlan(server, member, { id, planName, priceP, startsOn, endsOn }) {
  const at = Date.parse(`${startsOn}T10:00:00+05:30`);
  const planId = server.rows('plan').find((p) => p.name === planName).id;
  server.version += 1;
  server.records.set(`membership:${id}`, {
    k: 'membership', id, x: false, ver: server.version,
    d: { id, gymId: member.gymId, memberId: member.id, planId, planName, priceP, joiningFeeP: 0, listPriceP: priceP, startsOn, endsOn, cancelled: false, notes: null, soldBy: null, createdAt: at, updatedAt: at },
  });
}

for (const look of LOOKS) {
  test(`R-1207 assistant, ${look.size}: two plans owed, two payment buttons, each pays its own plan`, async ({ page }) => {
    const server = await openApp(page);
    const asked = await assistantOn(page, server);
    await startOnlineGym(page);
    await addPlan(page, { name: 'Gold', price: '1000' });
    await addPlan(page, { name: 'Silver', price: '800' });
    await addMember(page, { name: 'Asha Verma', phone: '98290 11001' });
    await expect.poll(() => [server.rows('member').length, server.rows('plan').length], { timeout: 15_000 }).toEqual([1, 2]);
    const asha = server.rows('member')[0];
    // Today is 17 October 2026: Gold is over, Silver runs. Nothing was received for either.
    putPlan(server, asha, { id: 'ms-gold', planName: 'Gold', priceP: 100_000, startsOn: '2026-09-01', endsOn: '2026-09-30' });
    putPlan(server, asha, { id: 'ms-silver', planName: 'Silver', priceP: 80_000, startsOn: '2026-10-01', endsOn: '2026-10-31' });

    // He names the plan himself, while both are owed.
    let scope = await ask(page, look, 'asha paid 800 for silver');
    let card = scope.getByRole('article', { name: 'Record a payment' }).last();
    await see(card, { timeout: 15_000 });
    await expect(cardRow(card, 'For')).toContainText('Silver');

    // In Hinglish both buttons say their plan.
    scope = await ask(page, look, 'Please do this', 'hinglish');
    await see(scope.getByRole('button', { name: 'Gold ka payment likhein', exact: true }), { timeout: 15_000 });
    await see(scope.getByRole('button', { name: 'Silver ka payment likhein', exact: true }));

    scope = await ask(page, look, 'Please do this');
    const gold = scope.getByRole('button', { name: 'Record a payment for Gold', exact: true });
    const silver = scope.getByRole('button', { name: 'Record a payment for Silver', exact: true });
    await see(gold, { timeout: 15_000 });
    await see(silver);
    await shot(page, look, 'two-payment-buttons');

    await silver.click();
    const cards = scope.getByRole('article', { name: 'Record a payment' });
    card = cards.first();
    await see(card, { timeout: 15_000 });
    expect(asked.at(-1), 'R-1326: the button makes its card here, so the AI gets no name').toBe('Please do this');
    await expect(cardRow(card, 'Amount')).toContainText('₹800');
    await expect(cardRow(card, 'For')).toContainText('Silver');
    await expect(card.getByRole('alert')).toHaveCount(0);
    await shot(page, look, 'payment-for-silver');
    await card.getByRole('button', { name: 'Save payment · 1 credit' }).click();
    await expect.poll(() => server.rows('payment').map((p) => [p.membershipId, p.amountP]), { timeout: 15_000 }).toEqual([['ms-silver', 80_000]]);

    // The same button once more: Silver is paid, and its money never goes to Gold.
    await silver.click();
    await expect(cards).toHaveCount(2, { timeout: 15_000 });
    card = cards.last();
    await expect(cardRow(card, 'For')).toContainText('Silver');
    await see(card.getByText(NOTHING_OWED, { exact: true }));
    await expect(card.getByRole('button', { name: 'Save payment · 1 credit' })).toBeDisabled();
    await shot(page, look, 'nothing-owed-for-this-plan');
    expect(server.rows('payment')).toHaveLength(1);

    // R-1326: only Gold is owed now, so there is one short button. A double tap makes one card, and the AI is not asked.
    scope = await ask(page, look, 'Who is Asha?');
    const only = scope.locator('[data-testid^="answer-button-"]').filter({ hasText: /^Record a payment$/ });
    await see(only, { timeout: 15_000 });
    const words = asked.length;
    await only.dblclick();
    await expect(cards).toHaveCount(1, { timeout: 15_000 });
    await expect(cardRow(cards.last(), 'For')).toContainText('Gold');
    await expect(cardRow(cards.last(), 'Amount')).toContainText('₹1,000');
    // "Renew" makes its card here too.
    await scope.getByRole('button', { name: 'Renew Asha Verma', exact: true }).click();
    await see(scope.getByRole('article', { name: 'Renew a plan' }).last(), { timeout: 15_000 });
    await expect(cards).toHaveCount(1);
    expect(asked).toHaveLength(words);
  });
}

// ---------------------------------------------------------------- line 7: the alert sound after a reload

const TAP = 'Tap anywhere on this page to turn the alert sound on.';
const TAP_HINGLISH = 'Alert ki awaaz chalu karne ke liye is page par kahin bhi tap karein.';
const quietLine = (page) => page.getByTestId('needs-sound-blocked');
const uuid = (n) => `0c9d1d2e-5790-4222-8333-${String(n).padStart(12, '0')}`;

/** "Become a member", as the gym server keeps it (self_join_send), and its alert in the same moment. */
async function asksToJoin(page, server, box, n, name) {
  const at = await page.evaluate(() => Date.now());
  const id = `join-${n}`;
  const plan = server.rows('plan')[0];
  const selfJoin = {
    v: 1, name, gender: 'female', planId: plan.id, planName: 'Monthly', durationUnit: 'month', durationCount: 1, priceP: 150_000, joiningFeeP: 0, totalP: 150_000,
    startsOn: TODAY, pay: 'desk', paid: false, phoneChecked: true, lang: 'en', consents: { adultAt: at, healthAt: at, wording: '2026-11-14' }, at,
  };
  server.version += 1;
  server.records.set(`enquiry:${id}`, {
    k: 'enquiry', id, x: false, ver: server.version,
    d: { id, gymId: server.gym.gymId, name, phone: `+91900007700${n}`, interest: 'Joined online', followUpOn: TODAY, status: 'open', memberId: null, source: null, createdAt: at, updatedAt: at, selfJoin },
  });
  box.list.push({ id: uuid(n), kind: 'online_join', ref: id, line: `${name.split(' ')[0]} asked to join your gym online (Monthly, from 17 Oct). Make them a member on Today.`, route: '/', urgent: true, at });
}

/** The bell has `n` in its name: this page has read the alerts, so the next one is new to it. */
const bellSays = (page, n) => expect(page.getByTestId('bell-button').and(page.getByRole('button', { name: new RegExp(`\\b${n}\\b`) }))).toHaveCount(1, { timeout: 20_000 });
const notesHeard = (page) => page.evaluate(() => window.__sounds.flat());
/** A tap where nothing can be opened. */
const tapEmptyPlace = (page) => page.getByRole('heading', { level: 1 }).first().click();

/** The tags of the pop-ups that this load of the page made. */
const popUps = (page) => page.evaluate(() => window.__popUps);

/** Alerts are allowed; as a browser does it, a sound wakes up only after a tap or a key on this load of the page. */
async function browserWithSound(page) {
  await page.addInitScript(() => {
    window.__popUps = [];
    window.Notification = class {
      static permission = 'granted';
      static requestPermission() {
        return Promise.resolve('granted');
      }
      constructor(title, opts = {}) {
        window.__popUps.push(opts.tag);
      }
      close() {}
    };
    let touched = false;
    for (const name of ['pointerup', 'keydown']) window.addEventListener(name, () => { touched = true; }, true);
    window.__sounds = [];
    window.AudioContext = class {
      constructor() {
        this.state = 'suspended';
        this.currentTime = 0;
        this.destination = {};
        this.notes = [];
        window.__sounds.push(this.notes);
      }
      resume() {
        if (!touched) return new Promise(() => {});
        this.state = 'running';
        return Promise.resolve();
      }
      createOscillator() {
        const { notes } = this;
        const osc = { frequency: { value: 0 }, connect: (x) => x, start: () => notes.push(osc.frequency.value), stop: () => {} };
        return osc;
      }
      createGain() {
        return { gain: { setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} }, connect: (x) => x };
      }
    };
  });
}

/** The short tag of a sign-in key, as the panel keeps it (logic/pushKeepAlive.ts keyTag). */
function keyTag(key) {
  let a = 0x811c9dc5;
  let b = 0x01000193 ^ key.length;
  for (let i = 0; i < key.length; i += 1) {
    const c = key.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193) >>> 0;
    b = Math.imul(b ^ c ^ (i & 0xff), 0x5bd1e995) >>> 0;
  }
  return `${a.toString(16).padStart(8, '0')}${b.toString(16).padStart(8, '0')}`;
}

test('R-1207 alert sound, phone: alerts turned off on this device: no ring, no pop-up and no line', async ({ page }) => {
  const look = LOOKS[0];
  await browserWithSound(page);
  let key = null;
  page.on('request', (r) => {
    if (r.url().includes('/rpc/owner_alert_list')) key = r.postDataJSON().p_key;
  });
  const server = await openApp(page);
  const box = installAlertInbox(server);
  box.on = true;
  await startOnlineGym(page);
  await addPlan(page, { name: 'Monthly', price: '1500' });
  await asksToJoin(page, server, box, 1, 'Neha Singh');
  await fresh(page, look, '/');
  await bellSays(page, 1);
  // What "Turn off on this device" leaves behind (the button itself: desk-alerts-reach-someone.spec.mjs).
  await page.evaluate((off) => localStorage.setItem('mu.push.off', JSON.stringify([off])), { gym: server.gym.gymId, key: keyTag(key) });

  await asksToJoin(page, server, box, 2, 'Ravi Kumar');
  await wait(page, 61_000);
  await bellSays(page, 2);
  await see(page.locator('button[data-testid^="needs-you-"]')); // the card of the line is there
  await expect(quietLine(page)).toHaveCount(0);
  expect(await popUps(page)).toEqual([]);
  expect(await notesHeard(page)).toEqual([]);

  // Without that choice the same page does ring for the next one, so the quiet above came from it.
  await page.evaluate(() => localStorage.removeItem('mu.push.off'));
  await asksToJoin(page, server, box, 3, 'Meena Joshi');
  await wait(page, 61_000);
  await see(quietLine(page), { timeout: 15_000 });
  expect(await popUps(page)).toEqual([`mettleup-alert-${uuid(3)}`]);
});

for (const look of LOOKS) {
  test(`R-1207 alert sound, ${look.size}: after a reload the page says that it could not ring, until somebody taps`, async ({ page }) => {
    await browserWithSound(page);
    const server = await openApp(page);
    const box = installAlertInbox(server);
    box.on = true;
    await startOnlineGym(page);
    await addPlan(page, { name: 'Monthly', price: '1500' });
    await asksToJoin(page, server, box, 1, 'Neha Singh');
    await fresh(page, look, '/');
    await bellSays(page, 1);

    // Nobody has touched the page: the new request comes without a sound, and the card says so.
    await asksToJoin(page, server, box, 2, 'Ravi Kumar');
    await wait(page, 61_000);
    await see(quietLine(page), { timeout: 15_000 });
    await expect(quietLine(page)).toHaveText(TAP);
    expect(await popUps(page)).toEqual([`mettleup-alert-${uuid(2)}`]);
    expect(await notesHeard(page)).toEqual([]);
    await shot(page, look, 'sound-off-line');

    // One tap anywhere: the line goes, nothing rings late, and the next request rings once.
    await tapEmptyPlace(page);
    await expect(quietLine(page)).toHaveCount(0);
    expect(await notesHeard(page)).toEqual([]);
    await bellSays(page, 2);
    await asksToJoin(page, server, box, 3, 'Meena Joshi');
    await wait(page, 61_000);
    await expect.poll(() => notesHeard(page), { timeout: 15_000 }).toEqual([660, 880]);
    await expect(quietLine(page)).toHaveCount(0);

    // Loaded again and tapped before anything comes: it rings, and the line never shows.
    await fresh(page, look, '/');
    await bellSays(page, 3);
    await tapEmptyPlace(page);
    await asksToJoin(page, server, box, 4, 'Kiran Rao');
    await wait(page, 61_000);
    await expect.poll(() => notesHeard(page), { timeout: 15_000 }).toEqual([660, 880]);
    await expect(quietLine(page)).toHaveCount(0);

    if (look.size === 'phone') {
      await fresh(page, look, '/', { lang: 'hinglish' });
      await bellSays(page, 4);
      await asksToJoin(page, server, box, 5, 'Pooja Nair');
      await wait(page, 61_000);
      await see(quietLine(page), { timeout: 15_000 });
      await expect(quietLine(page)).toHaveText(TAP_HINGLISH);
    }
  });
}

// ---------------------------------------------------------------- line 35: a receipt whose number is not sure

const NOT_SURE = 'Not confirmed yet: the internet dropped while this was saved. The receipt number can still change. Print or send the receipt after this line goes away.';
const NOT_SURE_HINGLISH =
  'Yeh abhi confirm nahi hua hai: save karte waqt internet chala gaya tha. Receipt number abhi badal sakta hai. Jab yeh line hat jaye, tab receipt print karein ya bhejein.';

for (const look of LOOKS) {
  test(`R-1207 receipt, ${look.size}: not confirmed yet, so no "Send on WhatsApp"; it comes back when the save is confirmed`, async ({ page }) => {
    const server = await openApp(page);
    await startOnlineGym(page);
    await addPlan(page, { name: 'Monthly', price: '1500', joining: '0', months: '1' });
    await addMember(page, { name: 'Asha Verma', phone: '98290 11111' });
    await sell(page, { received: '500' });
    await expect.poll(() => server.rows('payment').length, { timeout: 15_000 }).toBe(1);
    await fresh(page, look, null);

    // The internet drops for saving only (as in e2e/offline3.spec.mjs J34d).
    server.dropAfterCalls('crm_push', 0);
    const collect = page.getByRole('button', { name: 'Collect payment' });
    await see(collect, { timeout: 15_000 });
    await collect.click();
    const form = sheet(page, 'Collect payment');
    await form.getByLabel('Amount received').fill('500');
    await form.getByRole('button', { name: 'Save payment' }).click();
    await expect(form).toContainText('The internet dropped while saving, so it may not have gone through yet.', { timeout: 20_000 });
    await form.getByRole('button', { name: 'Cancel' }).click();
    await page.getByRole('link', { name: /2026-27\/0002/ }).first().click();

    const send = page.getByRole('link', { name: 'Send on WhatsApp' });
    const print = page.getByRole('button', { name: 'Print' });
    await see(page.getByText(NOT_SURE, { exact: true }), { timeout: 15_000 });
    await expect(send).toHaveCount(0);
    await expect(print).toBeDisabled();
    await shot(page, look, 'receipt-not-sure');

    if (look.size === 'phone') {
      // Loaded again in Hinglish: it is still not confirmed.
      await fresh(page, look, null, { lang: 'hinglish' });
      await see(page.getByText(NOT_SURE_HINGLISH, { exact: true }), { timeout: 15_000 });
      await expect(send).toHaveCount(0);
      await fresh(page, look, null);
      await see(page.getByText(NOT_SURE, { exact: true }), { timeout: 15_000 });
    }

    // The save goes through while the page is open: the line goes, and the buttons are back.
    server.reconnect();
    await see(send, { timeout: 30_000 });
    await expect(page.getByText(NOT_SURE, { exact: true })).toHaveCount(0);
    await expect(print).toBeEnabled(); // still-open: a page, not a form
    await shot(page, look, 'receipt-sure');
  });
}

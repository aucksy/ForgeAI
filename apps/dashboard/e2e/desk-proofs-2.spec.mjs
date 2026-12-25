// desk-proofs-2: the parts of the desk plans R-1199, R-1200, R-1201, R-1203, R-1204 and R-1205 that only a screen proves
// and that no test had yet. Real screens of the gym panel, against the pretend gym server (support.mjs). A phone of
// 360 x 800 in dark. Made-up people only. Pictures go to e2e/.results/uat/desk-proofs-2-*.png (CI keeps them as
// "dashboard-uat-pictures").
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import {
  DESK,
  NOW,
  Refusal,
  TODAY,
  WEB_PUSH_FNS,
  addMember,
  addPlan,
  deskSaves,
  expectFitsPhone,
  freshGym,
  openApp,
  openMember,
  openSettings,
  see,
  sell,
  settle,
  sheet,
  startOnlineGym,
  wait,
} from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
test.describe.configure({ timeout: 180_000 });
// Every server call goes through the pretend server, never through the panel's own service worker.
test.use({ serviceWorkers: 'block' });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('forgeai.theme.v1', 'dark'));
});

const HOUR = 3_600_000;
const ASHA = 'Asha Verma';
const main = (page) => page.getByRole('main');
/** The gym is set up at the size of the shared helpers; the test itself looks at a phone of 360 x 800. */
const small = (page) => page.setViewportSize({ width: 360, height: 800 });

/** `at`: scrolled into view before the picture. Nothing may be wider than the phone. */
async function shot(page, name, at) {
  await see(at);
  await expectFitsPhone(page, name);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.screenshot({ path: `${DIR}/desk-proofs-2-${name}.png`, animations: 'disabled' });
}

/** Another page of the panel, with no reload. */
const go = (page, path) =>
  page.evaluate((p) => {
    window.location.hash = p;
  }, path);

/** The other device saves `change` on this record. */
function otherDevice(server, key, change) {
  const row = server.records.get(key);
  server.version += 1;
  server.records.set(key, { ...row, ver: server.version, d: { ...row.d, ...change } });
}

/** A record made on another device. */
function put(server, k, id, d) {
  server.version += 1;
  server.records.set(`${k}:${id}`, { k, id, x: false, ver: server.version, d: { ...d, id } });
}

/** The page comes to the front: it reads the server at once, not at its next 15 seconds. */
const look = (page) => page.evaluate(() => void window.dispatchEvent(new Event('focus')));
const memberId = (server, name) => server.rows('member').find((m) => m.fullName === name).id;
const times = (server, fn) => server.log.filter((c) => c.fn === fn).length;
const without = (record, ...keys) => Object.fromEntries(Object.entries(record).filter(([k]) => !keys.includes(k)));

/** The server's answers to `fn` wait until `letGo()`. `asked()`: how many calls came. */
async function hold(page, fn) {
  let letGo;
  const gate = new Promise((done) => {
    letGo = done;
  });
  let n = 0;
  await page.route(new RegExp(`/rest/v1/rpc/${fn}(\\?|$)`), async (route) => {
    n += 1;
    await gate;
    await route.fallback();
  });
  return { asked: () => n, letGo: () => letGo() };
}

// ---------------------------------------------------------------- R-1204: Gym details and Edit plan

/** Settings -> Gym details of an online gym, with a first UPI ID, phone and address saved. */
async function gymDetails(page) {
  const server = await openApp(page);
  await startOnlineGym(page);
  await small(page);
  await go(page, '/settings');
  const box = {
    server,
    name: page.getByLabel('Gym name'),
    upi: page.getByLabel('Gym UPI ID (optional)'),
    phone: page.getByLabel('Phone', { exact: true }),
    whatsApp: page.getByRole('checkbox', { name: 'This number is on WhatsApp', exact: true }),
    address: page.getByLabel('Address', { exact: true }),
    save: page.getByRole('button', { name: 'Save details' }),
    saved: page.getByText('Saved.', { exact: true }),
    gym: () => server.records.get('gym:gym')?.d ?? {},
  };
  await see(box.upi, { timeout: 15_000 });
  await box.upi.fill('first@okhdfc');
  await box.phone.fill('98290 11111');
  await box.address.fill('First street');
  await box.save.click();
  await expect.poll(() => box.gym().upiId).toBe('first@okhdfc');
  await see(box.saved);
  await expect(box.saved).toHaveCount(0); // the short message is gone, so a later "Saved." is a new one
  return box;
}

test('R-1204 proof: a wrong UPI ID and an empty gym name are said on the box, and nothing is sent', async ({ page }) => {
  const { server, name, upi, save, saved, gym } = await gymDetails(page);
  const before = gym();
  const sent = deskSaves(server);

  const notSaved = async (box, words) => {
    await save.click();
    await see(main(page).getByText(words, { exact: true }));
    await expect(box).toHaveAttribute('aria-invalid', 'true');
    await settle(page);
    await expect(saved).toHaveCount(0);
    expect(deskSaves(server)).toBe(sent);
    expect(gym()).toEqual(before);
  };

  await upi.fill('irontemple');
  await notSaved(upi, 'A UPI ID has an @ in it, like irontemple@okhdfc.');
  await expect(upi).toHaveValue('irontemple');
  await shot(page, 'wrong-upi', upi);

  await upi.fill('first@okhdfc');
  await name.fill('');
  await notSaved(name, 'Type the gym’s name.');
  await expect(name).toHaveValue('');
  expect(server.calls).not.toContain('owner_rename_gym');
  await shot(page, 'empty-name', name);
});

test('R-1204 proof: a save that did not reach the server is saved one time when the internet is back', async ({ page }) => {
  const { server, upi, save, saved, gym } = await gymDetails(page);
  server.dropAfterCalls('crm_push', 0);
  await upi.fill('second@okhdfc');
  await save.click();
  await expect(main(page)).toContainText('Can’t reach the internet.', { timeout: 30_000 });
  await expect(upi).toHaveValue('second@okhdfc');
  expect(gym().upiId).toBe('first@okhdfc'); // it did not land

  // The panel sends the waiting save by itself; the next tap has nothing more to send.
  server.reconnect();
  await look(page);
  await expect.poll(() => gym().upiId, { timeout: 30_000 }).toBe('second@okhdfc');
  await settle(page);
  await expect(upi).toHaveValue('second@okhdfc');
  await save.click();
  await see(saved);
  await settle(page);
  expect(server.pushes.flat().filter((r) => r.k === 'gym' && r.d.upiId === 'second@okhdfc')).toHaveLength(1);
  expect(gym()).toMatchObject({ upiId: 'second@okhdfc', phone: '98290 11111', address: 'First street' });
});

test('R-1204 proof: after a save with a late answer, the phone and its switch follow another device', async ({ page }) => {
  const { server, phone, whatsApp, save, gym } = await gymDetails(page);
  server.dropAfterCalls('crm_push', 0);
  await phone.fill('98290 22222');
  await whatsApp.check();
  await save.click();
  await see(main(page).getByRole('alert'), { timeout: 30_000 });
  server.reconnect();
  await look(page);
  await expect.poll(() => gym().phone, { timeout: 30_000 }).toBe('98290 22222');
  expect(gym().phoneWhatsApp).toBe(true);
  await settle(page);
  await expect(phone).toHaveValue('98290 22222');
  await expect(whatsApp).toBeChecked();

  otherDevice(server, 'gym:gym', { phone: '98290 66666', phoneWhatsApp: false });
  await look(page);
  await expect(phone).toHaveValue('98290 66666', { timeout: 20_000 });
  await expect(whatsApp).not.toBeChecked();
  await shot(page, 'phone-follows', phone);
});

test('R-1204 proof: Erase and start fresh empties the phone box and its switch', async ({ page }) => {
  await freshGym(page);
  await openSettings(page, 'Gym');
  const phone = page.getByLabel('Phone', { exact: true });
  const whatsApp = page.getByRole('checkbox', { name: 'This number is on WhatsApp', exact: true });
  await see(phone);
  await phone.fill('98290 11111');
  await whatsApp.check();
  await page.getByRole('button', { name: 'Save details' }).tap();
  await see(page.getByText('Saved.', { exact: true }));
  await small(page);
  // Typed and not saved; then the gym is erased under the open page.
  await phone.fill('98290 99999');
  const tab = (name) => page.getByRole('group', { name: 'Settings view' }).getByRole('button', { name });
  await tab('Sign-in & data').tap();
  await page.getByRole('button', { name: 'Erase and start fresh' }).tap();
  const erase = sheet(page, 'Erase everything?');
  await erase.getByRole('button', { name: 'Erase everything' }).tap();
  await expect(erase).toBeHidden();
  await tab('Gym').tap();
  await expect(phone).toHaveValue('');
  await expect(whatsApp).not.toBeChecked();
  await shot(page, 'erased-phone', phone);
});

test('R-1204 proof: Edit plan, only the price is changed: everything else of the plan stays', async ({ page }) => {
  const server = await openApp(page);
  await startOnlineGym(page);
  await addPlan(page, { name: 'Monthly', price: '1500' });
  await expect.poll(() => server.rows('plan').length).toBe(1);
  const plan = () => server.rows('plan')[0];
  // No detail is the one that a new plan starts with.
  otherDevice(server, `plan:${plan().id}`, { durationCount: 3, active: false, sortOrder: 7, joiningFeeP: 30_000, description: 'Gym floor only' });
  await small(page);
  await look(page);
  await expect(main(page)).toContainText('Not for sale', { timeout: 20_000 });
  const before = { ...plan() };

  await page.getByRole('button', { name: 'Edit Monthly' }).click();
  const edit = sheet(page, 'Edit plan');
  await edit.getByLabel('Price (₹)').fill('1800');
  await edit.getByRole('button', { name: 'Save plan' }).click();
  await expect(edit).toBeHidden();
  await expect.poll(() => plan().priceP).toBe(180_000);
  expect(without(plan(), 'priceP', 'updatedAt')).toEqual(without(before, 'priceP', 'updatedAt'));
  expect(plan()).toMatchObject({ durationCount: 3, active: false, sortOrder: 7, joiningFeeP: 30_000, description: 'Gym floor only' });
  await expect(main(page)).toContainText('₹1,800');
  await shot(page, 'plan-price-only', main(page).getByText('Gym floor only'));
});

test('R-1204 proof: the free trial and the friend reward: the rest of the gym record stays', async ({ page }) => {
  const { server, gym } = await gymDetails(page);
  server.friendServer = true;
  // The free trial shows only when the server knows it (0088) and a plan can be picked (as in jointrial-uat.spec.mjs).
  await page.route(/\/rest\/v1\/rpc\/self_join_preview/, (route) => {
    const days = gym().joinTrialDays;
    const plans = [{ id: 'plan-1', name: 'Monthly', durationUnit: 'month', durationCount: 1, priceP: 150_000, joiningFeeP: 0, totalP: 150_000 }];
    const body = {
      gymName: server.gym.name, joinCode: server.gym.joinCode, brand: {}, closed: false, today: TODAY, lastDay: '2026-11-16', plans,
      trial: [1, 3, 7].includes(days) ? { days, feeP: 0 } : null,
    };
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  });
  otherDevice(server, 'gym:gym', { phone: '98290 66666', phoneWhatsApp: true, gstin: '27AAPFU0939F1ZV', receiptPrefix: 'SG' });
  await go(page, '/settings/app');
  await page.reload();

  const trial = page.getByRole('group', { name: 'Free trial length' });
  await see(trial, { timeout: 15_000 });
  let before = { ...gym() };
  await trial.getByRole('button', { name: '3 days', exact: true }).click();
  await expect.poll(() => gym().joinTrialDays, { timeout: 15_000 }).toBe(3);
  expect(without(gym(), 'joinTrialDays', 'updatedAt')).toEqual(without(before, 'joinTrialDays', 'updatedAt'));

  const days = page.getByLabel('Free days for each friend who joins');
  await see(days, { timeout: 15_000 });
  before = { ...gym() };
  await days.fill('7');
  await page.getByRole('button', { name: 'Save free days' }).click();
  await expect.poll(() => gym().friendRewardDays, { timeout: 15_000 }).toBe(7);
  expect(without(gym(), 'friendRewardDays', 'updatedAt')).toEqual(without(before, 'friendRewardDays', 'updatedAt'));
  expect(gym()).toMatchObject({ joinTrialDays: 3, phone: '98290 66666', phoneWhatsApp: true, gstin: '27AAPFU0939F1ZV', upiId: 'first@okhdfc', address: 'First street' });
  await shot(page, 'friend-reward', days);
});

// ---------------------------------------------------------------- R-1201: the assistant's card

const NEW_MEMBER = { tool: 'add_member', input: { name: 'Kiran Rao', phone: '98765 43201', gender: '', plan: 'Silver', months: 0, start: '', amount_paid: 1500, method: 'upi', batch: '', notes: '' } };
const AI_FNS = ['owner_ai_wallet', 'owner_ai_task_save', 'owner_ai_spend', 'owner_ai_refund', 'owner_ai_tasks', 'owner_ai_status'];

/** The credits of the pretend server (0071). */
function aiWallet(server) {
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
}

test('R-1201 proof: AI Assistant, a new member: "Paid now" emptied reads "Nothing now", and the card can be saved', async ({ page }) => {
  const server = await openApp(page);
  aiWallet(server);
  await page.route('**/api/assist', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ actions: [NEW_MEMBER], note: '', left: 40, masked: 0 }) }),
  );
  await startOnlineGym(page);
  await addPlan(page, { name: 'Silver', price: '1500' });
  await small(page);
  await go(page, '/assistant');
  await page.reload();
  const ask = main(page).getByLabel('Ask or give a task', { exact: true }).last();
  await see(ask, { timeout: 15_000 });
  await ask.fill('Please do this');
  await main(page).getByRole('button', { name: 'Ask the AI Assistant' }).last().click();
  const card = main(page).getByRole('article', { name: 'Add a new member' }).last();
  await see(card, { timeout: 15_000 });

  const paidNow = card.locator('dl > div').filter({ has: page.getByText('Paid now', { exact: true }) });
  await expect(paidNow).toContainText('₹1,500');
  await card.getByTestId('card-change').filter({ hasText: 'Change something' }).click();
  const box = card.getByLabel('Paid now', { exact: true });
  await box.fill('');
  await box.press('Tab');
  await expect(box).toHaveValue('');
  await expect(paidNow).toContainText('Nothing now');
  const save = card.getByRole('button', { name: 'Add member · 1 credit' });
  await expect(save).toBeEnabled();
  await shot(page, 'nothing-now', paidNow);

  // What the card said is what is saved: the plan, and no payment.
  await save.click();
  await expect.poll(() => server.rows('membership').map((m) => [m.planName, m.priceP]), { timeout: 15_000 }).toEqual([['Silver', 150_000]]);
  await settle(page);
  expect(server.rows('payment')).toEqual([]);
});

// ---------------------------------------------------------------- R-1203: said paid by UPI, and money on an old plan

const REQ = '1a2b3c4d-0000-4000-8000-000000000001';

/** owner_plan_requests and owner_decide_plan_request (0182) for one renewal request. */
function renewalRequest(server, row) {
  const base = server.answer.bind(server);
  server.answer = (fn, args) => {
    if (fn === 'owner_plan_requests') return [{ ...row }];
    if (fn !== 'owner_decide_plan_request') return base(fn, args);
    const sold = server.rows('membership').find((m) => m.requestId === row.id);
    if (!sold) throw new Refusal('NOT_DONE');
    Object.assign(row, { status: 'approved', decidedAt: NOW.getTime() + 60_000, decidedBy: server.who(args.p_key).name, membershipId: sold.id, startsOn: sold.startsOn, endsOn: sold.endsOn });
    return { ...row };
  };
}

test('R-1203 proof: said paid by UPI, and money due on an older plan: both lines, the old money below', async ({ page }) => {
  const server = await openApp(page);
  await startOnlineGym(page);
  await addPlan(page, { name: 'Monthly', price: '1500' });
  await addMember(page, { name: ASHA, phone: '98290 11001' });
  await sell(page, { received: '500' });
  const asha = memberId(server, ASHA);
  // That plan was sold a month ago as "Starter" and has ended. ₹1,000 of it is still due.
  const ago = NOW.getTime() - 30 * 24 * HOUR;
  const [old] = server.rows('membership');
  otherDevice(server, `membership:${old.id}`, { planName: 'Starter', startsOn: '2026-09-16', endsOn: '2026-10-15', createdAt: ago, updatedAt: ago });
  renewalRequest(server, {
    id: REQ, kind: 'renew', from: null, to: null, planId: server.rows('plan')[0].id, planName: 'Monthly', status: 'pending', createdAt: NOW.getTime() - HOUR,
    decidedAt: null, rosterId: asha, memberName: ASHA, decidedBy: null, membershipId: null, startsOn: null, endsOn: null,
  });
  const money = {
    id: 'pr_proofsupi000000001', kind: 'renew', memberId: asha, ref: REQ, amountP: 150_000, label: 'Monthly', note: 'Renew Monthly', upiId: 'shaktigym@okhdfc', payee: 'Shakti Gym',
    provider: null, providerName: null, testMode: false, url: null, status: 'open', failed: false, paidP: 0, method: null, paymentId: null, paidAt: null, late: false,
    receiptNo: null, recorded: false, createdAt: '2026-10-17T04:00:00.000Z', expiresAt: null, said: true,
  };
  await page.context().route('**/api/switches', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ gymPages: false, joinPay: true, aiCharge: false }) }),
  );
  await page.route('**/api/pay/**', (route) => {
    const path = new URL(route.request().url()).pathname.replace('/api/pay/', '');
    const answers = {
      desk: { connectOn: true, testMode: false, canManage: true, providers: [], switches: { ready: true, app: true, web: true } },
      renews: { renews: [money] },
      joins: { joins: [] },
      paid: { paid: [], shopPaid: [] },
    };
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(answers[path] ?? { on: false, why: 'NOT_READY' }) });
  });
  await small(page);
  await go(page, '/');
  await page.reload();

  const row = page.locator(`[data-request-row="${REQ}"]`);
  const said = row.getByText('Said paid by UPI ₹1,500, check it', { exact: true });
  const oldDue = row.getByTestId('plan-request-old-due');
  const oldIsBelow = async () => {
    await expect(oldDue).toHaveText('They still owe ₹1,000 on Starter.');
    await see(oldDue);
    const [a, b] = [await said.boundingBox(), await oldDue.boundingBox()];
    expect(b.y, 'the old money stands below the UPI line').toBeGreaterThanOrEqual(a.y + a.height - 1);
  };
  await see(said, { timeout: 15_000 });
  await oldIsBelow();
  await shot(page, 'upi-and-old-due', oldDue);

  // Approved: the UPI sentence speaks of the new plan only, and the old money still stands below it.
  await row.getByTestId('plan-request-approve').click();
  await expect(row).toContainText('Check your bank or UPI app. If the money is there, tap Save payment.', { timeout: 15_000 });
  await oldIsBelow();
  await expect(row).not.toContainText('nothing to collect');
  await shot(page, 'upi-and-old-due-approved', oldDue);
});

// ---------------------------------------------------------------- R-1200: alerts, and a changed number

/** owner_*_web_push (0076, 0197) on the pretend server: address -> the sign-in key that has it. */
function pretendPush(server) {
  const push = { devices: new Map(), clears: 0 };
  const base = server.answer.bind(server);
  server.answer = (fn, args) => {
    if (fn === 'staff_sign_out') for (const [end, key] of [...push.devices]) if (key === args.p_key) push.devices.delete(end);
    if (!WEB_PUSH_FNS.includes(fn)) return base(fn, args);
    server.calls.push(fn);
    const person = server.anyone(args.p_key);
    if (fn === 'owner_alert_settings') {
      const mine = [...push.devices.values()].filter((key) => key === args.p_key).length;
      return { ok: true, mode: 'daily', minute: 660, weekday: 1, canEdit: person.role === 'owner', devices: push.devices.size, mine };
    }
    if (fn === 'owner_save_web_push') {
      push.devices.set(args.p_endpoint, args.p_key);
      return { ok: true, on: true };
    }
    if (fn === 'owner_clear_web_push') {
      push.clears += 1;
      push.devices.delete(args.p_endpoint);
      return { ok: true, on: false, removed: 1 };
    }
    if (fn === 'owner_web_push_on') return { ok: true, on: push.devices.get(args.p_endpoint) === args.p_key };
    throw new Error(`unexpected ${fn}`);
  };
  return push;
}

/** A browser that can get pushes (as in desk-alerts-reach-someone.spec.mjs); the address stays in its storage. */
async function pushBrowser(page) {
  await page.route('**/api/push/web-key', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ key: 'B'.repeat(86) + 'A' }) }),
  );
  await page.addInitScript(() => {
    class FakeNotification {
      static get permission() {
        return localStorage.getItem('e2e.notifyPermission') || 'default';
      }
      static requestPermission() {
        localStorage.setItem('e2e.notifyPermission', 'granted');
        return Promise.resolve('granted');
      }
      close() {}
    }
    window.Notification = FakeNotification;
    if (!('PushManager' in window)) window.PushManager = function PushManager() {};
    const endpoint = 'https://fcm.googleapis.com/fcm/send/e2e-device-1';
    const sub = {
      endpoint,
      toJSON: () => ({ endpoint, keys: { p256dh: 'B'.repeat(87), auth: 'A'.repeat(22) } }),
      unsubscribe: async () => {
        localStorage.removeItem('e2e.subscribed');
        return true;
      },
    };
    const pushManager = {
      getSubscription: async () => (localStorage.getItem('e2e.subscribed') ? sub : null),
      subscribe: async () => {
        localStorage.setItem('e2e.subscribed', '1');
        return sub;
      },
    };
    const reg = { pushManager };
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: { getRegistration: async () => reg, ready: Promise.resolve(reg), register: async () => reg, addEventListener: () => {}, removeEventListener: () => {}, controller: null },
    });
  });
}

test('R-1200 proof: a payment waits, so the sign-out is refused, and the alerts of this device stay on', async ({ page }) => {
  await pushBrowser(page);
  const server = await openApp(page);
  const push = pretendPush(server);
  await startOnlineGym(page);
  await addPlan(page, { name: 'Monthly', price: '5000' });
  await addMember(page, { name: ASHA, phone: '98290 11001' });
  await sell(page, { received: '1000' });
  // This device's own receipt series must be on the server before the internet goes.
  await expect.poll(() => server.records.has('enquiry:deskseries-1'), { timeout: 20_000 }).toBe(true);
  await small(page);
  await go(page, '/settings');
  const device = main(page).getByTestId('alerts-device');
  await expect(device).toContainText('Alerts are off for this device.', { timeout: 15_000 });
  await device.getByRole('button', { name: 'Turn on alerts on this device' }).click();
  await expect(device).toContainText('Alerts are on for this device.');
  const alerts = async () => ({
    ...(await page.evaluate(() => {
      const { key, gym, endpoint } = JSON.parse(localStorage.getItem('mu.push.on') ?? '{}');
      return { marker: { key, gym, endpoint }, address: localStorage.getItem('e2e.subscribed') };
    })),
    server: [...push.devices],
  });
  const before = await alerts();
  expect(before).toMatchObject({ marker: { gym: 'g-online' }, address: '1' });
  expect(before.server.map(([endpoint]) => endpoint)).toEqual([before.marker.endpoint]);

  server.disconnect();
  await wait(page, 16_000); // the panel's own look every 15 seconds finds no internet
  await see(page.getByRole('status').filter({ hasText: 'Offline: ' }), { timeout: 15_000 });
  await openMember(page, ASHA);
  await page.getByRole('button', { name: 'Collect payment' }).tap();
  const collect = sheet(page, 'Collect payment');
  await collect.getByLabel('Amount received').fill('2000');
  await collect.getByRole('button', { name: 'Save payment' }).tap();
  await expect(collect).toBeHidden({ timeout: 15_000 });

  // The internet is back, but the server takes no saves for now: the payment keeps waiting (as in offline3 J34c).
  server.hqStatus = 'suspended';
  server.reconnect();
  await see(page.getByText('Internet is back. Sending 1 saved on this device'), { timeout: 25_000 });
  await go(page, '/settings/people');
  const signOut = page.getByRole('button', { name: 'Sign out of this device' });
  await see(signOut, { timeout: 15_000 });
  await signOut.click();
  const out = sheet(page, 'Sign out of this device?');
  await expect(out).toContainText('1 saved on this device is still waiting to send.');
  await expect(out.getByRole('button', { name: 'Sign out', exact: true })).toBeDisabled();
  await shot(page, 'sign-out-refused', out.getByRole('button', { name: 'Cancel' }));
  await out.getByRole('button', { name: 'Cancel' }).click();
  await page.evaluate(() => void document.dispatchEvent(new Event('visibilitychange'))); // the page looks at its address again
  await settle(page);

  expect(server.rows('payment')).toHaveLength(1);
  expect(server.calls).not.toContain('staff_sign_out');
  expect(push.clears).toBe(0);
  expect(await alerts()).toEqual(before);
  await go(page, '/settings');
  await expect(device).toContainText('Alerts are on for this device.', { timeout: 15_000 });
});

test('R-1200 proof: an app member with no verified number: Edit member has no line, and the new number is saved', async ({ page }) => {
  const server = await openApp(page);
  await startOnlineGym(page);
  await addMember(page, { name: ASHA, phone: '98290 11111' });
  server.appMembers = [{ member_id: 'app-asha', name: ASHA, phone: null, joined_at: '2026-10-01T10:00:00Z', last_seen: '2026-10-16T10:00:00Z', orders: 0, spent_p: 0 }];
  await small(page);
  await page.reload();
  await openMember(page, ASHA);
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  const edit = sheet(page, 'Edit member');
  await see(edit);
  const before = times(server, 'owner_app_members');
  await edit.getByLabel('Mobile number').fill('98290 55555');
  await expect.poll(() => times(server, 'owner_app_members')).toBeGreaterThan(before); // the app list was read for the line
  await settle(page);
  await expect(page.getByTestId('number-app-stops')).toHaveCount(0);
  await expect(edit).not.toContainText('uses the MettleUp app with the old number');
  await shot(page, 'no-verified-number', edit.getByLabel('Mobile number'));
  await edit.getByRole('button', { name: 'Save changes' }).click();
  await expect(edit).toBeHidden();
  await expect.poll(() => server.rows('member')[0].phone).toBe('+919829055555');
});

// ---------------------------------------------------------------- R-1199: who opened WhatsApp

const mark = (scope) => scope.getByTestId('messaged-mark');
const HERS = '919876543201';
/** Asha's row on Today: the box around her "Message" link. */
const herRow = (page) => main(page).locator(`a[href="https://wa.me/${HERS}"]`).locator('xpath=..');

/** desk_mark_message and desk_message_marks (0196) on the pretend server. `refuse`: the server's no to a new line. */
function marksOn(server) {
  const st = { list: [], tries: 0, reads: 0, refuse: null };
  const base = server.answer.bind(server);
  server.answer = (fn, args) => {
    if (fn === 'desk_message_marks') {
      st.reads += 1;
      server.who(args.p_key);
      return st.list.map((m) => ({ ...m }));
    }
    if (fn !== 'desk_mark_message') return base(fn, args);
    st.tries += 1;
    if (st.refuse) throw new Refusal(st.refuse);
    st.list.push({ memberId: args.p_member, kind: args.p_kind, at: NOW.getTime() - args.p_ago_s * 1000, byName: server.who(args.p_key).name });
    return { ok: true };
  };
  return st;
}

/** Tap a link that opens WhatsApp (never the real one: its address answers with an empty page); gives the address. */
async function opensWhatsApp(page, link) {
  await see(link);
  const popup = page.context().waitForEvent('page');
  await link.click();
  const w = await popup;
  await w.waitForURL(/^https:\/\/wa\.me\//);
  const url = w.url();
  await w.close();
  return url;
}

/**
 * Asha stopped coming 23 days ago, so she stands on Today; her paid plan ends in 12 days. Dev, Kabir and Meera have a
 * plan that ends in 5 days (as in member-told-right.spec.mjs).
 */
async function talkGym(page) {
  await page.context().route(/^https:\/\/wa\.me\//, (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<p>WhatsApp</p>' }));
  const server = await openApp(page);
  const marks = marksOn(server);
  await startOnlineGym(page);
  await addPlan(page, { name: 'Monthly', price: '1500' });
  await addMember(page, { name: ASHA, phone: '98765 43201' });
  await sell(page, { received: '1500' });
  await expect.poll(() => server.records.has('enquiry:deskseries-1'), { timeout: 20_000 }).toBe(true);
  const [asha] = server.rows('member');
  const [plan] = server.rows('membership');
  const [money] = server.rows('payment');
  const has = (id, fullName, phone, endsOn, n) => {
    put(server, 'member', id, { ...asha, fullName, phone, joinedOn: '2026-08-01' });
    put(server, 'membership', n ? `plan-${id}` : plan.id, { ...plan, memberId: id, requestId: null, startsOn: '2026-09-15', endsOn, dueOn: null });
    put(server, 'payment', n ? `paid-${id}` : money.id, { ...money, memberId: id, membershipId: n ? `plan-${id}` : plan.id, requestId: null, ...(n ? { receiptNo: `2026-27/010${n}` } : {}) });
  };
  has(asha.id, ASHA, `+${HERS}`, '2026-10-29', 0);
  has('dev', 'Dev Mehta', '+919876543203', '2026-10-22', 2);
  has('kabir', 'Kabir Singh', '+919876543204', '2026-10-22', 3);
  has('meera', 'Meera Shah', '+919876543205', '2026-10-22', 4);
  for (const day of [20, 21, 22, 23, 24]) {
    const on = `2026-09-${day}`;
    put(server, 'visit', `v-asha-${day}`, { gymId: asha.gymId, memberId: asha.id, visitedOn: on, checkedInAt: Date.parse(`${on}T07:00:00+05:30`), source: 'desk' });
  }
  await small(page);
  return { server, marks, asha: asha.id };
}

/** Today, read fresh, with Asha on it and the lines read. */
async function today(page, marks) {
  const n = marks.reads;
  await go(page, '/');
  await page.reload();
  await see(herRow(page), { timeout: 15_000 });
  await expect.poll(() => marks.reads, { timeout: 15_000 }).toBeGreaterThan(n);
  await settle(page);
}

test('R-1199 proof: Members, WhatsApp to a list one by one: who already opened WhatsApp, and the newest line wins', async ({ page }) => {
  const { marks } = await talkGym(page);
  // Two people opened WhatsApp for each of the three: Meena at 9:00 am, Sunita at 9:30 am. The newest is not the last one.
  for (const id of ['dev', 'kabir', 'meera']) {
    marks.list.push({ memberId: id, kind: 'ending', at: NOW.getTime() - HOUR / 2, byName: DESK.name });
    marks.list.push({ memberId: id, kind: 'ending', at: NOW.getTime() - HOUR, byName: 'Meena Joshi' });
  }
  await go(page, '/members');
  await page.reload();
  const chip = main(page).getByRole('button', { name: /^Expiring/ });
  await see(chip, { timeout: 15_000 });
  await chip.click();
  await page.getByRole('button', { name: 'WhatsApp all 3, one by one' }).click();
  const list = page.getByRole('dialog', { name: /^Plan ending/ });
  const sunita = `${DESK.name} opened WhatsApp with “Plan ending” (today, 9:30 am)`;
  await see(list.getByText(/^1 of 3: /));
  await expect(mark(list)).toHaveText([sunita]);
  await shot(page, 'members-one-by-one', mark(list));

  // This desk opens it too: its line is the newest one now. The next member still has Sunita's.
  await opensWhatsApp(page, list.getByRole('link', { name: 'Send on WhatsApp' }));
  await expect(mark(list)).toHaveText([/^Ramesh Sharma opened WhatsApp with “Plan ending” \(today, 10:\d\d am\)$/]);
  await expect.poll(() => marks.tries).toBe(1);
  await list.getByRole('button', { name: 'Next', exact: true }).click();
  await see(list.getByText(/^2 of 3: /));
  await expect(mark(list)).toHaveText([sunita]);
});

test('R-1199 proof: another desk opened WhatsApp: the top bar’s Refresh shows the line at once', async ({ page }) => {
  const { marks, asha } = await talkGym(page);
  await today(page, marks);
  await wait(page, 11_000); // two readings are never closer than 10 seconds
  await settle(page);
  marks.list.push({ memberId: asha, kind: 'ending', at: NOW.getTime(), byName: DESK.name });
  await expect(mark(page)).toHaveCount(0);
  const n = marks.reads;
  await page.getByTestId('panel-refresh').getByRole('button').click();
  await expect.poll(() => marks.reads).toBe(n + 1);
  await expect(mark(herRow(page))).toHaveText(`${DESK.name} opened WhatsApp with “Plan ending” (today, 10:00 am)`);
  await shot(page, 'line-after-refresh', mark(herRow(page)));
});

test('R-1199 proof: the server refuses the line: no error on the screen, and WhatsApp opens', async ({ page }) => {
  const { marks } = await talkGym(page);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await today(page, marks);
  marks.refuse = 'INVALID';
  expect(await opensWhatsApp(page, herRow(page).getByRole('link', { name: 'Message', exact: true }))).toContain(HERS);
  await expect.poll(() => marks.tries).toBe(1);
  await settle(page);
  expect(marks.list).toEqual([]);
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(main(page)).not.toContainText('INVALID');
  // The line stays on this device, where WhatsApp was opened.
  await expect(mark(herRow(page))).toHaveText(/^Ramesh Sharma opened WhatsApp \(today, 10:\d\d am\)$/);
  expect(errors).toEqual([]);
  await shot(page, 'line-refused', herRow(page));
});

// ---------------------------------------------------------------- R-1205: automatic reminders and diet plans

test('R-1205 proof: the birthday switch is turned off and saved: Today asks for both birthday messages, with no reload', async ({ page }) => {
  const day = '2027-02-10';
  const server = await openApp(page, { time: new Date(`${day}T10:00:00+05:30`) });
  aiWallet(server);
  server.reminderServer = true;
  server.autoReminders = { settings: { birthday: { on: true } }, updatedAt: `${day}T04:00:00.000Z`, updatedByName: 'Owner' };
  // Asha gets the automatic wish in the app; Ravi has no verified number there, so he gets none.
  const app = { joined_at: '2027-01-05T10:00:00Z', last_seen: '2027-02-09T10:00:00Z', orders: 0, spent_p: 0 };
  server.appMembers = [{ member_id: 'app-asha', name: 'Asha', phone: '+919829011111', ...app }, { member_id: 'app-ravi', name: 'Ravi', phone: null, ...app }];
  await startOnlineGym(page);
  await addPlan(page, { name: 'Yearly', price: '12000', months: '12' });
  for (const [name, phone] of [[ASHA, '98290 11111'], ['Ravi Kumar', '98290 22222']]) {
    await addMember(page, { name, phone });
    await sell(page, { received: '12000' });
  }
  await expect.poll(() => server.rows('payment').length, { timeout: 15_000 }).toBe(2);
  otherDevice(server, `member:${memberId(server, ASHA)}`, { dateOfBirth: '1994-02-10' });
  otherDevice(server, `member:${memberId(server, 'Ravi Kumar')}`, { dateOfBirth: '1990-02-10' });
  await small(page);
  await go(page, '/');
  await page.reload();
  await expect(main(page)).toContainText('1 member gets no automatic birthday wish today', { timeout: 15_000 });

  await page.evaluate(() => {
    window.__sameLoad = true;
  });
  await go(page, '/messages/reminders');
  const birthday = page.getByRole('group', { name: 'Birthday wish', exact: true }).getByRole('switch');
  await see(birthday, { timeout: 15_000 });
  await expect(birthday).toBeChecked();
  await birthday.click();
  await page.getByRole('button', { name: 'Save changes' }).click();
  await see(page.getByText("Saved. Members' phones pick this up the next time they open MettleUp."));
  expect(server.autoReminders.settings.birthday).toEqual({ on: false });

  await go(page, '/');
  await expect(main(page)).toContainText('2 birthdays today', { timeout: 15_000 });
  await expect(main(page)).not.toContainText('automatic birthday wish');
  expect(await page.evaluate(() => window.__sameLoad), 'the page was not loaded again').toBe(true);
  await shot(page, 'birthday-off', main(page).getByText(/2 birthdays today/));
});

test('R-1205 proof: a diet plan, "Send" and "Stop sending": a second tap while the first one works sends nothing more', async ({ page }) => {
  const server = await openApp(page);
  server.bodyServer = true;
  await startOnlineGym(page);
  await addMember(page, { name: ASHA, phone: '98290 11111' });
  const asha = memberId(server, ASHA);
  server.diets.push({
    id: '00000000-0000-4000-9000-000000000901', title: 'Fat loss veg', goal: null, kcal: 1600, proteinG: 85, meals: [{ name: 'Breakfast', time: '8:30 am', items: ['1 bowl curd (150 g)'] }],
    notes: null, assign: { memberIds: [], planIds: [] }, withdrawn: false, byName: null, createdAt: NOW.getTime(), updatedAt: NOW.getTime(),
  });
  await small(page);
  await page.reload();
  const diet = main(page).getByRole('region', { name: 'Diet plan', exact: true });
  const open = diet.getByRole('button', { name: 'Send a diet plan' });
  await see(open, { timeout: 15_000 });

  const sending = await hold(page, 'owner_save_diet_plan');
  await open.click();
  const send = sheet(page, `Send a diet plan to ${ASHA}`).getByRole('button', { name: `Send Fat loss veg to ${ASHA}` });
  await see(send);
  await send.click();
  await expect.poll(sending.asked).toBe(1);
  await expect(send).toBeDisabled();
  await send.click({ force: true }); // the finger comes down again on the same place
  await shot(page, 'diet-sending', send);
  sending.letGo();
  await expect.poll(() => server.diets[0].assign.memberIds).toEqual([asha]);
  await expect(sheet(page, `Send a diet plan to ${ASHA}`)).toBeHidden();
  await settle(page);
  expect(sending.asked()).toBe(1);

  const stopping = await hold(page, 'owner_save_diet_plan');
  const stop = diet.getByTestId('r1205-stop-diet');
  await see(stop);
  await stop.click();
  await expect.poll(stopping.asked).toBe(1);
  await expect(stop).toBeDisabled();
  await stop.click({ force: true });
  stopping.letGo();
  await expect.poll(() => server.diets[0].assign.memberIds).toEqual([]);
  await expect(diet).toContainText('No diet plan sent yet.');
  await settle(page);
  expect(stopping.asked()).toBe(1);
});

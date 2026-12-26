// R-1200 (openspec desk-alerts-reach-someone): the gym's alerts reach somebody, on the real screens of the gym panel,
// against the pretend gym server and a pretend push. The parts:
//  - "Turn off on this device" also keeps the open page quiet, for the person who tapped it;
//  - nothing new starts while a sign-out waits for the server;
//  - Today says when no phone or computer of the gym gets alerts (0197), and what this device can do about it;
//  - two branches: this device may already get the alerts of the other one;
//  - "Edit member" says when a new number stops the plan in the member's app.
// Made-up people only. Pictures go to e2e/.results/uat/desk-alerts-*.png (CI keeps them as "dashboard-uat-pictures").
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { BranchNetwork } from './branchNet.mjs';
import {
  DESK,
  NOW,
  SIGN_IN_CODE,
  WEB_PUSH_FNS,
  addDeskPerson,
  addMember,
  addPlan,
  fixClock,
  installAlertInbox,
  open,
  openApp,
  openMember,
  see,
  sell,
  settle,
  sheet,
  signIn,
  startOnlineGym,
  wait,
} from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
test.describe.configure({ timeout: 180_000 });

const SIZE = { phone: { width: 360, height: 800 }, computer: { width: 1280, height: 900 } };
const LOOKS = ['phone-dark', 'phone-light', 'computer-dark', 'computer-light'];
const GYM = 'g-online'; // the first gym of the pretend server
const BRANCH2 = 'Vaishali';

const N1 = 'No phone or computer of your gym gets alerts now. You will see a new question or request only when you open the admin app.';
const N9 = 'This device gets the alerts of your other gym or branch. Turn on alerts on another phone or computer for this gym.';
const N10 = 'While the admin app is open, this device still makes a sound for new alerts.';
const ON = 'Alerts are on for this device.';
const ON_NOW = 'This device now gets the alerts of your gym.'; // on Today, when nothing else waits
const OFF = 'Alerts are off for this device.';
const TURN_ON = 'Turn on alerts on this device';
const TURN_OFF = 'Turn off on this device';
const FAILED = 'Alerts could not be turned on. Check the internet and try again.';
const BLOCKED = 'Alerts are blocked in this browser. Allow notifications for this site in the browser settings, then come back here.';
const IPHONE = 'On an iPhone or iPad, first add the admin app to your Home Screen (Share, then Add to Home Screen). Open it from there and turn alerts on.';
const NO_SUPPORT = 'This browser cannot show alerts when the admin app is closed. Use Chrome, Edge or Firefox.';

const main = (page) => page.getByRole('main');
const nobody = (page) => page.getByTestId('needs-nobody-told');
const device = (page) => main(page).getByTestId('alerts-device');
const today = (page) => see(page.getByRole('heading', { name: 'Today', exact: true }), { timeout: 15_000 });

/** On a phone nothing may be wider than the screen. `box` is brought into view first. */
async function shot(page, box, name) {
  if (name.startsWith('phone-')) {
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `${name}: no sideways scroll`).toBeLessThanOrEqual(page.viewportSize().width);
  }
  await box.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.screenshot({ path: `${DIR}/desk-alerts-${name}.png`, animations: 'disabled' });
}

async function goTo(page, hash) {
  await page.evaluate((h) => {
    window.location.hash = h;
  }, hash);
}

/** The panel at `at`, loaded new, in the size and colours of `look` ("phone-dark"). */
async function fresh(page, look, at) {
  const [size, mode] = look.split('-');
  await page.setViewportSize(SIZE[size]);
  await page.evaluate((m) => localStorage.setItem('forgeai.theme.v1', m), mode);
  await goTo(page, at);
  await page.reload();
}

const stored = (page, name) => page.evaluate((n) => localStorage.getItem(n), name);
const forget = (page, name) => page.evaluate((n) => localStorage.removeItem(n), name);
const subscribed = async (page) => Number((await stored(page, 'e2e.subscribes')) ?? 0);
const markerGym = async (page) => JSON.parse((await stored(page, 'mu.push.on')) ?? 'null')?.gym ?? null;
/** The tags of the notices the open page made since it was loaded. */
const rung = (page) => page.evaluate(() => window.__notes.map((n) => n.tag));
/** The page comes to the front again. */
const front = (page) => page.evaluate(() => void document.dispatchEvent(new Event('visibilitychange')));

/**
 * 0076 and 0197 on the pretend server: one list of push addresses for all gyms, each kept for one sign-in key of one
 * gym. `others`: gym id -> devices of other people. `oldServer`: a server before 0197 (no `devices` in the answer).
 */
function pretendPush() {
  const push = { devices: new Map(), saves: [], clears: [], others: new Map(), failSave: false, oldServer: false };
  push.install = (server) => {
    const base = server.answer.bind(server);
    server.answer = (fn, args) => {
      // A device that signs out gets nothing any more (0076).
      if (fn === 'staff_sign_out') for (const [end, d] of [...push.devices]) if (d.key === args.p_key) push.devices.delete(end);
      if (!WEB_PUSH_FNS.includes(fn)) return base(fn, args);
      server.calls.push(fn);
      server.log.push({ fn, args });
      const person = server.anyone(args.p_key);
      const gym = server.gym.gymId;
      const here = [...push.devices.values()].filter((d) => d.gym === gym);
      switch (fn) {
        case 'owner_alert_settings':
          return {
            ok: true, mode: 'daily', minute: 660, weekday: 1, canEdit: person.role === 'owner',
            ...(push.oldServer ? {} : { devices: here.length + (push.others.get(gym) ?? 0), mine: here.filter((d) => d.key === args.p_key).length }),
          };
        case 'owner_save_web_push':
          push.saves.push(args);
          if (push.failSave) throw new Error('the gym server is busy');
          push.devices.set(args.p_endpoint, { key: args.p_key, gym });
          return { ok: true, on: true };
        case 'owner_clear_web_push':
          push.clears.push(args);
          push.devices.delete(args.p_endpoint);
          return { ok: true, on: false, removed: 1 };
        case 'owner_web_push_on':
          return { ok: true, on: push.devices.get(args.p_endpoint)?.key === args.p_key };
        default:
          throw new Error(`unexpected ${fn}`);
      }
    };
  };
  return push;
}

/**
 * A browser that can get pushes (as in test-alert-uat.spec.mjs). The permission and the address stay in the browser's
 * storage, so a reload and a second tab see them; each new address counts (e2e.subscribes). window.__notes has each
 * notice of the open page. window.__nobodySeen: the line N1 was on the page, even for a moment; window.__bothSeen: N1
 * stood together with "This device now gets the alerts of your gym."
 */
async function pushBrowser(page) {
  await page.route('**/api/push/web-key', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ key: 'B'.repeat(86) + 'A' }) }),
  );
  await page.addInitScript((on) => {
    window.__notes = [];
    window.__nobodySeen = false;
    window.__bothSeen = false;
    new MutationObserver(() => {
      if (!document.querySelector('[data-testid="needs-nobody-told"]')) return;
      window.__nobodySeen = true;
      if (document.body.textContent.includes(on)) window.__bothSeen = true;
    }).observe(document, { childList: true, subtree: true, characterData: true });
    class FakeNotification {
      static get permission() {
        return localStorage.getItem('e2e.notifyPermission') || 'default';
      }
      static requestPermission() {
        if (FakeNotification.permission === 'default') localStorage.setItem('e2e.notifyPermission', 'granted');
        return Promise.resolve(FakeNotification.permission);
      }
      constructor(title, opts = {}) {
        window.__notes.push({ title, tag: opts.tag });
      }
      close() {}
    }
    window.Notification = FakeNotification;
    if (!('PushManager' in window)) window.PushManager = function PushManager() {};
    const sub = (n) => {
      const endpoint = `https://fcm.googleapis.com/fcm/send/e2e-device-${n}`;
      return {
        endpoint,
        toJSON: () => ({ endpoint, keys: { p256dh: 'B'.repeat(87), auth: 'A'.repeat(22) } }),
        unsubscribe: async () => {
          localStorage.removeItem('e2e.subscribed');
          return true;
        },
      };
    };
    const now = () => localStorage.getItem('e2e.subscribed');
    const pushManager = {
      getSubscription: async () => (now() ? sub(now()) : null),
      subscribe: async () => {
        if (!now()) {
          const n = String(Number(localStorage.getItem('e2e.subscribes') || 0) + 1);
          localStorage.setItem('e2e.subscribes', n);
          localStorage.setItem('e2e.subscribed', n);
        }
        return sub(now());
      },
    };
    const reg = { pushManager };
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: { getRegistration: async () => reg, ready: Promise.resolve(reg), register: async () => reg, addEventListener: () => {}, removeEventListener: () => {}, controller: null },
    });
  }, ON_NOW);
}

/** The server's answers to `fn` wait until `letGo()`, on every tab of this browser. `asked()`: how many calls came. */
async function hold(page, fn) {
  let letGo;
  const gate = new Promise((done) => {
    letGo = done;
  });
  let n = 0;
  await page.context().route(new RegExp(`/rest/v1/rpc/${fn}(\\?|$)`), async (route) => {
    n += 1;
    await gate;
    await route.fallback();
  });
  return { asked: () => n, letGo: () => letGo() };
}

/** An online gym on a server with the push and the bell list, the owner on Today. */
async function onlineGym(page) {
  await pushBrowser(page);
  const server = await openApp(page);
  const box = installAlertInbox(server);
  box.on = true;
  const push = pretendPush();
  push.install(server);
  await startOnlineGym(page);
  return { server, box, push };
}

const times = (server, fn) => server.log.filter((c) => c.fn === fn).length;

/**
 * The count of devices was read after the first check of this sign-in, and the page is quiet. One reading is enough: when
 * the first check ends before the page listens, the first reading is already the right one; else a second comes at once.
 */
async function countRead(page, server, before) {
  await expect.poll(() => times(server, 'owner_alert_settings') - before, { timeout: 15_000 }).toBeGreaterThanOrEqual(1);
  await settle(page);
}

async function turnOnInSettings(page) {
  await goTo(page, '/settings');
  await expect(device(page)).toContainText(OFF, { timeout: 15_000 });
  await device(page).getByRole('button', { name: TURN_ON }).click();
  await expect(device(page)).toContainText(ON);
}

async function turnOffInSettings(page) {
  await device(page).getByRole('button', { name: TURN_OFF }).click();
  await expect(device(page)).toContainText(OFF);
  await expect(device(page)).not.toContainText(N10);
}

/** Alerts are off already and only the open page rings: the button then says what it stops. */
async function stopSoundInSettings(page) {
  await device(page).getByTestId('alerts-quiet-page').click();
  await expect(device(page)).toContainText(OFF);
  await expect(device(page)).not.toContainText(N10);
}

/** Staff & sign-in -> "Sign out of this device" -> "Sign out". Does not wait for the answer. */
async function tapSignOut(page) {
  await goTo(page, '/settings/people');
  const b = page.getByRole('button', { name: 'Sign out of this device' });
  await see(b, { timeout: 15_000 });
  await b.click();
  await sheet(page, 'Sign out of this device?').getByRole('button', { name: 'Sign out', exact: true }).click();
}
const signedOut = (page) => see(page.getByLabel('PIN (6 digits)'), { timeout: 15_000 });

const question = (id) => ({ id, kind: 'member_question', line: 'Ravi sent your gym a question. Open Member messages to reply.', route: '/member-messages', at: NOW.getTime() });
const complaint = (id) => ({ id, kind: 'member_complaint', line: 'Ravi sent your gym a complaint. Open Member messages to read it.', route: '/member-messages', urgent: true, at: NOW.getTime() });

/** Alerts that are new for the open page: the first list was read before, and the next look finds them. */
async function comesIn(page, server, box, alert) {
  await expect.poll(() => times(server, 'owner_alert_list'), { timeout: 15_000 }).toBeGreaterThan(0);
  await settle(page);
  const before = times(server, 'owner_alert_list');
  box.list.push(alert);
  await wait(page, 61_000);
  await expect.poll(() => times(server, 'owner_alert_list'), { timeout: 15_000 }).toBeGreaterThan(before);
  await settle(page);
}

async function bellNumber(page) {
  const label = await page.getByRole('button', { name: /^Notifications/ }).getAttribute('aria-label');
  return Number(/, (\d+) waiting/.exec(label ?? '')?.[1] ?? 0);
}

// ---------------------------------------------------------------- "Turn off on this device"

test.describe('turn off on this device', () => {
  test('turned off, then the next person signs in: alerts stay off, and the open page makes a sound for that person', async ({ page }) => {
    const { server, box, push } = await onlineGym(page);
    await addDeskPerson(page);
    await turnOnInSettings(page);
    await turnOffInSettings(page);
    expect(push.devices.size).toBe(0);
    await tapSignOut(page);
    await signedOut(page);
    const saves = push.saves.length;
    const addresses = await subscribed(page);

    await signIn(page, DESK.phone);
    await comesIn(page, server, box, question('q-next'));
    expect(await rung(page)).toEqual(['mettleup-alert-q-next']);
    expect(push.saves, 'nothing started by itself').toHaveLength(saves);
    expect(await subscribed(page)).toBe(addresses);

    // Settings says both: alerts are off, and the open page still rings.
    await goTo(page, '/settings');
    await expect(device(page)).toContainText(OFF, { timeout: 15_000 });
    await expect(device(page)).toContainText(N10);
    await see(device(page).getByTestId('alerts-quiet-page'));
  });

  test('the next person is of another gym: alerts are off for them', async ({ page }) => {
    const { net, push } = await branchGym(page);
    await turnOnInSettings(page);
    await tapSignOut(page);
    await signedOut(page);
    expect(push.devices.size).toBe(0);
    const saves = push.saves.length;
    const addresses = await subscribed(page);

    const other = net.newServer({ gymId: 'g-other', joinCode: 'QA0009', name: 'Iron House', prefix: null });
    other.version = 1;
    other.records.set('gym:gym', { k: 'gym', id: 'gym', d: { name: 'Iron House', phone: null, address: null, gstin: null, receiptPrefix: null }, x: false, ver: 1 });
    other.addPerson({ name: 'Meera Shah', phone: '9829066666', role: 'staff', code: SIGN_IN_CODE });
    net.servers.push(other);
    await signIn(page, '98290 66666');
    await goTo(page, '/settings');
    await expect(device(page)).toContainText(OFF, { timeout: 15_000 });
    await settle(page);
    expect(push.saves).toHaveLength(saves);
    expect(push.devices.size).toBe(0);
    expect(await subscribed(page)).toBe(addresses);
    expect(await markerGym(page)).toBeNull();
    // The first gym's wish is kept for its own people.
    expect(JSON.parse(await stored(page, 'mu.push.device'))).toEqual([GYM]);
  });

  for (const look of ['phone-dark', 'computer-light']) {
    test(`off while the admin app is open: a complaint makes no notice, and the bell counts it (${look})`, async ({ page }) => {
      const { server, box } = await onlineGym(page);
      await fresh(page, look, '/settings');
      await turnOnInSettings(page);
      await turnOffInSettings(page);
      await goTo(page, '/');
      await today(page);
      const before = await bellNumber(page);
      await comesIn(page, server, box, complaint('c-quiet'));
      await expect.poll(() => bellNumber(page)).toBe(before + 1);
      expect(await rung(page)).toEqual([]);

      // On again: the next one makes its notice, and the quiet one never does.
      await turnOnInSettings(page);
      await comesIn(page, server, box, complaint('c-loud'));
      await expect.poll(() => rung(page)).toEqual(['mettleup-alert-c-loud']);
    });
  }

  test('a sign-out waits for the server, and the page comes to the front, with a second tab open: nothing new starts', async ({ page }) => {
    const { push } = await onlineGym(page);
    await turnOnInSettings(page);
    const tab = await page.context().newPage();
    await pushBrowser(tab);
    await fixClock(tab, NOW);
    await tab.goto('./');
    await today(tab);
    await settle(tab);
    const saves = push.saves.length;
    const addresses = await subscribed(page);

    const answer = await hold(page, 'staff_sign_out');
    await tapSignOut(page);
    await expect.poll(answer.asked).toBe(1);
    await front(page);
    await front(tab);
    await page.waitForTimeout(700);
    expect(push.saves).toHaveLength(saves);
    expect(await subscribed(page)).toBe(addresses);
    expect(await stored(page, 'mu.push.device'), 'nothing is remembered before the sign-in is gone').toBeNull();

    answer.letGo();
    await signedOut(page);
    await signedOut(tab);
    expect(JSON.parse(await stored(page, 'mu.push.device'))).toEqual([GYM]);
    expect(await markerGym(page)).toBeNull();
    await front(page);
    await front(tab);
    await page.waitForTimeout(700);
    expect(push.saves).toHaveLength(saves);
    expect(await subscribed(page)).toBe(addresses);
  });
});

// ---------------------------------------------------------------- R-1315: the next person on a shared computer

const N3 = 'Alerts start again on this device when somebody from your gym signs in here.';

test.describe('the next person on a shared computer', () => {
  for (const look of ['phone-dark', 'computer-light']) {
    test(`alerts start again, the question says so, and Today never says that nobody gets them (${look})`, async ({ page }) => {
      const { push } = await onlineGym(page);
      await addDeskPerson(page);
      await turnOnInSettings(page);
      const first = [...push.devices.values()][0].key;
      await fresh(page, look, '/settings/people');
      const b = page.getByRole('button', { name: 'Sign out of this device' });
      await see(b, { timeout: 15_000 });
      await b.click();
      const s = sheet(page, 'Sign out of this device?');
      await see(s.getByText(N3, { exact: true }));
      await shot(page, s.getByText(N3, { exact: true }), `${look}-starts-again`);
      await s.getByRole('button', { name: 'Sign out', exact: true }).click();
      await signedOut(page);
      expect(push.devices.size, 'signed out: this device gets nothing').toBe(0);

      await page.evaluate(() => { window.__nobodySeen = false; });
      await signIn(page, DESK.phone);
      await today(page);
      await expect.poll(() => push.devices.size, { timeout: 15_000 }).toBe(1);
      const next = [...push.devices.values()][0];
      expect(next.gym).toBe(GYM);
      expect(next.key, 'they are for the next person').not.toBe(first);
      await settle(page);
      await expect(nobody(page)).toHaveCount(0);
      expect(await page.evaluate(() => window.__nobodySeen)).toBe(false);
      await goTo(page, '/settings');
      await expect(device(page)).toContainText(ON, { timeout: 15_000 });
      await shot(page, device(page), `${look}-next-person-on`);

      // This person can turn them off, and then they stay off here for everybody of the gym.
      await turnOffInSettings(page);
      expect(push.devices.size).toBe(0);
      await page.reload();
      await expect(device(page)).toContainText(OFF, { timeout: 15_000 });
      await settle(page);
      expect(push.devices.size).toBe(0);
    });
  }

  test('alerts are not on for this device: the sign-out question does not promise them', async ({ page }) => {
    await onlineGym(page);
    await goTo(page, '/settings/people');
    const b = page.getByRole('button', { name: 'Sign out of this device' });
    await see(b, { timeout: 15_000 });
    await b.click();
    const s = sheet(page, 'Sign out of this device?');
    await see(s.getByRole('button', { name: 'Sign out', exact: true }));
    await expect(s).not.toContainText(N3);
  });

  test('alerts are on and a payment waits to be sent: the sign-out question speaks only of the payment', async ({ page }) => {
    const { server } = await onlineGym(page);
    await turnOnInSettings(page);
    await addPlan(page, { name: 'Monthly', price: '1500' });
    await addMember(page, { name: 'Asha Verma', phone: '98290 11111' });
    await sell(page, { received: '500' });
    server.disconnect();
    await wait(page, 16_000);
    await see(page.getByRole('status').filter({ hasText: 'Offline: ' }), { timeout: 15_000 });
    await page.getByRole('button', { name: 'Collect payment' }).click();
    const pay = sheet(page, 'Collect payment');
    await pay.getByLabel('Amount received').fill('700');
    await pay.getByRole('button', { name: 'Save payment' }).click();
    await expect(pay).toBeHidden({ timeout: 15_000 });
    // The page needs the internet (offline3). So the internet is back, and the server takes nothing for now: the payment keeps waiting.
    server.hqStatus = 'suspended';
    server.reconnect();
    await wait(page, 16_000);
    await see(page.getByText('Internet is back. Sending 1 saved on this device'), { timeout: 25_000 });
    await open(page, 'Staff & sign-in');
    await page.getByRole('button', { name: 'Sign out of this device' }).click();
    const s = sheet(page, 'Sign out of this device?');
    await expect(s).toContainText('1 saved on this device is still waiting to send.');
    await expect(s.getByRole('button', { name: 'Sign out', exact: true })).toBeDisabled();
    await expect(s).not.toContainText(N3);
  });

  test('the gym server is busy when the next person signs in: Today says that alerts are off, with the button', async ({ page }) => {
    const { push } = await onlineGym(page);
    await addDeskPerson(page);
    await turnOnInSettings(page);
    push.others.set(GYM, 1); // another phone of the gym gets alerts: only the line of this device can show
    await tapSignOut(page);
    await signedOut(page);
    push.failSave = true;
    await signIn(page, DESK.phone);
    await today(page);
    await see(main(page).getByText(OFF), { timeout: 15_000 });
    push.failSave = false;
    await main(page).getByRole('button', { name: TURN_ON }).click();
    await expect.poll(() => push.devices.size, { timeout: 15_000 }).toBe(1);
    await expect(main(page).getByText(OFF)).toHaveCount(0);
  });
});

// ---------------------------------------------------------------- Today: no phone or computer of the gym gets alerts

test.describe('nobody gets alerts', () => {
  for (const look of LOOKS) {
    test(`Today says it, with one button (${look})`, async ({ page }) => {
      await onlineGym(page);
      await fresh(page, look, '/');
      await see(nobody(page), { timeout: 15_000 });
      await expect(nobody(page)).toContainText(N1);
      await expect(nobody(page).getByRole('button')).toHaveCount(1);
      await see(nobody(page).getByRole('button', { name: TURN_ON }));
      await expect(nobody(page)).not.toContainText(N9);
      await expect(main(page).getByRole('button', { name: 'Turn on alerts', exact: true }), 'the older button does not stand beside it').toHaveCount(0);
      await shot(page, nobody(page), `${look}-nobody`);
    });
  }

  test('a failed tap keeps the line and the button; a good tap takes the line away at once', async ({ page }) => {
    const { push } = await onlineGym(page);
    await fresh(page, 'phone-dark', '/');
    await see(nobody(page), { timeout: 15_000 });
    push.failSave = true;
    await nobody(page).getByRole('button', { name: TURN_ON }).click();
    await expect(nobody(page)).toContainText(FAILED);
    await expect(nobody(page)).toContainText(N1);
    await expect(nobody(page).getByTestId('nobody-turn-on')).toHaveText(TURN_ON);
    await expect(nobody(page).getByTestId('nobody-turn-on')).toBeEnabled();
    await shot(page, nobody(page), 'phone-dark-nobody-failed');

    push.failSave = false;
    await settle(page);
    const answer = await hold(page, 'owner_alert_settings');
    await nobody(page).getByRole('button', { name: TURN_ON }).click();
    await see(main(page).getByText(ON_NOW, { exact: true }));
    await expect(nobody(page)).toHaveCount(0);
    await expect.poll(answer.asked).toBeGreaterThan(0);
    await shot(page, main(page).getByText(ON_NOW, { exact: true }), 'phone-dark-nobody-turned-on');
    answer.letGo();
    await settle(page);
    await expect(nobody(page)).toHaveCount(0);
    await see(main(page).getByText(ON_NOW, { exact: true }));
    expect(push.devices.size).toBe(1);
    expect(await page.evaluate(() => window.__bothSeen), 'the two lines never stand together').toBe(false);
  });

  test('alerts are blocked in this browser: the words, and no button', async ({ page }) => {
    await onlineGym(page);
    await page.evaluate(() => localStorage.setItem('e2e.notifyPermission', 'denied'));
    await fresh(page, 'phone-dark', '/');
    await see(nobody(page), { timeout: 15_000 });
    await expect(nobody(page)).toContainText(N1);
    await expect(nobody(page)).toContainText(BLOCKED);
    await expect(nobody(page).getByRole('button')).toHaveCount(0);
    await shot(page, nobody(page), 'phone-dark-nobody-blocked');
  });

  test('an iPhone that has no Home Screen app: how to add it, and no button', async ({ page }) => {
    await onlineGym(page);
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'userAgent', {
        configurable: true,
        get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
      });
    });
    await fresh(page, 'phone-light', '/');
    await see(nobody(page), { timeout: 15_000 });
    await expect(nobody(page)).toContainText(N1);
    await expect(nobody(page)).toContainText(IPHONE);
    await expect(nobody(page).getByRole('button')).toHaveCount(0);
    await shot(page, nobody(page), 'phone-light-nobody-iphone');
  });

  test('a browser that cannot show alerts: which browser can, and no button', async ({ page }) => {
    await onlineGym(page);
    await page.addInitScript(() => {
      delete window.PushManager;
    });
    await fresh(page, 'computer-light', '/');
    await see(nobody(page), { timeout: 15_000 });
    await expect(nobody(page)).toContainText(N1);
    await expect(nobody(page)).toContainText(NO_SUPPORT);
    await expect(nobody(page).getByRole('button')).toHaveCount(0);
    await shot(page, nobody(page), 'computer-light-nobody-no-support');
  });

  test('a slow first answer of 0 and a fast later answer of 1: the line never shows', async ({ page }) => {
    const { push } = await onlineGym(page);
    push.others.set(GYM, 1);
    // The first answers are made now (0 devices) and come late; from `fast` on, the server answers at once.
    let fast = false;
    let slow = 0;
    let quick = 0;
    let letGo;
    const gate = new Promise((done) => {
      letGo = done;
    });
    await page.context().route(/\/rest\/v1\/rpc\/owner_alert_settings(\?|$)/, async (route) => {
      if (fast) {
        quick += 1;
        return route.fallback();
      }
      slow += 1;
      await gate;
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, mode: 'daily', minute: 660, weekday: 1, canEdit: true, devices: 0, mine: 0 }) });
    });
    await fresh(page, 'phone-dark', '/');
    await today(page);
    await expect.poll(() => slow, { timeout: 15_000 }).toBeGreaterThanOrEqual(1);
    await page.waitForTimeout(700); // the reading after the first check, when there is one, is slow too
    fast = true;
    await wait(page, 5 * 60_000 + 1_000); // the next full look
    await expect.poll(() => quick, { timeout: 15_000 }).toBeGreaterThan(0);
    await page.waitForTimeout(700);
    letGo();
    await settle(page);
    await page.waitForTimeout(700);
    await expect(nobody(page)).toHaveCount(0);
    expect(await page.evaluate(() => window.__nobodySeen)).toBe(false);
  });

  for (const c of [
    { name: 'one device of the gym gets alerts', set: (push) => push.others.set(GYM, 1) },
    { name: 'a server that does not count devices', set: (push) => { push.oldServer = true; } },
  ]) {
    test(`${c.name}: no line`, async ({ page }) => {
      const { server, push } = await onlineGym(page);
      c.set(push);
      const before = times(server, 'owner_alert_settings');
      await fresh(page, 'phone-dark', '/');
      await today(page);
      await countRead(page, server, before);
      await page.waitForTimeout(500);
      await expect(nobody(page)).toHaveCount(0);
      expect(await page.evaluate(() => window.__nobodySeen)).toBe(false);
    });
  }
});

// ---------------------------------------------------------------- two branches

/** An online gym on a network of branches: every branch has the pretend push, and one list of addresses. */
async function branchGym(page) {
  const net = new BranchNetwork();
  const push = pretendPush();
  push.install(net.first);
  const make = net.newServer.bind(net);
  net.newServer = (o) => {
    const s = make(o);
    push.install(s);
    return s;
  };
  await pushBrowser(page);
  await net.attach(page.context());
  await fixClock(page, NOW);
  await page.goto('./');
  await startOnlineGym(page);
  return { net, push };
}

/** Alerts are on for the first branch on this device; the second branch is open, on Today. */
async function secondBranchOpen(page) {
  const { net, push } = await branchGym(page);
  await turnOnInSettings(page);
  await open(page, 'Settings');
  await page.getByRole('button', { name: 'Add a branch' }).click();
  const s = sheet(page, 'Add a branch');
  await s.getByLabel('Branch name').fill(BRANCH2);
  await s.getByRole('checkbox', { name: 'Copy this branch’s plans to the new branch' }).uncheck();
  await s.getByRole('button', { name: 'Add branch' }).click();
  await expect(s).toBeHidden();
  const pick = page.getByRole('combobox', { name: 'Branch' }).first();
  await pick.selectOption({ label: BRANCH2 });
  await today(page);
  await expect(pick).toHaveValue('g-branch-2');
  expect([...push.devices.values()].map((d) => d.gym)).toEqual([GYM]);
  return { net, push };
}

test.describe('two branches', () => {
  for (const look of LOOKS) {
    test(`this device gets the alerts of the other branch: the words, and no button (${look})`, async ({ page }) => {
      const { push } = await secondBranchOpen(page);
      await fresh(page, look, '/');
      await see(nobody(page), { timeout: 15_000 });
      await expect(nobody(page)).toContainText(`No phone or computer gets alerts for ${BRANCH2} now. You will see a new question or request only when you open the admin app.`);
      await expect(nobody(page)).toContainText(N9);
      await expect(nobody(page).getByRole('button')).toHaveCount(0);
      expect([...push.devices.values()].map((d) => d.gym), 'the alerts were not moved').toEqual([GYM]);
      await shot(page, nobody(page), `${look}-nobody-other-branch`);
    });
  }

  test('the same for alerts that were turned on before this browser kept a note of it', async ({ page }) => {
    await secondBranchOpen(page);
    await forget(page, 'mu.push.on');
    await fresh(page, 'phone-dark', '/');
    await see(nobody(page), { timeout: 15_000 });
    await expect(nobody(page)).toContainText(N9);
    await expect(nobody(page).getByRole('button')).toHaveCount(0);
    expect(await markerGym(page)).toBe(GYM);
  });

  test('the server says no for the other branch: the button', async ({ page }) => {
    const { push } = await secondBranchOpen(page);
    push.devices.clear();
    await fresh(page, 'phone-dark', '/');
    await see(nobody(page).getByRole('button', { name: TURN_ON }), { timeout: 15_000 });
    await expect(nobody(page)).not.toContainText(N9);
  });

  test('a note of the other branch, but no address in this browser: the button', async ({ page }) => {
    await secondBranchOpen(page);
    await forget(page, 'e2e.subscribed');
    await fresh(page, 'phone-dark', '/');
    await see(nobody(page).getByRole('button', { name: TURN_ON }), { timeout: 15_000 });
    await expect(nobody(page)).not.toContainText(N9);
    expect(await markerGym(page)).toBe(GYM);
  });

  for (const look of LOOKS) {
    test(`Settings: the open page still makes a sound, and "Turn off" leaves the other branch alone (${look})`, async ({ page }) => {
      const { push } = await secondBranchOpen(page);
      const answer = await hold(page, 'owner_web_push_on');
      await fresh(page, look, '/settings');
      await expect(device(page)).toContainText(OFF, { timeout: 15_000 });
      await expect.poll(answer.asked, { timeout: 15_000 }).toBeGreaterThan(0);
      // Nobody knows yet: one button, as before.
      await expect(device(page).getByRole('button')).toHaveCount(1);
      await expect(device(page)).not.toContainText(N10);
      answer.letGo();
      await expect(device(page)).toContainText(N10);
      await see(device(page).getByRole('button', { name: TURN_ON }));
      await expect(device(page).getByTestId('alerts-quiet-page')).toHaveText('Stop the sound on this device');
      await see(device(page).getByTestId('alerts-quiet-page'));
      await shot(page, device(page), `${look}-still-rings`);

      // On a light page this browser has no note of the other branch: its alerts stay all the same.
      const noted = look.endsWith('dark');
      if (!noted) await forget(page, 'mu.push.on');
      await stopSoundInSettings(page);
      await expect(device(page).getByRole('button')).toHaveCount(1);
      await see(device(page).getByRole('button', { name: TURN_ON }));
      await settle(page);
      expect([...push.devices.values()].map((d) => d.gym)).toEqual([GYM]);
      expect(push.clears).toEqual([]);
      expect(await stored(page, 'e2e.subscribed'), 'the address is still in this browser').not.toBeNull();
      if (noted) expect(await markerGym(page)).toBe(GYM);
    });
  }
});

// ---------------------------------------------------------------- "Edit member": a changed number of an app member

const ASHA = { name: 'Asha Verma', phone: '98290 11111' };
const RAVI = { name: 'Ravi Kumar', phone: '98290 22222' };
const N4 = 'Asha uses the MettleUp app with the old number. After you save, their plan and its alerts stop in the app until they verify the new number there.';
const stops = (page) => page.getByTestId('number-app-stops');
const phoneOf = (server, name) => server.rows('member').find((m) => m.fullName === name).phone;

async function gymWithApp(page) {
  const server = await openApp(page);
  await startOnlineGym(page);
  await addMember(page, ASHA);
  await addMember(page, RAVI);
  server.appMembers = [{ member_id: 'app-asha', name: ASHA.name, phone: '+919829011111', joined_at: '2026-10-01T10:00:00Z', last_seen: '2026-10-16T10:00:00Z', orders: 0, spent_p: 0 }];
  return server;
}

async function editMember(page, name) {
  await openMember(page, name);
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  const edit = sheet(page, 'Edit member');
  await see(edit);
  return { edit, number: edit.getByLabel('Mobile number') };
}

test.describe('a changed number', () => {
  for (const look of LOOKS) {
    test(`an app member: what stops, before the save (${look})`, async ({ page }) => {
      const server = await gymWithApp(page);
      await fresh(page, look, '/members');
      const { edit, number } = await editMember(page, ASHA.name);
      await expect(stops(page)).toHaveCount(0);
      await number.fill('98290 55555');
      await see(stops(page));
      await expect(stops(page)).toHaveText(N4);
      await shot(page, stops(page), `${look}-number-stops`);
      // The old number again, and a number that is not whole: nothing stops.
      await number.fill(ASHA.phone);
      await expect(stops(page)).toHaveCount(0);
      await number.fill('982905');
      await expect(stops(page)).toHaveCount(0);
      // The line does not hold back the save.
      await number.fill('98290 55555');
      await see(stops(page));
      await edit.getByRole('button', { name: 'Save changes' }).click();
      await expect(edit).toBeHidden();
      await expect.poll(() => phoneOf(server, ASHA.name)).toBe('+919829055555');
    });
  }

  test('a member without the app: no line', async ({ page }) => {
    const server = await gymWithApp(page);
    const { edit, number } = await editMember(page, RAVI.name);
    const before = times(server, 'owner_app_members');
    await number.fill('98290 55555');
    await expect.poll(() => times(server, 'owner_app_members')).toBeGreaterThan(before);
    await settle(page);
    await expect(stops(page)).toHaveCount(0);
    await edit.getByRole('button', { name: 'Save changes' }).click();
    await expect(edit).toBeHidden();
    await expect.poll(() => phoneOf(server, RAVI.name)).toBe('+919829055555');
  });

  test('the app list cannot be read: no line, and the save works', async ({ page }) => {
    const server = await gymWithApp(page);
    const base = server.answer.bind(server);
    let asked = 0;
    server.answer = (fn, args) => {
      if (fn !== 'owner_app_members') return base(fn, args);
      asked += 1;
      throw new Error('the gym server is busy');
    };
    await page.reload();
    const { edit, number } = await editMember(page, ASHA.name);
    const before = asked;
    await number.fill('98290 55555');
    await expect.poll(() => asked).toBeGreaterThan(before);
    await settle(page);
    await expect(stops(page)).toHaveCount(0);
    await edit.getByRole('button', { name: 'Save changes' }).click();
    await expect(edit).toBeHidden();
    await expect.poll(() => phoneOf(server, ASHA.name)).toBe('+919829055555');
  });
});

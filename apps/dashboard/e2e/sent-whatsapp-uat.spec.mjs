// R-1253 and R-1251 (planned-message-keeps-whatsapp, praise-has-its-own-limit), beside messages.spec and assistant-uat.spec:
// "Sent in the app" in the cases that those do not open, and WhatsApp from the AI Assistant's card. The gym's server is the
// pretend one (support.mjs), the AI's answers are made here, and WhatsApp's address answers with an empty page.
// Pictures: e2e/.results/uat/r1253-1x-*.png (360 wide).
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { NOW, addMember, expectFitsPhone, openApp, see, settle, startOnlineGym, wait, openTodayRow } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });

test.use({ viewport: { width: 360, height: 780 } });

const go = (page, path) =>
  page.evaluate((p) => {
    window.location.hash = p;
  }, path);
const shot = (page, name) => page.screenshot({ path: `${DIR}/r1253-${name}.png`, fullPage: true });
const TITLE = 'Gym closed on Sunday';
const main = (page) => page.getByRole('main');
const queueOf = (page) => page.getByRole('dialog', { name: 'WhatsApp one by one' });
/** The WhatsApp button of the message TITLE, for `n` members. */
const buttonFor = (page, n) => main(page).getByRole('button', { name: `${n} without the app: send on WhatsApp: ${TITLE}`, exact: true });
const anyButton = (page) => main(page).getByRole('button', { name: /without the app: send on WhatsApp/ });

const sentRow = (id, title, over = {}) => ({
  id, kind: 'closed', title, body: '', createdAt: '2026-10-17T09:00:00+05:30', recipients: 0, seen: 0, withdrawn: false, sendAt: null, toGroup: false, quiet: false, ...over,
});
const appMember = (id, name, phone) => ({ member_id: id, name, phone, joined_at: '2026-10-01T10:00:00Z', last_seen: '2026-10-16T10:00:00Z', orders: 0, spent_p: 0 });
/** A member on the gym's list, saved from another device (`archived`: he left). */
function putMember(server, id, fullName, phone, archived = false) {
  const at = NOW.getTime();
  server.version += 1;
  server.records.set(`member:${id}`, {
    k: 'member', id, x: false, ver: server.version,
    d: { id, gymId: 'g-online', createdAt: at, updatedAt: at, fullName, phone, gender: 'female', email: null, dateOfBirth: null, address: null, batch: null, notes: null, photoUri: null, joinedOn: '2026-10-01', archived, emergencyName: null, emergencyPhone: null },
  });
}
async function openSentList(page) {
  await go(page, '/messages');
  await page.reload();
  await see(page.getByRole('heading', { name: 'Sent in the app' }));
  await see(main(page).getByText(TITLE, { exact: true }));
}

test('J35e R-1253: nobody has the app, one member leaves and one joins, then only a short number is left; a challenge prize has its own name', async ({ page }) => {
  const server = await openApp(page);
  await startOnlineGym(page);
  putMember(server, 'm-asha', 'Asha Verma', '+919829011111');
  putMember(server, 'm-bina', 'Bina Verma', '+919829011111'); // Asha's number too: a family
  putMember(server, 'm-chetan', 'Chetan Rao', '+919829033333');
  putMember(server, 'm-dev', 'Dev Jain', '98290'); // not a full number
  server.messages = [
    sentRow('n-prize', 'You won the gym challenge', { kind: 'announcement', toGroup: true, apart: 'prize', recipients: 1 }),
    sentRow('n-all', TITLE),
  ];

  // Nobody has the app: every full number, a shared one once.
  await openSentList(page);
  await see(buttonFor(page, 2));
  await expect(anyButton(page)).toHaveCount(1);
  // R-1251: the message to a winner is named, and is not "To one member".
  await see(main(page).getByText('Challenge prize', { exact: true }));
  await expect(main(page).getByText('Challenge prize', { exact: true })).toHaveCount(1);
  await expect(main(page).getByText('To one member', { exact: true })).toHaveCount(0);
  await expectFitsPhone(page, 'R-1253 nobody has the app');
  await shot(page, '10-nobody-has-the-app');
  await buttonFor(page, 2).tap();
  await see(queueOf(page).getByText('1 of 2: Asha Verma'));
  await see(queueOf(page).getByText('0 done so far · 1 without a full mobile number left out · 1 sharing a number with someone above, sent once'));

  // Chetan left: he is not counted. Then two new members came: they are.
  putMember(server, 'm-chetan', 'Chetan Rao', '+919829033333', true);
  await openSentList(page);
  await see(buttonFor(page, 1));
  await expect(anyButton(page)).toHaveCount(1);
  putMember(server, 'm-esha', 'Esha Nair', '+919829055555');
  putMember(server, 'm-farah', 'Farah Khan', '+919829066666');
  await openSentList(page);
  await see(buttonFor(page, 3));

  // All of them get the app. Dev, who has only a short number, is left: WhatsApp cannot reach him, so there is no button.
  server.appMembers = [appMember('app-1', 'Asha Verma', '+919829011111'), appMember('app-2', 'Esha Nair', '+919829055555'), appMember('app-3', 'Farah Khan', '+919829066666')];
  await openSentList(page);
  await settle(page);
  await expect(anyButton(page)).toHaveCount(0);
  await see(main(page).getByText('Challenge prize', { exact: true }));
  await shot(page, '11-only-a-short-number');
});

test('J35f R-1253: the internet drops with the page open: the button still opens the list; after a reload the page needs the internet', async ({ page }) => {
  const server = await openApp(page);
  await startOnlineGym(page);
  putMember(server, 'm-ravi', 'Ravi Jain', '+919829022222');
  server.messages = [sentRow('n-all', TITLE)];
  await openSentList(page);
  await see(buttonFor(page, 1));
  // This device keeps a copy of the gym, so it can open without internet (offline3.spec.mjs).
  await expect
    .poll(() => page.evaluate(() => new Promise((resolve) => {
      const req = indexedDB.open('forgeai-offline', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('gyms');
      req.onsuccess = () => {
        const all = req.result.transaction('gyms', 'readonly').objectStore('gyms').count();
        all.onsuccess = () => resolve(all.result);
        all.onerror = () => resolve(0);
      };
      req.onerror = () => resolve(0);
    })), { timeout: 20_000 })
    .toBeGreaterThan(0);
  // The gym was read again just now, so the next read is 15 seconds away: the drop comes in between.
  // Wait for the answer of that read: the page asks a moment after the clock moves, and a quiet page is not proof of it.
  const read = page.waitForResponse((r) => r.url().endsWith('/crm_pull'));
  await wait(page, 16_000);
  await read;
  await settle(page);
  server.disconnect();
  await buttonFor(page, 1).tap();
  await see(queueOf(page).getByText('1 of 1: Ravi Jain'));
  await expect(queueOf(page).getByRole('link', { name: 'Open WhatsApp for Ravi Jain' })).toHaveAttribute('href', /wa\.me\/919829022222/);

  await page.reload();
  await see(page.getByText('Messages & offers needs the internet'), { timeout: 20_000 });
  await expect(main(page).getByText(TITLE, { exact: true })).toHaveCount(0);
  await expect(anyButton(page)).toHaveCount(0);
  await shot(page, '12-offline-after-reload');
});

// ------------------------------------------------------------------ the AI Assistant's card

/** The credit calls of the gym's server (0071), enough for sending a message: installAi of assistant-uat.spec, shorter. */
function installAi(server) {
  const base = server.answer.bind(server);
  let balance = 84;
  server.answer = (fn, args) => {
    const ok = {
      owner_ai_wallet: () => ({ ok: true, balance, free_left: 34, monthly_free: 100, plan: 'pro', billing: 'yearly', trial: false, month: '2026-10', low_at: 5, packs: [], recent: [] }),
      owner_ai_task_save: () => ({ ok: true, id: args.p_id, status: 'drafted' }),
      owner_ai_spend: () => {
        balance -= args.p_credits;
        return { ok: true, task_id: args.p_task_id, credits: args.p_credits, balance, free_left: 34 };
      },
      owner_ai_tasks: () => ({ ok: true, tasks: [] }),
      owner_ai_status: () => ({ ok: true, paid: true, trial: false }),
    }[fn];
    if (!ok) return base(fn, args);
    server.calls.push(fn);
    return ok();
  };
}

/** The AI makes one message: to everyone, or (words with "Asha and Ravi") to those two. */
async function installWorker(page) {
  await page.route('**/api/assist', (route) => {
    const two = /Asha and Ravi/.test(String(route.request().postDataJSON().text ?? ''));
    const input = {
      audience: { group: two ? 'members' : 'everyone', days: 0, plan: '', batch: '', trainer: '', names: two ? ['Asha Verma', 'Ravi Jain'] : [] },
      kind: 'announcement', lang: 'en', title_en: two ? 'Your batch moves to 7 am' : 'New lockers are here', body_en: two ? 'See you at 7 am from Monday.' : 'Ask at the front desk for a key.',
      title_hi: '', body_hi: '', send_at: '', offer: '', day: '',
    };
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ actions: [{ tool: 'draft_message', input }], note: '', left: 40, masked: 0 }) });
  });
}

async function ask(page, words) {
  await page.getByLabel('Ask or give a task', { exact: true }).last().fill(words);
  await page.getByRole('button', { name: 'Ask the AI Assistant' }).last().click();
}

/** A gym with Asha (in the app) and Ravi (not), and the assistant open. */
async function assistantReady(page) {
  const server = await openApp(page);
  server.offerServer = true;
  installAi(server);
  await installWorker(page);
  await startOnlineGym(page);
  await addMember(page, { name: 'Asha Verma', phone: '98290 11111' });
  await addMember(page, { name: 'Ravi Jain', phone: '98290 22222' });
  server.appMembers = [appMember('app-1', 'Asha Verma', '+919829011111')];
  await go(page, '/members'); // F658: on a phone, Today has a row in place of the corner button
  await page.reload();
  await page.getByRole('button', { name: 'Open the AI Assistant' }).tap();
  return server;
}

const cards = (page) => main(page).getByRole('article', { name: 'Message to your members' });

test('J35g R-1253: WhatsApp from the assistant’s card: the same words before and after sending, and "1 of 1 done" in the Sent list', async ({ page }) => {
  test.setTimeout(150_000);
  const opened = [];
  await page.context().route(/^https:\/\/wa\.me\//, async (route) => {
    opened.push(decodeURIComponent(route.request().url()));
    await route.fulfill({ status: 200, contentType: 'text/html', body: '<p>WhatsApp</p>' });
  });
  const server = await assistantReady(page);
  await ask(page, 'Tell everyone about the new lockers');
  const card = cards(page).last();
  const link = queueOf(page).getByRole('link', { name: 'Open WhatsApp for Ravi Jain' });
  const words = 'https://wa.me/919829022222?text=*New lockers are here*\nAsk at the front desk for a key.\n– Shakti Gym';

  // Before sending: the bold title, the message and the gym's name.
  await card.getByTestId('ai-draft-whatsapp').tap();
  await see(queueOf(page).getByText('1 of 1: Ravi Jain'));
  expect(decodeURIComponent((await link.getAttribute('href')) ?? '')).toBe(words);
  await shot(page, '13-card-words');
  await queueOf(page).getByRole('button', { name: 'Done', exact: true }).tap();
  await expect(queueOf(page)).toHaveCount(0);

  // After sending: the same words, and WhatsApp opens with them.
  await card.getByRole('button', { name: 'Send now to 1 member · 1 credit' }).tap();
  const button = card.getByTestId('ai-sent-whatsapp');
  await see(button);
  await expect(button).toHaveText('1 without the app: send on WhatsApp');
  expect(server.messages).toHaveLength(1);
  await button.tap();
  await see(queueOf(page).getByText('1 of 1: Ravi Jain'));
  const popup = page.context().waitForEvent('page');
  await link.tap();
  await (await popup).close();
  expect(opened).toEqual([words]);
  await see(queueOf(page).getByText('All 1 done.'));
  await queueOf(page).getByRole('button', { name: 'Done', exact: true }).tap();

  // The Sent list knows it, also after a reload.
  await go(page, '/messages');
  await page.reload();
  await see(main(page).getByText('New lockers are here', { exact: true }));
  await see(main(page).getByText('1 of 1 done on WhatsApp. This counts only what was sent from this phone or computer.'));
  await see(main(page).getByRole('button', { name: 'All 1 done on WhatsApp: open the list: New lockers are here', exact: true }));
  await expect(anyButton(page)).toHaveCount(0);
  await shot(page, '14-done-from-the-card');
});

test('J35h R-1253: a member of the group gets the app after the send: the assistant’s card still counts him', async ({ page }) => {
  test.setTimeout(150_000);
  const server = await assistantReady(page);
  await ask(page, 'Tell Asha and Ravi that their batch moves to 7 am');
  const group = cards(page).first();
  await group.getByRole('button', { name: 'Send now to 1 member · 1 credit' }).tap();
  await expect(group.getByTestId('ai-sent-whatsapp')).toHaveText('1 without the app: send on WhatsApp');
  expect(server.messages[0].toGroup).toBe(true);

  // Ravi gets the app. The card is still there (no reload), and the page has read the new list: a new message says so.
  server.appMembers = [...server.appMembers, appMember('app-2', 'Ravi Jain', '+919829022222')];
  await go(page, '/messages');
  await see(page.getByRole('heading', { name: 'Sent in the app' }));
  await go(page, '/assistant');
  await ask(page, 'Tell everyone about the new lockers');
  await expect(cards(page)).toHaveCount(2);
  const all = cards(page).last();
  await see(all.getByText('2 have the app', { exact: true }));
  await expect(all.getByTestId('ai-draft-whatsapp')).toHaveCount(0);
  await see(group.getByTestId('ai-sent-whatsapp'));
  await expect(group.getByTestId('ai-sent-whatsapp')).toHaveText('1 without the app: send on WhatsApp');
  await group.getByTestId('ai-sent-whatsapp').tap();
  await see(queueOf(page).getByText('1 of 1: Ravi Jain'));
  await shot(page, '15-group-card-after-he-got-the-app');
});

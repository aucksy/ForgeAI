// R-946 G5/G6 (10 Dec 2026): UAT of "a retry after a lost answer, or a double tap, never saves twice". Every step taps
// the real screen; pictures go to e2e/.results/uat (CI uploads them as "dashboard-uat-pictures"), phone 375 x 812 and
// computer 1280 x 900, light and dark.
//
// The gym server is the pretend one (support.mjs). On top of it, `onceRpc` answers one call the way supabase 0139/0140
// do: the same p_once again = the first answer, nothing saved twice; `lose` drops the answer AFTER the save (the slow
// gym Wi-Fi of the card's moment line); `busy` answers STILL_SAVING (the first try of the same id still running).
//
//  1. Messages & offers: a lost answer -> the page says to check the Sent list, which shows the message once; Send
//     again -> one message on the server and in the list. A second message while the first try still runs -> "Still
//     saving", then it goes once.
//  2. Member messages: a reply whose answer is lost, sent again -> one reply; "Still saving" on another reply.
//  3. Help and feedback: no answer -> "We could not confirm this was sent. Try again."; still running -> "Still
//     saving"; then sent, every try with the same once id.
//
// R-946 checks are expect.soft, so the same file run on the code before R-946 (branch pics/r946-before) still walks
// every step and takes the BEFORE pictures.
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { NOW, addMember, installTalk, open, openApp, see, startDemo, startOnlineGym } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });

const STILL = 'Still saving. Wait a moment, then check before sending again.';
const NOT_CONFIRMED = 'We could not confirm this was sent. Try again.';
const ONCE_ID = /^[A-Za-z0-9]{16}-[0-9a-f]{8}$/;
const PHONE = { width: 375, height: 812 };
const COMPUTER = { width: 1280, height: 900 };

/** see() as a soft check: on the code before R-946 the walk goes on and takes the BEFORE picture. */
async function seeSoft(locator, what) {
  try {
    await see(locator);
  } catch {
    expect.soft(false, `${what} is on screen`).toBe(true);
  }
}

async function shot(page, name, fullPage = true) {
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${DIR}/r946-${name}.png`, fullPage });
}

/** Both sizes of the same state (phone first, back to the phone after). */
async function shotBoth(page, name) {
  await shot(page, `phone-${name}`);
  await page.setViewportSize(COMPUTER);
  await shot(page, `computer-${name}`, false);
  await page.setViewportSize(PHONE);
}

/** One gym-server call answered by the once rules of supabase 0139/0140 (see the top of this file). */
async function onceRpc(page, server, fn) {
  const st = { lose: 0, busy: 0, kept: new Map(), tries: [] };
  await page.route(new RegExp(`/rest/v1/rpc/${fn}(\\?|$)`), async (route) => {
    let args = {};
    try {
      args = route.request().postDataJSON() ?? {};
    } catch {
      args = {};
    }
    st.tries.push(args);
    const json = (status, body) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (st.busy > 0) {
      st.busy -= 1;
      return json(400, { message: 'STILL_SAVING', code: 'P0001', details: null, hint: null });
    }
    const once = typeof args.p_once === 'string' ? args.p_once : null;
    if (once && st.kept.has(once)) return json(200, st.kept.get(once));
    let body;
    try {
      body = server.answer(fn, args);
    } catch (e) {
      return json(400, { message: String(e?.message ?? e), code: 'P0001', details: null, hint: null });
    }
    if (once) st.kept.set(once, body);
    if (st.lose > 0) {
      st.lose -= 1;
      return route.abort('internetdisconnected');
    }
    return json(200, body);
  });
  return st;
}

test.use({ viewport: PHONE });

test('Messages & offers: a lost answer then Send again sends once; Still saving while the first try runs', async ({ page }) => {
  const server = await openApp(page);
  server.offerServer = true; // 0025 (live): the once twin of owner_send_message is answered by onceRpc
  server.appMembers = [
    { member_id: 'app-1', name: 'Asha Verma', phone: '+919000000001', joined_at: '2026-10-01T10:00:00Z', last_seen: '2026-10-16T10:00:00Z', orders: 0, spent_p: 0 },
    { member_id: 'app-2', name: 'Ravi Kumar', phone: '+919000000002', joined_at: '2026-10-02T10:00:00Z', last_seen: '2026-10-16T10:00:00Z', orders: 0, spent_p: 0 },
  ];
  const send = await onceRpc(page, server, 'owner_send_message');
  await startDemo(page);
  await open(page, 'Messages & offers');
  const main = page.getByRole('main');
  await page.getByRole('group', { name: 'Kind of message' }).getByRole('button', { name: 'Write my own' }).tap();
  await page.getByLabel('Title', { exact: true }).fill('Water cooler fixed');
  const sendBtn = page.getByRole('button', { name: 'Send in the app' });

  // 1a. The answer is lost after the server saved it.
  send.lose = 1;
  await sendBtn.tap();
  await page.getByRole('button', { name: 'Yes, send' }).tap();
  await expect(main).toContainText('Check the Sent list below before sending it again.');
  // G5 feel review: the answer may have gone, so it never says "Can't reach the internet".
  await expect.soft(main).toContainText('We could not confirm this was sent.');
  const takeBack = main.getByRole('button', { name: 'Take back Water cooler fixed' });
  await expect(takeBack).toHaveCount(1, { timeout: 10_000 });
  await shotBoth(page, 'messages-1-lost-answer');

  // 1b. Send again: the same once id, so the server gives the first message back and saves nothing new.
  await sendBtn.tap();
  await page.getByRole('button', { name: 'Yes, send' }).tap();
  await see(page.getByText('Sent to 2 members in the app.'));
  expect.soft(server.messages.filter((m) => m.title === 'Water cooler fixed'), 'one message on the server').toHaveLength(1);
  await expect.soft(takeBack, 'the Sent list shows it once').toHaveCount(1);
  expect.soft(send.tries[0].p_once, 'the send carries a once id').toMatch(ONCE_ID);
  expect.soft(send.tries[1].p_once, 'Send again carries the same id').toBe(send.tries[0].p_once);
  await shotBoth(page, 'messages-2-sent-once');

  // 1c. A new message while its first try still runs: the approved "Still saving" line, then it goes once.
  if (!(await page.getByLabel('Title', { exact: true }).isVisible())) {
    await page.getByRole('group', { name: 'Kind of message' }).getByRole('button', { name: 'Write my own' }).tap();
  }
  await page.getByLabel('Title', { exact: true }).fill('Towels at the desk');
  send.busy = 1;
  await sendBtn.tap();
  await page.getByRole('button', { name: 'Yes, send' }).tap();
  await seeSoft(main.getByText(STILL), 'main.getByText(STILL)');
  await page.waitForTimeout(500);
  await shotBoth(page, 'messages-3-still-saving');
  await page.emulateMedia({ colorScheme: 'dark' });
  await shot(page, 'phone-messages-3-still-saving-dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await sendBtn.tap();
  await page.getByRole('button', { name: 'Yes, send' }).tap();
  await see(page.getByText('Sent to 2 members in the app.'));
  expect.soft(server.messages.filter((m) => m.title === 'Towels at the desk')).toHaveLength(1);
  expect.soft(send.tries.at(-1).p_once).not.toBe(send.tries[0].p_once);
  await expect(main.getByRole('button', { name: 'Take back Towels at the desk' })).toHaveCount(1);
  await shot(page, 'phone-messages-4-second-sent');
});

test('Member messages: a reply whose answer was lost, sent again, is one reply; Still saving on another', async ({ page }) => {
  const server = await openApp(page);
  const talk = installTalk(server);
  const reply = await onceRpc(page, server, 'owner_talk_reply');
  await startOnlineGym(page);
  await addMember(page, { name: 'Asha Verma', phone: '98290 11111' });
  const T0 = NOW.getTime();
  const asha = [...server.records.values()].find((x) => x.k === 'member' && !x.x && x.d.fullName === 'Asha Verma');
  talk.on = true;
  talk.threads.push(
    { id: 'q1', kind: 'question', anonymous: false, memberId: asha.id, name: 'Asha Verma', phone: '98290 11111', lines: [{ id: 'q1-0', fromGym: false, who: null, text: 'Is the gym open on Diwali?', at: T0 - 3 * 3600_000 }] },
    { id: 'f1', kind: 'feedback', anonymous: false, memberId: null, name: 'Bilal Khan', phone: '98290 33333', lines: [{ id: 'f1-0', fromGym: false, who: null, text: 'Please add a second squat rack.', at: T0 - 2 * 3600_000 }] },
  );
  await page.reload();
  await page.evaluate(() => {
    window.location.hash = '/member-messages';
  });
  const main = page.getByRole('main');
  const cards = main.getByTestId('member-message');
  await expect(cards).toHaveCount(2);
  const q = cards.filter({ hasText: 'Is the gym open on Diwali?' });

  // 2a. The answer to the reply is lost after the server saved it.
  reply.lose = 1;
  await q.getByLabel('Your reply').fill('Yes, 6 am to 12 noon on Diwali.');
  await q.getByRole('button', { name: 'Send reply' }).tap();
  await page.waitForTimeout(1500);
  await expect.soft(q).toContainText(NOT_CONFIRMED);
  await shotBoth(page, 'member-reply-1-lost-answer');

  // 2b. Send again: one reply on the thread, the same id both times.
  const again = q.getByRole('button', { name: 'Send reply' });
  if (await again.isEnabled().catch(() => false)) await again.tap();
  await expect.soft(main).toContainText('Reply sent.');
  expect.soft(talk.threads[0].lines.filter((l) => l.fromGym), 'one reply on the thread').toHaveLength(1);
  expect.soft(reply.tries[0].p_once).toMatch(ONCE_ID);
  expect.soft(reply.tries[1]?.p_once).toBe(reply.tries[0].p_once);
  await shotBoth(page, 'member-reply-2-sent-once');

  // 2c. Another reply while its first try still runs: "Still saving".
  const f = cards.filter({ hasText: 'second squat rack' });
  reply.busy = 1;
  await f.getByLabel('Your reply').fill('Ordered, it comes next week.');
  await f.getByRole('button', { name: 'Send reply' }).tap();
  await seeSoft(main.getByText(STILL), 'main.getByText(STILL)');
  await shotBoth(page, 'member-reply-3-still-saving');
  await f.getByRole('button', { name: 'Send reply' }).tap();
  await expect.soft(f).toContainText('Reply sent.');
  expect.soft(talk.threads[1].lines.filter((l) => l.fromGym)).toHaveLength(1);
});

test('Help and feedback: not confirmed, still saving, then sent; one question with one id', async ({ page }) => {
  const tries = [];
  const answers = ['lost', 'busy', 'ok'];
  await page.route('**/api/help', async (route) => {
    tries.push(route.request().postDataJSON());
    const a = answers.shift() ?? 'ok';
    if (a === 'lost') return route.abort('internetdisconnected');
    if (a === 'busy') return route.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ error: STILL }) });
    return route.fulfill({ status: 201, contentType: 'application/json', body: '{"ok":true}' });
  });
  await openApp(page);
  await startDemo(page);
  await open(page, 'Help and feedback');
  const box = page.getByLabel('Your message');
  const send = page.getByRole('button', { name: 'Send', exact: true });
  await box.fill('Receipt print button is hard to find');

  await send.tap();
  await seeSoft(page.getByRole('status').filter({ hasText: NOT_CONFIRMED }), "page.getByRole('status').filter({ hasText: NOT_CONFIRMED })");
  await page.waitForTimeout(500);
  await shotBoth(page, 'help-1-not-confirmed');

  await send.tap();
  await seeSoft(page.getByRole('status').filter({ hasText: STILL }), "page.getByRole('status').filter({ hasText: STILL })");
  await page.waitForTimeout(500);
  await shotBoth(page, 'help-2-still-saving');

  await send.tap();
  await see(page.getByRole('status').filter({ hasText: 'Thanks! We read every message.' }));
  await shotBoth(page, 'help-3-sent');
  expect.soft(tries).toHaveLength(3);
  expect.soft(tries[0].once).toMatch(ONCE_ID);
  expect.soft(tries.map((t) => t.once), 'every try carries the first id').toEqual([tries[0].once, tries[0].once, tries[0].once]);
});

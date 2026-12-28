// R-1391 (openspec kept-words): the words that the owner typed or said stay, and four small words that were not true.
// The gym's server is the fake one (support.mjs); the AI answers are page routes. Nothing reaches a real AI.
// Pictures go to e2e/.results/uat/r1391-*.png (CI keeps them as "dashboard-uat-pictures").
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { NOW, Refusal, addPlan, browserOnlyGym, expectFitsPhone, openApp, see, sheet, startOnlineGym } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
test.describe.configure({ timeout: 240_000 });
// A pretend microphone (Chromium's fake device: a steady tone), allowed without a question.
test.use({
  serviceWorkers: 'block',
  launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] },
  permissions: ['microphone'],
});

const LOOKS = [
  { size: 'phone', theme: 'dark', width: 360, height: 800 },
  { size: 'computer', theme: 'light', width: 1280, height: 900 },
];
const main = (page) => page.getByRole('main');
const go = (page, path) => page.evaluate((p) => void (window.location.hash = p), path);

async function shot(page, look, name, at) {
  if (at) await see(at);
  await expectFitsPhone(page, `(${name})`);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.screenshot({ path: `${DIR}/r1391-${look.size}-${name}.png`, animations: 'disabled' });
}

/** The page at `path`, loaded new, in this size and these colours. */
async function fresh(page, look, path) {
  await page.setViewportSize({ width: look.width, height: look.height });
  await page.evaluate(
    ([mode, hash]) => {
      localStorage.setItem('forgeai.theme.v1', mode);
      window.location.hash = hash;
    },
    [look.theme, path],
  );
  await page.reload();
  await see(page.getByRole('heading', { level: 1 }).first(), { timeout: 15_000 });
}

/** An online gym with one plan, "Gold" at ₹1,000. Made on a phone. */
async function gym(page) {
  await page.setViewportSize({ width: 390, height: 844 });
  const server = await openApp(page);
  await startOnlineGym(page);
  await addPlan(page, { name: 'Gold', price: '1000' });
  await expect.poll(() => server.rows('plan').length, { timeout: 15_000 }).toBe(1);
  return server;
}

/** A record that is on the gym server already (the page reads it at its next load). */
function put(server, k, id, d) {
  server.version += 1;
  server.records.set(`${k}:${id}`, { k, id, x: false, ver: server.version, d: { gymId: server.gym.gymId, ...d, id } });
}

const EN = { title_en: 'New year offer', body_en: 'Join this week.' };
const HI = { title_hi: 'नए साल का ऑफ़र', body_hi: 'इस हफ़्ते जुड़ें।' };
const AI_FNS = ['owner_ai_wallet', 'owner_ai_task_save', 'owner_ai_spend', 'owner_ai_refund', 'owner_ai_tasks', 'owner_ai_status'];

/** The credits of the pretend server, and a pretend AI. `asked` is each rewrite that the page asked for. */
const MESSAGE = { tool: 'draft_message', input: { audience: { group: 'everyone', days: 0, plan: '', batch: '', trainer: '', names: [] }, kind: 'announcement', lang: 'en', ...EN, ...HI, send_at: '', offer: '' } };
const BILL = { tool: 'add_expense', input: { amount: 3200, category: 'electricity', date: '', method: 'cash', note: '' } };

async function assistantOn(page, server, actions = [MESSAGE]) {
  const asked = [];
  /** The tasks that the pretend server keeps, for History. */
  const tasks = new Map();
  const base = server.answer.bind(server);
  server.answer = (fn, args) => {
    if (!AI_FNS.includes(fn)) return base(fn, args);
    if (fn === 'owner_ai_wallet') return { ok: true, balance: 84, free_left: 34, monthly_free: 100, plan: 'pro', billing: 'yearly', trial: false, month: '2026-10', low_at: 5, packs: [], recent: [] };
    if (fn === 'owner_ai_task_save') {
      tasks.set(args.p_id, { id: args.p_id, at: NOW.getTime(), request: args.p_request, spoken: false, actions: args.p_actions, status: 'drafted', credits: 0 });
      return { ok: true, id: args.p_id, status: 'drafted' };
    }
    if (fn === 'owner_ai_spend') {
      Object.assign(tasks.get(args.p_task_id), { status: 'done', credits: args.p_credits });
      return { ok: true, task_id: args.p_task_id, credits: args.p_credits, balance: 83, free_left: 33 };
    }
    if (fn === 'owner_ai_tasks') return { ok: true, tasks: [...tasks.values()].reverse() };
    if (fn === 'owner_ai_status') return { ok: true, paid: true, trial: false };
    throw new Refusal('NOT_FOUND');
  };
  const json = (route, body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  await page.route('**/api/assist', (route) => json(route, { actions, note: '', left: 40, masked: 0 }));
  await page.route('**/api/assist/rewrite', (route) => {
    const body = route.request().postDataJSON();
    asked.push(body);
    // The pretend AI keeps the English that it got and writes the Hindi when the ask has the word.
    return json(route, { title_en: body.title_en, body_en: /shorter/.test(body.how) ? 'Join by Friday.' : body.body_en, ...(/Hindi/.test(body.how) ? HI : { title_hi: '', body_hi: '' }), left: 39 });
  });
  await page.route('**/api/assist/voice', (route) => json(route, { text: 'Who are my members?', provider: 'sarvam' }));
  return asked;
}

/** The assistant: its own page on a phone, the side panel on a computer. Gives its part of the page. */
async function openAssistant(page, look) {
  if (look.size === 'phone') {
    await go(page, '/assistant');
    await see(page.getByRole('heading', { level: 1, name: 'AI Assistant' }), { timeout: 15_000 });
    return main(page);
  }
  const open = page.getByRole('button', { name: 'Open the AI Assistant' });
  await see(open, { timeout: 15_000 });
  await open.click();
  const panel = page.getByRole('complementary', { name: 'AI Assistant' });
  await see(panel.getByLabel('Ask or give a task', { exact: true }));
  return panel;
}

async function closeAssistant(page, look) {
  if (look.size === 'phone') {
    await go(page, '/');
    await see(page.getByRole('heading', { level: 1, name: 'Today', exact: true }));
    return;
  }
  await page.getByRole('button', { name: 'Close the AI Assistant' }).click();
  await expect(page.getByRole('complementary', { name: 'AI Assistant' })).toHaveCount(0);
}

for (const look of LOOKS) {
  test(`R-1391 ${look.size}: "Shorter" and "Both" start from the words that the owner typed`, async ({ page }) => {
    const server = await gym(page);
    const asked = await assistantOn(page, server);
    await fresh(page, look, '/');
    const scope = await openAssistant(page, look);
    await scope.getByLabel('Ask or give a task', { exact: true }).fill('Tell everyone about the new year offer');
    await scope.getByRole('button', { name: 'Ask the AI Assistant' }).click();
    const card = scope.getByRole('article', { name: 'Message to your members' }).last();
    await see(card.getByText('Join this week.', { exact: true }), { timeout: 15_000 });

    // He types his own words, and taps "Shorter": his words go, and the Hindi is written again from them.
    await card.getByRole('button', { name: 'Edit the words' }).click();
    await card.getByLabel('Message', { exact: true }).fill('Join before Friday evening and bring one friend for free.');
    // The AI does not answer: his words stay, and the card says so.
    await page.route('**/api/assist/rewrite', (route) => route.abort(), { times: 1 });
    await card.getByRole('button', { name: 'Shorter', exact: true }).click();
    await see(card.getByText('The AI could not be reached. Check the internet and try again.', { exact: true }), { timeout: 15_000 });
    await expect(card.getByLabel('Message', { exact: true })).toHaveValue('Join before Friday evening and bring one friend for free.');
    expect(asked).toHaveLength(0);
    await card.getByRole('button', { name: 'Shorter', exact: true }).click();
    await expect.poll(() => asked.length).toBe(1);
    expect(asked[0]).toMatchObject({ body_en: 'Join before Friday evening and bring one friend for free.', body_hi: '', how: 'Make it shorter. Write the same message in Hindi too.' });
    await expect(card.getByLabel('Message', { exact: true })).toHaveValue('Join by Friday.');

    // He changes it once more and taps "Both": the Hindi comes from the new words, and his words stay.
    await card.getByLabel('Message', { exact: true }).fill('Join by Friday, 6 pm.');
    await card.getByRole('button', { name: 'Both', exact: true }).click();
    await expect.poll(() => asked.length).toBe(2);
    expect(asked[1]).toMatchObject({ body_en: 'Join by Friday, 6 pm.', body_hi: '', how: 'Add the same message in Hindi' });
    await expect(card.getByLabel('Message', { exact: true })).toHaveValue(`Join by Friday, 6 pm.\n\n${HI.body_hi}`);

    // He changes the Hindi part and taps "English", then "Hindi": nothing is asked, and both edits are there.
    await card.getByLabel('Message', { exact: true }).fill('Join by Friday, 7 pm.\n\nशुक्रवार तक जुड़ें।');
    await card.getByRole('button', { name: 'English', exact: true }).click();
    await expect(card.getByLabel('Message', { exact: true })).toHaveValue('Join by Friday, 7 pm.');
    await card.getByRole('button', { name: 'Hindi', exact: true }).click();
    await expect(card.getByLabel('Message', { exact: true })).toHaveValue('शुक्रवार तक जुड़ें।');
    expect(asked).toHaveLength(2);

    // He changes only the Hindi and taps "Both": the old English goes out too, and the card says so.
    await card.getByLabel('Message', { exact: true }).fill('शनिवार तक जुड़ें।');
    await card.getByRole('button', { name: 'Both', exact: true }).click();
    const old = card.getByText('You changed only the Hindi words. The English words are still the old ones. Read them before you send.', { exact: true });
    await see(old);
    // The top bar covers a line that stands at the top of the page: the picture has it in the middle.
    await old.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await shot(page, look, '1b-one-language');
    expect(asked).toHaveLength(2);
    await shot(page, look, '1-his-words', card.getByRole('button', { name: 'Done editing' }));
  });

  test(`R-1391 ${look.size}: the ask box keeps the typed and the heard words`, async ({ page }) => {
    const server = await gym(page);
    await assistantOn(page, server);
    await fresh(page, look, '/');
    let scope = await openAssistant(page, look);
    const box = () => scope.getByLabel('Ask or give a task', { exact: true });
    await box().fill('Tell me:');
    await closeAssistant(page, look);
    scope = await openAssistant(page, look);
    await expect(box()).toHaveValue('Tell me:');

    // The cross of the voice screen puts the heard words after the typed ones. Nothing is asked.
    const voice = page.getByRole('dialog', { name: 'AI Assistant' });
    const speak = async () => {
      await scope.getByRole('button', { name: 'Speak a request' }).click();
      await see(voice.getByText('Listening… speak in Hindi, English or both', { exact: true }), { timeout: 15_000 });
      await page.waitForTimeout(1_600);
      await voice.getByRole('button', { name: 'Done', exact: true }).click();
      await expect(voice.getByRole('textbox')).toHaveValue('Who are my members?', { timeout: 15_000 });
    };
    await speak();
    await voice.getByRole('button', { name: 'Close', exact: true }).click();
    await expect(voice).toHaveCount(0);
    await expect(box()).toHaveValue('Tell me: Who are my members?');
    await shot(page, look, '2-heard-words', box());

    // "Cancel" drops the heard words. The box stays as it was.
    await speak();
    await voice.getByTestId('voice-cancel').click();
    await expect(voice).toHaveCount(0);
    await expect(box()).toHaveValue('Tell me: Who are my members?');
    // The same while it listens, and after the voice service failed.
    await scope.getByRole('button', { name: 'Speak a request' }).click();
    await voice.getByTestId('voice-listen-cancel').click();
    await expect(voice).toHaveCount(0);
    await page.route('**/api/assist/voice', (route) => route.fulfill({ status: 502, contentType: 'application/json', body: JSON.stringify({ reason: 'failed', error: 'Could not turn your voice into text. Try again, or type.' }) }), { times: 1 });
    await scope.getByRole('button', { name: 'Speak a request' }).click();
    await see(voice.getByText('Listening… speak in Hindi, English or both', { exact: true }), { timeout: 15_000 });
    await page.waitForTimeout(1_600);
    await voice.getByRole('button', { name: 'Done', exact: true }).click();
    await voice.getByTestId('voice-close').click();
    await expect(voice).toHaveCount(0);
    await expect(box()).toHaveValue('Tell me: Who are my members?');

    // The internet drops: the question fails, and his words are back in the box.
    let down = true;
    await page.route('**/api/assist', (route) => (down ? route.abort() : route.fallback()));
    const failed = page.waitForEvent('requestfailed', { predicate: (r) => r.url().endsWith('/api/assist'), timeout: 15_000 });
    await scope.getByRole('button', { name: 'Ask the AI Assistant' }).click();
    await failed;
    await expect(box()).toHaveValue('Tell me: Who are my members?', { timeout: 15_000 });
    down = false;

    // A sent request leaves an empty box, also after closing.
    await scope.getByRole('button', { name: 'Ask the AI Assistant' }).click();
    await see(scope.getByRole('article', { name: 'Message to your members' }), { timeout: 15_000 });
    await expect(box()).toHaveValue('');
    await closeAssistant(page, look);
    scope = await openAssistant(page, look);
    await expect(box()).toHaveValue('');
  });

  test(`R-1391 ${look.size}: a pass member who still owes money, and why a date of birth is asked`, async ({ page }) => {
    const server = await gym(page);
    const at = NOW.getTime() - 3_600_000;
    const plan = server.rows('plan')[0];
    const member = (id, fullName, phone) =>
      put(server, 'member', id, {
        fullName, phone, email: null, gender: null, dateOfBirth: null, address: null, emergencyName: null, emergencyPhone: null, joinedOn: '2026-08-01',
        photoUri: null, notes: null, batch: null, archived: false, appUserId: null, passCompany: 'FITPASS', createdAt: at, updatedAt: at,
      });
    member('mem-owes', 'Asha Verma', '+919829011001');
    member('mem-clear', 'Ravi Kumar', '+919829011002');
    put(server, 'membership', 'ms-old', {
      memberId: 'mem-owes', planId: plan.id, planName: 'Gold', priceP: 100_000, joiningFeeP: 0, listPriceP: 100_000, startsOn: '2026-08-01', endsOn: '2026-08-31',
      cancelled: false, notes: null, soldBy: null, createdAt: Date.parse('2026-08-01T10:00:00+05:30'), updatedAt: at,
    });
    await fresh(page, look, '/members/mem-owes');
    const owes = main(page).getByText('Comes with FITPASS, so no plan is needed: FITPASS pays your gym for each visit. They still owe your gym ₹1,000.', { exact: true });
    await see(owes, { timeout: 15_000 });
    await expect(main(page).getByText(/No plan and no dues/)).toHaveCount(0);
    await shot(page, look, '3-pass-owes', owes);

    // The other pass member owes nothing: the words are as before.
    await go(page, '/members/mem-clear');
    await see(main(page).getByText('Comes with FITPASS. No plan and no dues: FITPASS pays your gym for each visit.', { exact: true }), { timeout: 15_000 });
    await main(page).getByRole('button', { name: 'Edit', exact: true }).click();
    const edit = sheet(page, 'Edit member');
    const why = edit.getByText('Needed for the birthday wish.', { exact: true });
    await see(why);
    await shot(page, look, '4-date-of-birth', why);
  });

  test(`R-1391 ${look.size}: History names the message with his title and the expense with his amount`, async ({ page }) => {
    const server = await gym(page);
    const at = NOW.getTime() - 3_600_000;
    put(server, 'member', 'mem-asha', {
      fullName: 'Asha Verma', phone: '+919829011001', email: null, gender: null, dateOfBirth: null, address: null, emergencyName: null, emergencyPhone: null, joinedOn: '2026-08-01',
      photoUri: null, notes: null, batch: null, archived: false, appUserId: null, createdAt: at, updatedAt: at,
    });
    server.appMembers = [{ member_id: 'app-1', name: 'Asha Verma', phone: '+919829011001', joined_at: '2026-10-01T10:00:00Z', last_seen: '2026-10-16T10:00:00Z', orders: 0, spent_p: 0 }];
    await assistantOn(page, server, [MESSAGE, BILL]);
    await fresh(page, look, '/');
    const scope = await openAssistant(page, look);
    await scope.getByLabel('Ask or give a task', { exact: true }).fill('Do these two things');
    await scope.getByRole('button', { name: 'Ask the AI Assistant' }).click();

    // His own title, then a tap on "English", then Send.
    const message = scope.getByRole('article', { name: 'Message to your members' }).last();
    await see(message, { timeout: 15_000 });
    await message.getByRole('button', { name: 'Edit the words' }).click();
    await message.getByLabel('Title', { exact: true }).fill('Winter offer');
    await message.getByRole('button', { name: 'English', exact: true }).click();
    await message.getByRole('button', { name: /^Send now to / }).click();
    await see(message.getByText(/^Sent to 1 in the app/), { timeout: 15_000 });
    expect(server.messages[0]).toMatchObject({ title: 'Winter offer' });

    // His own amount, then Save.
    const bill = scope.getByRole('article', { name: 'Save an expense' }).last();
    await bill.getByTestId('card-change').click();
    await bill.getByLabel('Amount', { exact: true }).fill('3500');
    await bill.getByRole('button', { name: /^Save expense/ }).click();
    await see(bill.getByText('Expense saved.'), { timeout: 15_000 });

    await scope.getByRole('tab', { name: 'History', exact: true }).click();
    const history = scope.getByRole('list', { name: 'History', exact: true });
    await see(history.getByText(/Message: Winter offer/).first(), { timeout: 15_000 });
    await see(history.getByText(/Expense ₹3,500/).first());
    await expect(history).not.toContainText(/New year offer|₹3,200/);
    await shot(page, look, '6-history', history);
  });

  test(`R-1391 ${look.size}: Branding says to turn on the member app first`, async ({ page }) => {
    await browserOnlyGym(page);
    await fresh(page, look, '/settings/branding');
    const title = main(page).getByRole('heading', { name: 'Turn on the member app first', exact: true });
    await see(title, { timeout: 15_000 });
    await see(main(page).getByRole('button', { name: 'Turn on the shop', exact: true }));
    await shot(page, look, '5-member-app-first', title);
  });
}

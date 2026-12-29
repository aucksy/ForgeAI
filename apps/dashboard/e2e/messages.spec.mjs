// Messages & offers step 1 (22 Oct 2026; docs/overhaul/research/R-offers-notices.md §8): the owner
// sends a ready message to a group — the blanks filled with boxes, in English and Hindi — on
// WhatsApp one by one (remembered after a reload, started again when the words change), and in the
// app. On a 360px phone, the narrowest a front desk is likely to use.
import { expect, test } from '@playwright/test';

import { expectFitsPhone, open, openApp, see, sheet, startDemo, startOnlineGym } from './support.mjs';

test.use({ viewport: { width: 360, height: 780 } });

test('J35c R-195: from the 3rd app message of the day a calm line shows above "Send in the app"; sending still works', async ({ page }, testInfo) => {
  const server = await openApp(page);
  server.appMembers = [
    { member_id: 'app-1', name: 'App One', phone: '+919000000001', joined_at: '2026-10-01T10:00:00Z', last_seen: '2026-10-16T10:00:00Z', orders: 0, spent_p: 0 },
  ];
  // One message already sent today (07:00 India time), with the server's quiet mark (0042 live).
  const earlier = (n, hour) => ({
    id: `old-${n}`, kind: 'announcement', title: `Earlier news ${n}`, body: '', createdAt: `2026-10-17T0${hour}:00:00+05:30`,
    recipients: 1, seen: 0, withdrawn: false, sendAt: null, toGroup: false, quiet: false,
  });
  server.messages = [earlier(1, 7)];
  await startDemo(page);
  await open(page, 'Messages & offers');
  await page.getByRole('group', { name: 'Kind of message' }).getByRole('button', { name: 'Write my own' }).tap();
  await page.getByLabel('Title', { exact: true }).fill('Water cooler fixed');
  const send = page.getByRole('button', { name: 'Send in the app' });
  await expect(send).toBeEnabled();
  // The 2nd message of the day: no line.
  await expect(page.getByTestId('message-nudge')).toHaveCount(0);

  // A 2nd one already went (one taken back does not count): this is the 3rd.
  server.messages = [earlier(2, 8), { ...earlier(3, 9), withdrawn: true }, earlier(1, 7)];
  await page.reload();
  await open(page, 'Messages & offers');
  await page.getByRole('group', { name: 'Kind of message' }).getByRole('button', { name: 'Write my own' }).tap();
  await page.getByLabel('Title', { exact: true }).fill('Water cooler fixed');
  const line = page.getByTestId('message-nudge');
  await expect(line).toHaveText(
    'This is your 3rd message today, so members get it in the app without a phone pop-up. Members who get many messages start to ignore them.',
  );
  await expect(send).toBeEnabled();
  await line.scrollIntoViewIfNeeded();
  await expectFitsPhone(page, 'with the calm line');
  const shot = process.env.NUDGE_SHOT || testInfo.outputPath('message-nudge-phone.png');
  await page.screenshot({ path: shot });

  // Sending is still allowed; the Sent list marks it "No phone pop-up".
  await send.tap();
  await expect(page.getByTestId('message-send-yes')).toHaveText('Yes, send');
  await page.getByTestId('message-send-yes').tap();
  await expect(page.getByText('Sent to 1 member in the app.')).toBeVisible();
  await expect(page.getByTestId('message-nudge')).toHaveCount(0);
  expect(server.messages[0].quiet).toBe(true);
  await expect(page.getByText('No phone pop-up', { exact: true })).toHaveCount(1);
});

/** The "Closed for a festival" boxes, filled the way an owner would. */
async function fillClosedForDiwali(page, openAt = '06:00') {
  await page.getByLabel('Closed on', { exact: true }).fill('2026-11-08');
  await page.getByLabel('Festival', { exact: true }).selectOption('diwali');
  await page.getByLabel('Open again on', { exact: true }).fill('2026-11-09');
  await page.getByLabel('Open again at', { exact: true }).fill(openAt);
}

test('J35 messages & offers: a ready message in English and Hindi, to a group, on WhatsApp one by one and in the app', async ({ page }) => {
  const context = page.context();
  // WhatsApp itself is never opened from a test: its address answers with an empty page.
  const opened = [];
  await context.route(/^https:\/\/wa\.me\//, async (route) => {
    opened.push(decodeURIComponent(route.request().url()));
    await route.fulfill({ status: 200, contentType: 'text/html', body: '<p>WhatsApp</p>' });
  });
  const server = await openApp(page);
  // Two members joined in the app (not on the gym's list): the app message reaches them.
  server.appMembers = [
    { member_id: 'app-1', name: 'App One', phone: '+919000000001', joined_at: '2026-10-01T10:00:00Z', last_seen: '2026-10-16T10:00:00Z', orders: 0, spent_p: 0 },
    { member_id: 'app-2', name: 'App Two', phone: '+919000000002', joined_at: '2026-10-02T10:00:00Z', last_seen: '2026-10-16T10:00:00Z', orders: 0, spent_p: 0 },
  ];
  await startDemo(page);

  // ---- Today's nudge opens the ready message with its group picked.
  const nudge = page.getByRole('button', { name: /^Remind them: \d+ plans? ends? in the next 7 days$/ });
  await expect(nudge).toBeVisible();
  const ending = Number(/(\d+)/.exec((await nudge.getAttribute('aria-label')) ?? '')?.[1]);
  expect(ending).toBeGreaterThan(1);
  await nudge.tap();
  await expect(page.getByRole('heading', { name: 'Messages & offers', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Plan ending', pressed: true })).toBeVisible();
  await expect(page.getByRole('main')).toContainText(`Plans ending within 7 days: ${ending} members.`);
  await expectFitsPhone(page, 'on a personal message');

  // ---- The old Shop -> Messages address still lands here; the page is in More.
  await page.goto('./#/shop/messages');
  await expect(page.getByRole('heading', { name: 'Messages & offers', exact: true })).toBeVisible();
  await open(page, 'Messages & offers');

  // ---- Pick a ready message and fill its boxes (no [brackets] to type into).
  await page.getByRole('group', { name: 'Kind of message' }).getByRole('button', { name: 'Gym news' }).tap();
  await page.getByRole('button', { name: 'Closed for a festival' }).tap();
  await page.getByRole('group', { name: 'Language of the message' }).getByRole('button', { name: 'Both' }).tap();
  await page.getByLabel('Closed on', { exact: true }).fill('2026-11-08');
  await page.getByLabel('Festival', { exact: true }).selectOption('diwali');
  await expect(page.getByText('Fill in: Open again on, Open again at.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Send in the app' })).toBeDisabled();
  await page.getByLabel('Open again on', { exact: true }).fill('2026-11-09');
  await page.getByLabel('Open again at', { exact: true }).fill('06:00');
  await expect(page.getByLabel('Title', { exact: true })).toHaveValue('Gym closed on Sunday 8 Nov / रविवार 8 नवंबर को जिम बंद रहेगा');
  await expect(page.getByLabel('Message', { exact: true })).toHaveValue(
    'The gym is closed on Sunday 8 Nov for Diwali. We open again on Monday 9 Nov at 6 am. Happy Diwali!\n\n' +
      'दिवाली के कारण रविवार 8 नवंबर को जिम बंद रहेगा। सोमवार 9 नवंबर को सुबह 6 बजे से फिर खुलेगा। दिवाली की शुभकामनाएँ!',
  );
  // The letter count warns near the server's 60: this title is exactly 60.
  await expect(page.getByText('60 of 60 letters · 0 left')).toBeVisible();
  await expectFitsPhone(page, 'with the boxes filled');

  // ---- Who gets it: a smaller group. The app message would still reach everyone: said plainly.
  await page.getByLabel('Group', { exact: true }).selectOption('ending7');
  await expect(page.getByText('In the app this goes to everyone; for just this group, use WhatsApp.')).toBeVisible();
  await expect(page.getByRole('main')).toContainText(`In this group: ${ending} members.`);
  // Everyone with a plan running today: a long list for the WhatsApp queue.
  await page.getByLabel('Group', { exact: true }).selectOption('active');
  await expect(page.getByText('In the app this goes to everyone; for just this group, use WhatsApp.')).toBeVisible();

  // ---- WhatsApp one by one, A to Z: open, then skip, then close.
  const waButton = page.getByRole('button', { name: /^WhatsApp one by one \(\d+\)$/ });
  const total = Number(/\((\d+)\)/.exec((await waButton.textContent()) ?? '')?.[1]);
  expect(total).toBeGreaterThan(3);
  await waButton.tap();
  const queue = sheet(page, 'WhatsApp one by one');
  await expect(queue.getByText(new RegExp(`^1 of ${total}: `))).toBeVisible();
  await expectFitsPhone(page, 'in the WhatsApp list');
  const link = queue.getByRole('link', { name: /^Open WhatsApp for / });
  const first = ((await link.getAttribute('aria-label')) ?? '').replace('Open WhatsApp for ', '');
  const href = decodeURIComponent((await link.getAttribute('href')) ?? '');
  expect(href).toMatch(/^https:\/\/wa\.me\/91\d{10}\?text=/);
  expect(href).toContain('*Gym closed on Sunday 8 Nov / रविवार 8 नवंबर को जिम बंद रहेगा*');
  expect(href).toContain('दिवाली की शुभकामनाएँ!\n– Iron Temple Fitness');
  const popup = context.waitForEvent('page');
  await link.tap();
  await (await popup).close();
  expect(opened).toHaveLength(1);
  expect(opened[0]).toBe(href); // the member shown, never the next one
  await expect(queue.getByText(new RegExp(`^2 of ${total}: `))).toBeVisible();
  await expect(queue.getByText(/^1 done so far/)).toBeVisible();
  await queue.getByRole('button', { name: /^Skip / }).tap();
  await expect(queue.getByText(new RegExp(`^3 of ${total}: `))).toBeVisible();
  await queue.getByRole('button', { name: 'Done', exact: true }).tap();
  await expect(queue).toBeHidden();
  await expect(page.getByText(`1 of ${total} done on WhatsApp for this message.`)).toBeVisible();

  // ---- A reload keeps who was done for the same words (and the language picked).
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Messages & offers', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Closed for a festival' }).tap();
  await expect(page.getByRole('group', { name: 'Language of the message' }).getByRole('button', { name: 'Both' })).toHaveAttribute('aria-pressed', 'true');
  await fillClosedForDiwali(page);
  await page.getByLabel('Group', { exact: true }).selectOption('active');
  await expect(page.getByText(`1 of ${total} done on WhatsApp for this message.`)).toBeVisible();
  await waButton.tap();
  // It opens at the first one not done: the one skipped.
  await expect(queue.getByText(new RegExp(`^2 of ${total}: `))).toBeVisible();
  await expect(queue.getByText(/^1 done so far/)).toBeVisible();
  await queue.getByRole('button', { name: 'Back' }).tap();
  await expect(queue.getByText(`1 of ${total}: ${first} · done`)).toBeVisible();
  await queue.getByRole('button', { name: 'Done', exact: true }).tap();

  // ---- New words start the list again.
  await page.getByLabel('Open again at', { exact: true }).fill('07:00');
  await expect(page.getByText('Opens your own WhatsApp with the words typed in. It costs nothing.')).toBeVisible();
  await waButton.tap();
  await expect(queue.getByText(new RegExp(`^1 of ${total}: ${first}$`))).toBeVisible();
  await expect(queue.getByText(/^0 done so far/)).toBeVisible();
  await queue.getByRole('button', { name: 'Done', exact: true }).tap();

  // ---- In the app: to everyone; "In the app: 2 members", then sent and listed.
  await page.getByLabel('Group', { exact: true }).selectOption('everyone');
  await expect(page.getByText('In the app this goes to everyone; for just this group, use WhatsApp.')).toBeHidden();
  await expect(page.getByRole('main')).toContainText(/In the app: \d+ members\. Not in the app: \d+\./);
  await page.getByRole('button', { name: 'Send in the app' }).tap();
  await expect(page.getByText('Goes to 2 members in the app. Send now?')).toBeVisible();
  await page.getByTestId('message-send-yes').tap();
  await expect(page.getByText('Sent to 2 members in the app.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Send in the app' })).toBeHidden();
  // R-946: the Messages page sends its once-only id; this server (before 0025) has no such call, so the page resends
  // the old call once. Only the call the server took counts.
  const tried = server.log.filter((c) => c.fn === 'owner_send_message');
  expect(tried[0].args.p_once).toMatch(/^[A-Za-z0-9]{16}-[0-9a-f]{8}$/);
  const sent = tried.filter((c) => !c.refused);
  expect(sent).toHaveLength(1);
  expect(sent[0].args.p_kind).toBe('closed');
  expect(sent[0].args.p_title).toBe('Gym closed on Sunday 8 Nov / रविवार 8 नवंबर को जिम बंद रहेगा');
  expect(sent[0].args.p_body).toContain('सुबह 7 बजे से फिर खुलेगा।');
  await expect(page.getByRole('button', { name: 'Take back Gym closed on Sunday 8 Nov / रविवार 8 नवंबर को जिम बंद रहेगा' })).toBeVisible();
  await expectFitsPhone(page, 'after sending');
});

test('J35d R-1253: a message to a group keeps its WhatsApp button after a reload, for that group only', async ({ page }) => {
  const server = await openApp(page);
  server.offerServer = true;
  await startDemo(page);
  await open(page, 'Messages & offers');
  const write = async () => {
    await page.getByRole('group', { name: 'Kind of message' }).getByRole('button', { name: 'Write my own' }).tap();
    await page.getByLabel('Title', { exact: true }).fill('Morning batch starts at 7');
    await page.getByLabel('Group', { exact: true }).selectOption('active');
  };
  await write();
  // Nobody has the app yet: the whole group is on the WhatsApp list. Its first member gets the app.
  const waButton = page.getByRole('button', { name: /^WhatsApp one by one \(\d+\)$/ });
  await expect(waButton).toBeEnabled();
  const total = Number(/\((\d+)\)/.exec((await waButton.textContent()) ?? '')?.[1]);
  expect(total).toBeGreaterThan(3);
  await waButton.tap();
  const queue = sheet(page, 'WhatsApp one by one');
  const href = (await queue.getByRole('link', { name: /^Open WhatsApp for / }).getAttribute('href')) ?? '';
  const phone = /wa\.me\/(91\d{10})/.exec(href)?.[1];
  expect(phone).toBeTruthy();
  server.appMembers = [{ member_id: 'app-1', name: 'App One', phone: `+${phone}`, joined_at: '2026-10-01T10:00:00Z', last_seen: '2026-10-16T10:00:00Z', orders: 0, spent_p: 0 }];
  await page.reload();
  await open(page, 'Messages & offers');
  await write();
  await expect(page.getByRole('main')).toContainText('In the app: 1 member of this group.');
  await page.getByRole('button', { name: 'Send in the app' }).tap();
  await page.getByTestId('message-send-yes').tap();
  await see(page.getByText('Sent to 1 member in the app.'));
  // The live server marks an announcement to one app member "person" (0198), also when a group was picked.
  server.messages[0].apart = 'person';
  expect(server.messages[0].toGroup).toBe(true);

  await page.reload();
  await open(page, 'Messages & offers');
  const left = page.getByRole('button', { name: `${total - 1} without the app: send on WhatsApp: Morning batch starts at 7`, exact: true });
  await see(left);
  await expect(left).toHaveAttribute('data-testid', 'sent-whatsapp');
  await see(page.getByText('To a group', { exact: true }));
  await expect(page.getByText('To one member', { exact: true })).toHaveCount(0);
  await see(page.getByText(`0 of ${total - 1} done on WhatsApp. This counts only what was sent from this phone or computer.`));
  await expectFitsPhone(page, 'R-1253 a group message in the Sent list');
  await left.tap();
  await see(queue.getByText(new RegExp(`^1 of ${total - 1}: `)));
});

test('the message "Couple and family" is not offered', async ({ page }) => {
  const server = await openApp(page);
  server.offerServer = true;
  server.appMembers = [
    { member_id: 'app-1', name: 'App One', phone: '+919000000001', joined_at: '2026-10-01T10:00:00Z', last_seen: '2026-10-16T10:00:00Z', orders: 0, spent_p: 0 },
  ];
  // Planned before the message was hidden: it still goes out, and can still be cancelled.
  server.messages = [
    { id: 'old-1', kind: 'offer', title: 'Couple and family offer', body: 'Ask at the desk.', createdAt: '2026-10-16T09:00:00+05:30', recipients: 1, seen: 0, withdrawn: false, sendAt: '2026-10-18T09:00:00+05:30', toGroup: false, quiet: false },
  ];
  const cancelled = [];
  await page.route(/\/rest\/v1\/rpc\/owner_withdraw_message/, (route) => {
    cancelled.push(route.request().postDataJSON().p_message);
    return route.fulfill({ status: 200, contentType: 'application/json', body: 'null' });
  });
  await startOnlineGym(page);
  await open(page, 'Messages & offers');
  const kind = page.getByRole('group', { name: 'Kind of message' });
  const ready = page.getByRole('group', { name: 'Ready messages' });
  const title = page.getByLabel('Title', { exact: true });
  await kind.getByRole('button', { name: 'Offers' }).tap();
  await expect(ready.getByRole('button')).toHaveCount(5);
  await expect(ready.getByRole('button', { name: 'Couple and family' })).toHaveCount(0);
  await expectFitsPhone(page, 'on Offers');
  await ready.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'e2e/.results/uat/small-2c-phone-offers.png', animations: 'disabled' });

  // Still works: another offer opens with its boxes.
  await ready.getByRole('button', { name: 'Festival offer' }).tap();
  await expect(page.getByLabel('Join or renew by', { exact: true })).toHaveCount(1);
  await expect(title).toHaveCount(1);

  // The planned message.
  await expect(page.getByRole('main')).toContainText('Goes out 18 Oct 2026, 9:00 am · 1 member');
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Cancel Couple and family offer' }).tap();
  await expect.poll(() => cancelled).toEqual(['old-1']);
  await expect(page.getByRole('button', { name: 'Cancel Couple and family offer' })).toHaveCount(0);
  await expect(page.getByRole('main')).toContainText('It was planned for 18 Oct 2026, 9:00 am. It will not go out.');
  await expect(page.getByRole('main')).not.toContainText('Goes out 18 Oct 2026, 9:00 am');

  // An old address of the hidden message: the page opens, with nothing picked.
  await page.evaluate(() => {
    window.location.hash = '/messages/family';
  });
  await page.reload();
  await expect(kind.getByRole('button', { name: 'Gym news', pressed: true })).toHaveCount(1, { timeout: 15_000 });
  await expect(ready.getByRole('button', { pressed: true })).toHaveCount(0);
  await expect(title).toHaveCount(0);

  // Still works: the owner's own words.
  await kind.getByRole('button', { name: 'Write my own' }).tap();
  await title.fill('Water cooler fixed');
  await page.getByRole('button', { name: 'Send in the app' }).tap();
  await page.getByTestId('message-send-yes').tap();
  await expect(page.getByRole('status').filter({ hasText: 'Sent to 1 member in the app.' })).toHaveCount(1);
});

test('R-1399: "Longer plan saves money" waits while the saving is higher than the gym\'s own prices give', async ({ page }) => {
  const server = await openApp(page);
  server.appMembers = [
    { member_id: 'app-1', name: 'App One', phone: '+919000000001', joined_at: '2026-10-01T10:00:00Z', last_seen: '2026-10-16T10:00:00Z', orders: 0, spent_p: 0 },
  ];
  await startDemo(page);
  await open(page, 'Messages & offers');
  await page.getByRole('group', { name: 'Kind of message' }).getByRole('button', { name: 'Offers' }).tap();
  await page.getByRole('group', { name: 'Ready messages' }).getByRole('button', { name: 'Longer plan saves money' }).tap();
  const saving = page.getByLabel('Saving (₹)', { exact: true });
  const line = page.getByText(/^3 months of “Monthly” cost/);
  const app = page.getByRole('button', { name: 'Send in the app' });
  const whatsApp = page.getByRole('button', { name: /^WhatsApp one by one/ });
  await page.getByLabel('Months', { exact: true }).fill('3');
  await page.getByLabel('Price (₹)', { exact: true }).fill('3300');
  await saving.fill('900');
  await page.getByLabel('Till', { exact: true }).fill('2026-11-15');
  // The demo gym's Monthly plan costs ₹1,200: 3 months are ₹3,600.
  await expect(line).toHaveText('3 months of “Monthly” cost ₹3,600. For ₹3,300 a member saves ₹300, not ₹900. Change the saving.');
  await expect(app).toBeDisabled();
  await expect(whatsApp).toBeDisabled();
  await line.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await expectFitsPhone(page, 'R-1399 with the line');
  await page.screenshot({ path: 'e2e/.results/uat/r1399-phone-saving.png', animations: 'disabled' });

  await page.getByLabel('Price (₹)', { exact: true }).fill('3600');
  await expect(line).toHaveText('3 months of “Monthly” cost ₹3,600, so a price of ₹3,600 saves nothing. Change the price or the months.');

  // The right numbers: the line goes, and both buttons work.
  await page.getByLabel('Price (₹)', { exact: true }).fill('3300');
  await saving.fill('300');
  await expect(line).toHaveCount(0);
  await expect(app).toBeEnabled();
  await expect(whatsApp).toBeEnabled();

  // Words changed by hand: a higher saving there is held too, and a new number in the box does not take the line away.
  const message = page.getByLabel('Message', { exact: true });
  const right = await message.inputValue();
  await message.fill(right.replace('₹300', '₹900'));
  await expect(line).toHaveText('3 months of “Monthly” cost ₹3,600. For ₹3,300 a member saves ₹300, not ₹900. Change it in the message.');
  await saving.fill('200');
  await expect(line).toHaveCount(1);
  await expect(app).toBeDisabled();
  await message.fill(right);
  await expect(line).toHaveCount(0);
  await expect(app).toBeEnabled();
});

/**
 * F484 (openspec/changes/receipt-link-on-whatsapp, design D10 and D11): the desk's "Send on WhatsApp" sends a short message
 * with one private link. The real panel, a made-up gym on our server, at 360x800 and at 1280x800: the three places of the
 * button, every state of its table, and the member's number corrected here or at another desk.
 * Pictures: e2e/.results/uat/f484-<size>-*.png. The messages as WhatsApp would open them: f484-<size>-*.txt.
 * The member's own page: f484-receipt-page.spec.mjs.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { LOGO, paymentRow, putGym, saveOnServer } from './f484-data.mjs';
import { NOW, TODAY, expectFitsPhone, formNext, openApp, personSteps, requestOpensAt, see, settle, sheet, startOnlineGym, toCheck, wait } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
const PNG = readFileSync(new URL('./fixtures/logo-white-box.png', import.meta.url));

const TEXT_LINE = 'The receipt link is not ready yet. Wait a few seconds for it, or tap the button now to send the receipt as plain text.';
const readyLine = (name) => `This sends ${name} a short message with a link to the full receipt. Anyone with the link can open it, without signing in, until 14 Jan 2027.`;
const linkOf = (made) => `https://app.mettleup.fit/r#${made.ticket}`;

const go = (page, path) => page.evaluate((p) => { window.location.hash = p; }, path);
const main = (page) => page.getByRole('main');
const making = (page) => page.getByTestId('f484-making');
const note = (page) => page.getByTestId('f484-send-note');
const sendOnReceipt = (page) => main(page).getByRole('link', { name: 'Send on WhatsApp', exact: true });
const linkCalls = (server) => server.log.filter((c) => c.fn === 'owner_receipt_link');

/** Holds one server call until the returned function is called. The call then gets the pretend server's own answer. */
async function hold(page, fn) {
  let release;
  const gate = new Promise((done) => { release = done; });
  await page.context().route(new RegExp(`/rest/v1/rpc/${fn}(\\?|$)`), async (route) => {
    await gate;
    await route.fallback();
  });
  return release;
}

/** Whom WhatsApp opens on, and the words. `name`: also kept as a text file. */
async function message(link, name) {
  const url = new URL(await link.getAttribute('href'));
  const text = url.searchParams.get('text') ?? '';
  if (name) writeFileSync(`${DIR}/${name}.txt`, text);
  return { to: `${url.origin}${url.pathname}`, text };
}

async function openReceipt(page, id) {
  await go(page, `/receipts/${id}`);
  await expect(page.getByTestId('receipt-paper')).toContainText(paymentRow(id).receiptNo, { timeout: 15_000 });
}

for (const [size, viewport] of [['phone', { width: 360, height: 800 }], ['computer', { width: 1280, height: 800 }]]) {
  test.describe(`F484 on a ${size}`, () => {
    // The set-up helpers walk the phone's tab bar, so every test starts at phone width and widens after it (as R-978).
    test.use({ viewport: { width: 360, height: 800 } });

    const shot = async (page, name) => {
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: `${DIR}/f484-${size}-${name}.png`, fullPage: true });
    };

    async function gym(page, { links = true } = {}) {
      await page.context().route(LOGO, (r) => r.fulfill({ body: PNG, contentType: 'image/png' }));
      const server = await openApp(page);
      await startOnlineGym(page);
      server.receiptLinks = links;
      putGym(server);
      await page.setViewportSize(viewport);
      await page.reload();
      await see(page.getByRole('heading', { name: 'Today', exact: true }), { timeout: 15_000 });
      return server;
    }

    /** Members -> + Add member, up to Check and save: Monthly, ₹1,500 and the ₹500 joining fee. `received`: else all of it. */
    async function addWithPlan(page, { name, phone, received }) {
      await go(page, '/members');
      await see(page.getByRole('heading', { name: 'Members', exact: true }), { timeout: 15_000 });
      await page.getByRole('button', { name: '+ Add member' }).first().tap();
      const s = sheet(page, 'Add member');
      await personSteps(s, { name, phone });
      await s.getByRole('radio', { name: 'Monthly' }).tap();
      await formNext(s);
      if (received) await s.getByLabel('Received now').fill(received);
      else await s.getByTestId('sale-full').tap();
      await toCheck(s);
      return s;
    }

    test(`${size}: the Receipt screen sends the short message, one link for one receipt, and nothing new is printed`, async ({ page }) => {
      const server = await gym(page);
      await openReceipt(page, 'part');
      await expect(note(page)).toHaveText(readyLine('Sita'), { timeout: 15_000 });
      expect(server.madeLinks).toHaveLength(1);
      expect(server.madeLinks[0]).toMatchObject({ paymentId: 'part', endsOn: '2027-01-14' });
      const part = await message(sendOnReceipt(page), `f484-${size}-message-part-paid`);
      expect(part.to).toBe('https://wa.me/919829011111');
      expect(part.text.split('\n')).toEqual([
        'Hi Sita, we received your ₹2,000 on 17 Oct 2026 (UPI). Receipt no. 2026-27/0042.',
        'Your plan: Quarterly, 17 Oct 2026 to 16 Jan 2027.',
        '₹1,500 is still due on this plan. You can pay it by UPI when you open the receipt.',
        `Open your full receipt here: ${linkOf(server.madeLinks[0])}`,
        'Anyone with this link can see your receipt, so keep it private. It works until 14 Jan 2027.',
        'Thank you!',
        '– Shakti Gym',
      ]);
      // A real link in a new tab: one tap, and no pop-up warning.
      await expect(sendOnReceipt(page)).toHaveAttribute('target', '_blank');
      await expectFitsPhone(page, 'on the receipt with its link');
      await see(note(page));
      await shot(page, '1-receipt-ready');

      // On paper: neither the new line nor the button.
      await page.emulateMedia({ media: 'print' });
      await expect(note(page)).toBeHidden();
      await expect(sendOnReceipt(page)).toBeHidden();
      await page.emulateMedia({ media: null });
      await see(note(page));

      // Paid in full: no word about money that is due.
      await openReceipt(page, 'full');
      await expect(note(page)).toHaveText(readyLine('Riya'), { timeout: 15_000 });
      const full = await message(sendOnReceipt(page), `f484-${size}-message-paid-in-full`);
      expect(full.text.split('\n')).toEqual([
        'Hi Riya, we received your ₹12,000 on 17 Oct 2026 (Card). Receipt no. 2026-27/0043.',
        'Your plan: Yearly, 17 Oct 2026 to 16 Oct 2027.',
        `Open your full receipt here: ${linkOf(server.madeLinks[1])}`,
        'Anyone with this link can see your receipt, so keep it private. It works until 14 Jan 2027.',
        'Thank you!',
        '– Shakti Gym',
      ]);

      // The first receipt again, in the same tab: the same link, and no second call.
      await openReceipt(page, 'part');
      await expect(note(page)).toHaveText(readyLine('Sita'));
      expect((await message(sendOnReceipt(page))).text).toBe(part.text);
      expect(linkCalls(server).filter((c) => c.args.p_payment === 'part')).toHaveLength(1);

      // A cancelled receipt has no button and asks for no link.
      await openReceipt(page, 'void');
      await expect(page.getByTestId('receipt-paper')).toContainText('Cancelled: this receipt does not count');
      await expect(sendOnReceipt(page)).toHaveCount(0);
      await expect(note(page)).toHaveCount(0);
      expect(linkCalls(server).filter((c) => c.args.p_payment === 'void')).toHaveLength(0);
    });

    test(`${size}: a slow server: the grey button, then the plain message, then the link by itself`, async ({ page }) => {
      const server = await gym(page);
      const answer = await hold(page, 'owner_receipt_link');
      await openReceipt(page, 'part');
      await see(making(page));
      await expect(making(page)).toBeDisabled();
      await expect(making(page)).toHaveText('Making the receipt link…');
      await expect(sendOnReceipt(page)).toHaveCount(0);
      await shot(page, '2-receipt-making-the-link');
      // 4 seconds with no answer: the desk can send, as plain text.
      await expect(note(page)).toHaveText(TEXT_LINE, { timeout: 15_000 });
      await expect(making(page)).toHaveCount(0);
      const plain = await message(sendOnReceipt(page), `f484-${size}-message-plain`);
      expect(plain.text).toContain('Plan total: ₹4,500');
      expect(plain.text).not.toContain('/r#');
      await shot(page, '3-receipt-link-not-ready');
      answer();
      await expect(note(page)).toHaveText(readyLine('Sita'), { timeout: 15_000 });
      expect((await message(sendOnReceipt(page))).text).toContain(linkOf(server.madeLinks[0]));
      expect(server.madeLinks).toHaveLength(1);
    });

    test(`${size}: a server fault sends plain text and asks again; no function or too many links is exactly as before`, async ({ page }) => {
      const server = await gym(page);
      server.receiptLinkError = 'FAULT';
      await openReceipt(page, 'part');
      await expect(note(page)).toHaveText(TEXT_LINE, { timeout: 15_000 });
      const plain = (await message(sendOnReceipt(page))).text;
      expect(plain).not.toContain('/r#');
      server.receiptLinkError = null;
      await wait(page, 15_000);
      await expect(note(page)).toHaveText(readyLine('Sita'), { timeout: 15_000 });
      expect(server.madeLinks).toHaveLength(1);

      // More than 1000 links today: no link will come, so no line promises one.
      server.receiptLinkError = 'TOO_MANY';
      await openReceipt(page, 'pt');
      await see(sendOnReceipt(page));
      await expect(note(page)).toHaveCount(0);
      expect((await message(sendOnReceipt(page))).text).not.toContain('/r#');

      // The database step is not live: the same words as the plain message, no new line, and only one question.
      server.receiptLinkError = null;
      server.receiptLinks = false;
      await page.reload();
      await openReceipt(page, 'part');
      await see(sendOnReceipt(page));
      await expect(note(page)).toHaveCount(0);
      expect((await message(sendOnReceipt(page))).text).toBe(plain);
      await shot(page, '4-receipt-as-before');
      const asked = linkCalls(server).length;
      await openReceipt(page, 'full');
      await see(sendOnReceipt(page));
      await expect(note(page)).toHaveCount(0);
      expect(linkCalls(server)).toHaveLength(asked);
    });

    test(`${size}: another desk cancelled the receipt, or corrected the number: nothing goes to the wrong place`, async ({ page }) => {
      const server = await gym(page);
      // This screen has not heard of the other desk yet: its reads are held.
      await settle(page);
      const read = await hold(page, 'crm_pull');
      saveOnServer(server, 'payment', 'full', { voided: true, voidReason: 'Typed twice' });
      saveOnServer(server, 'member', 'm1', { phone: '+919829022222' });

      await openReceipt(page, 'full');
      await expect.poll(() => linkCalls(server).filter((c) => c.args.p_payment === 'full').length).toBe(1);
      await expect(making(page)).toHaveCount(0);
      await expect(sendOnReceipt(page)).toHaveCount(0);
      await expect(note(page)).toHaveText('This receipt was just cancelled at another desk. Do not give it to the member.');
      await expect(main(page).getByRole('button', { name: 'Print' }), 'no paper of a cancelled receipt').toHaveCount(0);
      await see(note(page));
      await shot(page, '5-receipt-cancelled-by-another-desk');

      await openReceipt(page, 'part');
      await expect(note(page)).toHaveText('This member\'s mobile number was just changed. The new number shows here in a few seconds, and then "Send on WhatsApp" comes back.', { timeout: 15_000 });
      await expect(sendOnReceipt(page)).toHaveCount(0);
      expect(server.madeLinks, 'no link for the old number').toEqual([]);
      await see(note(page));
      await shot(page, '6-receipt-number-changed');

      read();
      await expect(note(page)).toHaveText(readyLine('Sita'), { timeout: 25_000 });
      const m = await message(sendOnReceipt(page));
      expect(m.to).toBe('https://wa.me/919829022222');
      expect(server.madeLinks.map((l) => l.phone)).toEqual(['+919829022222']);
      expect(m.text).toContain(linkOf(server.madeLinks[0]));
    });

    test(`${size}: the Saved step, then the number corrected on the member's page before the tap`, async ({ page }) => {
      const server = await gym(page);
      const s = await addWithPlan(page, { name: 'Meena Joshi', phone: '98290 41122', received: '1000' });
      await s.getByTestId('member-form-save').tap();
      const saved = page.getByTestId('r995-saved');
      await see(saved, { timeout: 15_000 });
      await expect(note(page)).toHaveText(readyLine('Meena'), { timeout: 15_000 });
      const first = await message(saved.getByTestId('r978-joined-whatsapp'), `f484-${size}-message-saved-step`);
      expect(first.to).toBe('https://wa.me/919829041122');
      expect(server.madeLinks).toHaveLength(1);
      expect(first.text).toContain(linkOf(server.madeLinks[0]));
      expect(first.text).toContain('₹1,000 is still due on this plan. You can pay it by UPI when you open the receipt.');
      await expectFitsPhone(page, 'on the Saved step');
      await shot(page, '7-saved-step');

      // The short note on the member's page has the same message, with the same link.
      await saved.getByTestId('r995-saved-open-page').tap();
      const joined = page.getByTestId('r978-joined-note');
      await see(joined);
      await expect(note(page)).toHaveText(readyLine('Meena'));
      expect((await message(joined.getByTestId('r978-joined-whatsapp'))).text).toBe(first.text);
      expect(server.madeLinks).toHaveLength(1);
      await expectFitsPhone(page, 'on the member with the short note');
      await shot(page, '8-member-short-note');

      // The desk sees a wrong number and corrects it here: the message goes to the new one, with a link made for it.
      await main(page).getByRole('button', { name: 'Edit', exact: true }).tap();
      const edit = sheet(page, 'Edit member');
      await edit.getByLabel('Mobile number').fill('98290 43344');
      await edit.getByRole('button', { name: 'Save changes' }).tap();
      await expect(edit).toBeHidden({ timeout: 15_000 });
      const send = joined.getByTestId('r978-joined-whatsapp');
      await expect(send).toHaveAttribute('href', /^https:\/\/wa\.me\/919829043344\?/, { timeout: 15_000 });
      await expect(note(page)).toHaveText(readyLine('Meena'), { timeout: 15_000 });
      const next = await message(send);
      expect(server.madeLinks.map((l) => l.phone.slice(-10))).toEqual(['9829041122', '9829043344']);
      expect(next.text).toContain(linkOf(server.madeLinks[1]));
      expect(next.text, 'the old link').not.toContain(server.madeLinks[0].ticket);
    });

    test(`${size}: an approved online request sends the short message too`, async ({ page }) => {
      const server = await gym(page);
      // What 0077 self_join_send writes.
      const id = 'join-0a1b2c3d4e5f60718293a4b5c6d7e8f9';
      const at = NOW.getTime();
      saveOnServer(server, 'enquiry', id, {
        id, gymId: server.gym.gymId, name: 'Neha Singh', phone: '+919000077031', interest: 'Joined online: Monthly, starts 20 Oct. Pays at the desk.', followUpOn: TODAY,
        status: 'open', memberId: null, source: null, createdAt: at, updatedAt: at,
        selfJoin: {
          v: 1, name: 'Neha Singh', gender: 'female', planId: 'pl1', planName: 'Monthly', durationUnit: 'month', durationCount: 1,
          priceP: 150000, joiningFeeP: 50000, totalP: 200000, startsOn: '2026-10-20', pay: 'desk', paid: false,
          phoneChecked: true, lang: 'en', consents: { adultAt: at, healthAt: at, wording: '2026-11-14' }, at,
        },
      });
      await page.reload();
      await go(page, '/enquiries');
      const make = main(page).getByRole('button', { name: 'Make Neha Singh a member' });
      await see(make, { timeout: 15_000 });
      await make.tap();
      const req = sheet(page, 'Membership request');
      await see(req.getByTestId('r978-decline'));
      // R-1189: number, name and plan are known from her request, so the form opens at the payment.
      await requestOpensAt(req, 'payment');
      await req.getByLabel('Received now').fill('2000');
      await toCheck(req);
      await req.getByTestId('member-form-save').tap();
      const saved = page.getByTestId('r995-saved');
      await see(saved, { timeout: 15_000 });
      await expect(note(page)).toHaveText(readyLine('Neha'), { timeout: 15_000 });
      const m = await message(saved.getByTestId('r978-joined-whatsapp'), `f484-${size}-message-approved-request`);
      expect(m.to).toBe('https://wa.me/919000077031');
      expect(m.text).toContain('Your plan: Monthly, 20 Oct 2026 to 19 Nov 2026.');
      expect(m.text).toContain(linkOf(server.madeLinks[0]));
      expect(m.text).not.toContain('still due');
      await shot(page, '9-approved-request');
    });

    test(`${size}: no internet: no button on the receipt, plain text on the Saved step, and the link once it is sent`, async ({ page }) => {
      const server = await gym(page);
      // This device's own receipt series, claimed when a form that takes money opens: without it no payment is kept offline.
      const s = await addWithPlan(page, { name: 'Tara Bai', phone: '98290 45566' });
      await expect.poll(() => [...server.records.keys()].some((k) => k.startsWith('enquiry:deskseries-')), { timeout: 20_000 }).toBe(true);
      await settle(page);
      await page.context().setOffline(true);
      server.disconnect();
      await wait(page, 15_000);
      const bar = page.getByRole('status').filter({ hasText: 'Offline: ' });
      await expect(bar).toHaveCount(1, { timeout: 20_000 });
      await s.getByTestId('member-form-save').tap();
      const saved = page.getByTestId('r995-saved');
      await see(saved, { timeout: 20_000 });
      const send = saved.getByTestId('r978-joined-whatsapp');
      const plain = await message(send, `f484-${size}-message-no-internet`);
      expect(plain.text).toContain('Plan total: ₹2,000');
      expect(plain.text).not.toContain('/r#');
      await expect(note(page)).toHaveCount(0);
      await expect(making(page)).toHaveCount(0);
      await shot(page, '10-saved-step-no-internet');

      // The Receipt screen has no send button with no internet; Print stays.
      await openReceipt(page, 'part');
      await see(main(page).getByRole('button', { name: 'Print' }));
      await expect(sendOnReceipt(page)).toHaveCount(0);
      await expect(note(page)).toHaveCount(0);
      await see(page.getByTestId('f484-offline-note'));
      await expect(page.getByTestId('f484-offline-note')).toHaveText('There is no internet. “Send on WhatsApp” comes back when you are connected.');
      expect(server.madeLinks).toEqual([]);
      await shot(page, '11-receipt-no-internet');

      // Tara's receipt, opened before it is sent. The internet is back, but the server is too busy to save: plain text, and the line.
      const row = page.getByRole('link', { name: /2026-27\/D\d+-0001/ }).first();
      await go(page, '/money');
      await see(row, { timeout: 15_000 });
      await row.tap();
      await expect(page.getByTestId('receipt-paper')).toContainText('Tara Bai');
      let busy = true;
      await page.context().route(/\/rest\/v1\/rpc\/crm_push(\?|$)/, (r) => (busy ? r.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: 'busy' }) }) : r.fallback()));
      await page.context().setOffline(false);
      server.reconnect();
      await expect(note(page)).toHaveText(TEXT_LINE, { timeout: 25_000 });
      expect((await message(sendOnReceipt(page))).text).toBe(plain.text);
      expect(server.madeLinks).toEqual([]);
      busy = false;
      await expect(note(page)).toHaveText(readyLine('Tara'), { timeout: 25_000 });
      const sent = await message(sendOnReceipt(page), `f484-${size}-message-sent-after-no-internet`);
      expect(server.madeLinks).toHaveLength(1);
      expect(sent.text).toContain(linkOf(server.madeLinks[0]));
      expect(sent.to).toBe('https://wa.me/919829045566');
    });
  });
}

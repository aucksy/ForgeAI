/**
 * R-978 UAT (admin onboarding v2, slice 1; owner approved prototype v2 on 10 Dec 2026: "Yes, all 3"). Driven like the
 * desk on a phone (390) and a computer, with pictures in e2e/.results/uat/r978-*.png:
 *  1. Members > + Add member: ONE form, Person then Plan then Payment ("Total to pay", "Received now" filled with the
 *     total, "Goes to <UPI ID>" under UPI); the main button says what happens; "No plan now" adds the person only.
 *     The receipt keeps the UPI ID for the desk only: "Went to" on the member's payment row and on the receipt screen,
 *     never on the printed part.
 *  2. A request from the join page in Enquiries: "Decline" (not "Not interested"), a reason and a note only the team
 *     sees, the money tick for a paid request, the kind line on WhatsApp; Lost shows "Declined"; Reopen clears it.
 *  3. The same number under another name: "Is this the same person?"; "Different person" asks for their own number.
 *  4. Ask A and B: by hand and from a request go through the same steps (Person, Plan, Payment with Discount and
 *     Payment reference; More details, the joining fee box and the date closed) and end with the same note and the
 *     same receipt message on the member's page.
 * Negative: no Decline on a desk-typed enquiry; the decline line never carries the reason or the note.
 */
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { NOW, TODAY, addMember, addPlan, expectFitsPhone, noPlanNow, open, openApp, see, sheet, startOnlineGym } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });

async function shot(page, name, fullPage = true) {
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${DIR}/${name}.png`, fullPage });
}

function planIdOf(server, name) {
  const r = [...server.records.values()].find((x) => x.k === 'plan' && !x.x && x.d.name === name);
  if (!r) throw new Error(`no plan ${name}`);
  return r.id;
}

/** What 0077 self_join_send writes. `paid`: paid in the member app (the desk must give it back before a decline). */
function personSendsTheForm(server, { id, name, phone, paid = false }) {
  server.version += 1;
  const block = {
    v: 1, name, gender: 'female', planId: planIdOf(server, 'Monthly'), planName: 'Monthly', durationUnit: 'month', durationCount: 1,
    priceP: 150000, joiningFeeP: 50000, totalP: 200000, startsOn: '2026-10-20', pay: 'desk', paid,
    phoneChecked: true, lang: 'en', consents: { adultAt: NOW.getTime(), healthAt: NOW.getTime(), wording: '2026-11-14' }, at: NOW.getTime(),
  };
  const d = {
    id, gymId: server.gym.gymId, name, phone, interest: 'Joined online: Monthly, starts 20 Oct. Pays at the desk.', followUpOn: TODAY,
    status: 'open', memberId: null, source: null, selfJoin: block, createdAt: NOW.getTime(), updatedAt: NOW.getTime(),
  };
  server.records.set(`enquiry:${id}`, { k: 'enquiry', id, x: false, ver: server.version, d });
}

const go = (page, path) =>
  page.evaluate((p) => {
    window.location.hash = p;
  }, path);

async function setGymUpi(page, upi) {
  await go(page, '/settings');
  await see(page.getByLabel('Gym UPI ID (optional)'), { timeout: 15_000 });
  await page.getByLabel('Gym UPI ID (optional)').fill(upi);
  await page.getByRole('button', { name: 'Save details' }).tap();
  await see(page.getByText('Saved.'));
}

for (const size of ['phone', 'computer']) {
  test.describe(`R-978 on a ${size}`, () => {
    // The shared setup helpers (startOnlineGym, addPlan, addMember) walk the phone tab bar, so every test sets up
    // at phone width; the computer run then widens the window before the R-978 screens and moves by address.
    test.use({ viewport: { width: 390, height: 844 } });
    const tap = (l) => (size === 'phone' ? l.tap() : l.click());
    const wide = async (page) => {
      if (size === 'computer') await page.setViewportSize({ width: 1280, height: 900 });
    };
    const nav = async (page, label) => {
      if (size === 'phone') return open(page, label);
      await go(page, `/${label.toLowerCase()}`);
      await see(page.getByRole('heading', { name: label, exact: true }), { timeout: 15_000 });
    };

    test(`${size}: Add member is one form (person, plan, payment); the UPI ID is kept for the desk only`, async ({ page }) => {
      const server = await openApp(page);
      await startOnlineGym(page);
      await addPlan(page, { name: 'Monthly', price: '1500', joining: '500', months: '1' });
      await setGymUpi(page, 'shaktigym@okhdfc');
      await wide(page);

      await nav(page, 'Members');
      await tap(page.getByRole('button', { name: '+ Add member' }).first());
      const add = sheet(page, 'Add member');
      await see(add);
      await see(add.getByRole('heading', { name: 'Person' }));
      await add.getByLabel('Full name').fill('Riya Sharma');
      await add.getByLabel('Mobile number').fill('98290 41122');
      await expect(add.getByLabel('Plan', { exact: true })).toHaveValue(planIdOf(server, 'Monthly'));
      await expect(add.getByTestId('sale-total')).toContainText('₹2,000');
      // R-978 parity (row 19): Received now starts blank, as Sell does; the Due amount reminder shows until it is filled.
      await expect(add.getByLabel('Received now')).toHaveValue('');
      await see(add.getByLabel('Pay the rest by'));
      await expect(add.getByTestId('member-form-save')).toHaveText('Add member, ₹2,000 still due');
      await add.getByLabel('Received now').fill('2000');
      await expect(add.getByLabel('Pay the rest by')).toHaveCount(0);
      await add.getByLabel('Paid by').selectOption('upi');
      await expect(add.getByTestId('sale-goes-to')).toContainText('Goes to shaktigym@okhdfc.');
      await expectFitsPhone(page, 'in the one member form');
      await shot(page, `r978-${size}-1-add-member-one-form`, false);
      // Negative: "More details" is closed; the optional boxes are not in the way.
      await expect(add.getByLabel('Gender (optional)')).toHaveCount(0);
      await expect(add.getByTestId('member-form-save')).toHaveText('Add member and take ₹2,000');
      await tap(add.getByTestId('member-form-save'));
      await expect(add).toBeHidden({ timeout: 15_000 });
      await see(page.getByRole('heading', { name: 'Riya Sharma', exact: true }), { timeout: 15_000 });

      const payment = [...server.records.values()].find((r) => r.k === 'payment' && !r.x)?.d;
      expect(payment?.amountP).toBe(200000);
      expect(payment?.method).toBe('upi');
      expect(payment?.upiTo).toBe('shaktigym@okhdfc');
      const row = page.getByTestId('r978-went-to-row');
      await expect(row).toContainText('Went to shaktigym@okhdfc');
      await row.scrollIntoViewIfNeeded();
      await shot(page, `r978-${size}-2-member-page-went-to`);

      await go(page, `/receipts/${payment.id}`);
      await expect(page.getByTestId('r978-went-to')).toContainText('Went to shaktigym@okhdfc · Not shown to the member', { timeout: 15_000 });
      // Must NOT see: the printed part never carries the UPI ID the money went to.
      await expect(page.locator('.print-sheet')).not.toContainText('shaktigym@okhdfc');
      await shot(page, `r978-${size}-3-receipt-went-to`);

      // "No plan now": the person only, and the main button says just "Add member".
      await nav(page, 'Members');
      await tap(page.getByRole('button', { name: '+ Add member' }).first());
      const next = sheet(page, 'Add member');
      await next.getByLabel('Full name').fill('Kabir Rao');
      await next.getByLabel('Mobile number').fill('98290 41133');
      await tap(next.getByTestId('r978-no-plan'));
      await expect(next).toContainText('They join with no plan. You can sell one later from their page.');
      // "Pick a plan" brings the plan back; "No plan now" again.
      await tap(next.getByTestId('r978-pick-plan'));
      await expect(next.getByTestId('sale-total')).toContainText('₹2,000');
      await tap(next.getByTestId('r978-no-plan'));
      await expect(next.getByTestId('sale-total')).toHaveCount(0);
      await tap(next.getByRole('button', { name: 'Add member', exact: true }));
      await see(page.getByRole('heading', { name: 'Kabir Rao', exact: true }), { timeout: 15_000 });
      expect([...server.records.values()].filter((r) => r.k === 'membership' && !r.x)).toHaveLength(1);
    });

    test(`${size}: Decline a paid join request (reason and note for the team, the kind line for them), then Reopen`, async ({ page }) => {
      const server = await openApp(page);
      await startOnlineGym(page);
      await addPlan(page, { name: 'Monthly', price: '1500', joining: '500', months: '1' });
      const eid = 'join-7a1b2c3d4e5f60718293a4b5c6d7e8f9';
      personSendsTheForm(server, { id: eid, name: 'Neha Singh', phone: '+919000077021', paid: true });
      await page.reload();
      await wide(page);
      await go(page, '/enquiries');
      const main = page.getByRole('main');
      await expect(main).toContainText('Neha Singh', { timeout: 15_000 });
      // A request from the join page has Decline, never "Not interested".
      await expect(main.getByRole('button', { name: 'Neha Singh is not interested' })).toHaveCount(0);
      await expect(main.getByRole('button', { name: 'Decline Neha Singh’s request' })).toHaveCount(1);
      // "Keep request" changes nothing.
      await tap(main.getByTestId('r978-row-decline'));
      const dec = sheet(page, 'Decline Neha’s request?');
      await see(dec);
      await tap(dec.getByTestId('r978-decline-keep'));
      await expect(dec).toHaveCount(0);
      expect(server.records.get(`enquiry:${eid}`)?.d?.status).toBe('open');
      await tap(main.getByTestId('r978-row-decline'));
      await see(dec);
      await expect(dec.getByTestId('r978-decline-message')).toHaveText('Shakti Gym could not accept your request. Talk to the front desk if this is a mistake.');
      await expect(dec).toContainText('Neha has paid ₹2,000. Declining does not give the money back. Give it back from your payment app first.');
      await tap(dec.getByRole('button', { name: 'Not a real request' }));
      await dec.getByLabel('Note (only your team sees this)').fill('Number belongs to a staff member');
      // The money tick comes first.
      await expect(dec.getByTestId('r978-decline-confirm')).toBeDisabled();
      await tap(dec.getByRole('checkbox', { name: 'I gave ₹2,000 back to the member' }));
      await expectFitsPhone(page, 'in Decline');
      await shot(page, `r978-${size}-4-decline-sheet`, false);
      await tap(dec.getByTestId('r978-decline-confirm'));

      const done = sheet(page, 'Declined');
      await expect(done).toContainText('Declined. Your reason and note stay with your team. Tell Neha with the kind message on WhatsApp.', { timeout: 15_000 });
      const wa = done.getByTestId('r978-decline-whatsapp');
      const href = await wa.getAttribute('href');
      expect(href).toContain('wa.me/919000077021');
      const sent = decodeURIComponent(href.split('text=')[1] ?? '');
      expect(sent).toBe('Shakti Gym could not accept your request. Talk to the front desk if this is a mistake.');
      // Must NOT see: the reason and the note never go to the person.
      expect(sent).not.toContain('real request');
      expect(sent).not.toContain('staff member');
      await shot(page, `r978-${size}-5-declined-whatsapp`, false);
      await tap(done.getByTestId('r978-decline-done'));

      await expect.poll(() => server.records.get(`enquiry:${eid}`)?.d?.status, { timeout: 15_000 }).toBe('lost');
      const saved = server.records.get(`enquiry:${eid}`)?.d;
      expect(saved.declined).toMatchObject({ reason: 'Not a real request', note: 'Number belongs to a staff member' });
      expect(saved).not.toHaveProperty('onlyIfOpen');

      await go(page, '/enquiries/lost');
      const line = main.getByTestId('r978-declined-line');
      await expect(line).toContainText('Declined: Not a real request', { timeout: 15_000 });
      await expect(line).toContainText('Number belongs to a staff member');
      await see(main.getByText('Declined', { exact: true }));
      await shot(page, `r978-${size}-6-lost-declined-row`);

      await tap(main.getByRole('button', { name: 'Reopen Neha Singh' }));
      await expect.poll(() => server.records.get(`enquiry:${eid}`)?.d?.status, { timeout: 15_000 }).toBe('open');
      expect(server.records.get(`enquiry:${eid}`)?.d?.declined ?? null).toBeNull();
    });

    test(`${size}: the same number under another name asks "Is this the same person?" first`, async ({ page }) => {
      const server = await openApp(page);
      await startOnlineGym(page);
      await addPlan(page, { name: 'Monthly', price: '1500', joining: '500', months: '1' });
      await addMember(page, { name: 'Rahul Sharma', phone: '98290 41155' });
      await wide(page);

      await nav(page, 'Members');
      await tap(page.getByRole('button', { name: '+ Add member' }).first());
      const add = sheet(page, 'Add member');
      await add.getByLabel('Full name').fill('Neha Sharma');
      await add.getByLabel('Mobile number').fill('98290 41155');
      await noPlanNow(add);
      await tap(add.getByRole('button', { name: 'Add member', exact: true }));
      const ask = add.getByTestId('r978-same-number');
      await expect(ask).toContainText('This number is already on your list');
      await expect(ask).toContainText('belongs to Rahul Sharma. Families often share one phone.');
      await expect(ask).toContainText('Is this the same person?');
      await expectFitsPhone(page, 'in Same person?');
      await shot(page, `r978-${size}-7-same-number-ask`, false);
      await tap(ask.getByTestId('r978-same-no'));
      await expect(ask).toContainText('Ask them for their own mobile number and type it here. Two members cannot share one number yet.');
      // Nothing was saved: still one member, never attached silently.
      expect([...server.records.values()].filter((r) => r.k === 'member' && !r.x)).toHaveLength(1);

      // Again, and this time it IS Rahul: the form links to him (no second member, his name kept).
      await tap(add.getByRole('button', { name: 'Cancel' }));
      await expect(add).toHaveCount(0);
      await tap(page.getByRole('button', { name: '+ Add member' }).first());
      await add.getByLabel('Full name').fill('Rahul S');
      await add.getByLabel('Mobile number').fill('98290 41155');
      await noPlanNow(add);
      await tap(add.getByTestId('member-form-save'));
      await tap(add.getByTestId('r978-same-yes'));
      await expect(add.getByTestId('r978-linked')).toContainText('No second member is made, and their name is not changed.');
      await tap(add.getByTestId('member-form-save'));
      await expect(page.getByRole('heading', { name: 'Rahul Sharma', exact: true })).toHaveCount(1, { timeout: 15_000 });
      expect([...server.records.values()].filter((r) => r.k === 'member' && !r.x)).toHaveLength(1);
    });

    test(`${size}: by hand and from a request: the same steps, the same note, the same message`, async ({ page }) => {
      const server = await openApp(page);
      await startOnlineGym(page);
      await addPlan(page, { name: 'Monthly', price: '1500', joining: '500', months: '1' });
      personSendsTheForm(server, { id: 'join-0a1b2c3d4e5f60718293a4b5c6d7e8f9', name: 'Riya Sharma', phone: '+919000077031' });
      await page.reload();
      await wide(page);

      /** Steps 3 and 4 as the desk sees them: Person, Plan, Payment; the rarely used boxes stay closed (ask B). */
      async function sameSteps(form) {
        await see(form.getByRole('heading', { name: 'Person', exact: true }));
        await see(form.getByRole('heading', { name: 'Plan', exact: true }));
        await see(form.getByRole('heading', { name: 'Payment', exact: true }));
        await see(form.getByLabel('Discount (optional)'));
        await see(form.getByLabel('Payment reference (optional)'));
        await expect(form.getByLabel('Joining fee')).toHaveCount(0);
        await expect(form.getByLabel('Date of birth (optional)')).toHaveCount(0);
        await expect(form.getByTestId('r978-more-details')).toHaveAttribute('aria-expanded', 'false');
      }

      /** Steps 5 and 6: the member page opens with the note; its WhatsApp message is the receipt. */
      async function sameEnd(name) {
        await see(page.getByRole('heading', { name, exact: true }), { timeout: 15_000 });
        const note = page.getByTestId('r978-joined-note');
        await expect(note).toContainText(`${name} is a member now.`);
        await expect(note).toContainText('₹2,000.');
        await see(note.getByTestId('r978-joined-receipt'));
        const href = await note.getByTestId('r978-joined-whatsapp').getAttribute('href');
        const text = decodeURIComponent(href.split('text=')[1] ?? '');
        expect(text).toContain('we received your ₹2,000');
        expect(text).toContain('Receipt no.');
        return text.replace(name.split(' ')[0], 'NAME').replace(/Receipt no\. \S+/, 'Receipt no. N');
      }

      // 1. By hand: Members > + Add member.
      await nav(page, 'Members');
      await tap(page.getByRole('button', { name: '+ Add member' }).first());
      const add = sheet(page, 'Add member');
      await add.getByLabel('Full name').fill('Kiran Rao');
      await add.getByLabel('Mobile number').fill('98290 41177');
      await sameSteps(add);
      await add.getByLabel('Received now').fill('2000');
      await add.getByLabel('Paid by').selectOption('cash');
      await expect(add).toContainText('Received today.');
      await shot(page, `r978-${size}-8-by-hand-form`, false);
      await tap(add.getByTestId('member-form-save'));
      const byHand = await sameEnd('Kiran Rao');
      await shot(page, `r978-${size}-9-by-hand-done`, false);

      // 2. From a request (Enquiries > Add as member on a "Joined online" request): her boxes start filled in.
      await go(page, '/enquiries');
      await tap(page.getByRole('main').getByRole('button', { name: 'Make Riya Sharma a member' }));
      const req = sheet(page, 'Membership request');
      await expect(req.getByLabel('Full name')).toHaveValue('Riya Sharma');
      await sameSteps(req);
      await req.getByLabel('Received now').fill('2000');
      await req.getByLabel('Paid by').selectOption('cash');
      await shot(page, `r978-${size}-10-request-form`, false);
      await tap(req.getByTestId('member-form-save'));
      const fromRequest = await sameEnd('Riya Sharma');
      await shot(page, `r978-${size}-11-request-done`, false);

      // The same message to the member, whichever way she joined (only the name and the receipt number differ).
      expect(fromRequest).toBe(byHand);
    });
  });
}

test('R-978 negative: an enquiry the desk typed keeps "Not interested" and has no Decline', async ({ page }) => {
  await openApp(page);
  await startOnlineGym(page);
  await go(page, '/enquiries');
  await page.getByRole('button', { name: '+ Add enquiry' }).first().click();
  const s = sheet(page, 'Add enquiry');
  await s.getByLabel(/^Name/).fill('Aman Gupta');
  await s.getByLabel(/^Mobile number/).fill('98111 00001');
  await s.getByRole('button', { name: 'Save enquiry' }).click();
  await expect(s).toBeHidden({ timeout: 15_000 });
  await go(page, '/enquiries/all');
  const main = page.getByRole('main');
  await see(main.getByRole('button', { name: 'Aman Gupta is not interested' }), { timeout: 15_000 });
  await expect(main.getByRole('button', { name: /^Decline Aman Gupta/ })).toHaveCount(0);
});

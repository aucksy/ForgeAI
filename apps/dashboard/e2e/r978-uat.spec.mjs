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
 * R-1244: a member under 18: the desk types the parent or guardian who agreed (pictures r1244-01 to r1244-04).
 */
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import {
  NOW,
  TODAY,
  addMember,
  addPlan,
  expectFitsPhone,
  noPlanNow,
  open,
  openApp,
  see,
  sheet,
  startOnlineGym,
  personSteps,
  formNext,
  formStep,
  requestOpensAt,
  toCheck,
  sell,
  secondPhone,
  addDeskPerson,
  signIn,
  DESK,
  openPageAfterSave,
} from './support.mjs';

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
      // R-978 redesign (11 Dec 2026): Number -> Name -> Plan -> Payment -> Check and save.
      await see(add.getByRole('heading', { name: 'What is their mobile number?' }));
      await add.getByLabel('Mobile number').fill('98290 41122');
      await tap(add.getByTestId('r978-next'));
      await see(add.getByRole('heading', { name: 'What is their name?' }));
      await add.getByLabel('Full name').fill('Riya Sharma');
      await tap(add.getByTestId('r978-next'));
      await see(add.getByRole('heading', { name: 'Which plan do they want?' }));
      // R-1103 #6 (owner, 19 Dec 2026): no plan is picked by itself and no money shows before a plan; Next asks for one.
      await expect(add.getByRole('radio', { name: 'Monthly' })).toHaveAttribute('aria-checked', 'false');
      await expect(add.getByTestId('sale-total')).toHaveCount(0);
      await tap(add.getByTestId('r978-next'));
      await expect(add).toContainText('Tap a plan above, or tap “No plan now” to add them without a plan.');
      await tap(add.getByRole('radio', { name: 'Monthly' }));
      await expect(add.getByRole('radio', { name: 'Monthly' })).toHaveAttribute('aria-checked', 'true');
      await tap(add.getByTestId('r978-next'));
      await see(add.getByRole('heading', { name: 'How much did they pay now?' }));
      await expect(add.getByTestId('sale-total')).toContainText('₹2,000');
      // The live bill: beside the steps on a computer, on this step on a phone.
      await expect(add.getByTestId('r978-bill')).toContainText('₹2,000');
      // R-978 parity (row 19): Received now starts blank, as Sell does; the Due amount reminder shows until it is filled.
      await expect(add.getByLabel('Received now')).toHaveValue('');
      await see(add.getByLabel('Pay the rest by'));
      // "Full" fills in the whole total; "Nothing now" empties it again.
      await tap(add.getByTestId('sale-full'));
      await expect(add.getByLabel('Received now')).toHaveValue('2000');
      await tap(add.getByTestId('sale-nothing'));
      await expect(add.getByLabel('Received now')).toHaveValue('');
      await tap(add.getByTestId('sale-full'));
      await expect(add.getByLabel('Pay the rest by')).toHaveCount(0);
      await tap(add.getByTestId('tile-sale-paid-by-upi'));
      await expect(add.getByTestId('tile-sale-paid-by-upi')).toHaveAttribute('aria-checked', 'true');
      await expect(add.getByTestId('sale-goes-to')).toContainText('Goes to shaktigym@okhdfc.');
      // R-978 redesign (owner, 11 Dec 2026): Paid by UPI shows the QR at once, and the bill waits for the desk's tick.
      await see(add.getByRole('img', { name: 'UPI QR code to pay ₹2,000' }));
      await expect(add.getByTestId('r978-bill')).toContainText('Waiting for UPI');
      // No tick: Next stays on Payment and says why; nothing is saved.
      const moneyBefore = [...server.records.values()].filter((r) => r.k === 'payment' && !r.x).length;
      await tap(add.getByTestId('r978-next'));
      await see(add.getByText('Tick "I see ₹2,000 in our UPI app" once the money shows.'));
      await see(add.getByRole('heading', { name: 'How much did they pay now?' }));
      expect([...server.records.values()].filter((r) => r.k === 'member' && !r.x)).toHaveLength(0);
      await tap(add.getByRole('checkbox', { name: 'I see ₹2,000 in our UPI app' }));
      await expect(add.getByTestId('r978-bill')).not.toContainText('Waiting for UPI');
      await expectFitsPhone(page, 'in the one member form');
      await shot(page, `r978-${size}-1-add-member-one-form`, false);
      await tap(add.getByTestId('r978-next'));
      // Check and save: each part with Change; "More details" is closed, the optional boxes are not in the way.
      await see(add.getByRole('heading', { name: 'Check and save' }));
      await expect(add.getByTestId('r978-check-name')).toContainText('Riya Sharma');
      await expect(add.getByTestId('r978-check-payment')).toContainText('₹2,000');
      // "Change" opens that step; the step list goes back to Check without losing anything.
      await tap(add.getByTestId('r978-change-plan'));
      await see(add.getByRole('heading', { name: 'Which plan do they want?' }));
      await tap(add.getByTestId('r978-step-check'));
      await expect(add.getByTestId('r978-check-name')).toContainText('Riya Sharma');
      await expect(add.getByLabel('Gender (optional)')).toHaveCount(0);
      await expect(add.getByTestId('member-form-save')).toHaveText('Add member and take ₹2,000');
      await tap(add.getByTestId('member-form-save'));
      await expect(add).toBeHidden({ timeout: 15_000 });
      await openPageAfterSave(page, 'Riya Sharma');
      await see(page.getByRole('heading', { name: 'Riya Sharma', exact: true }), { timeout: 15_000 });
      // The UPI money is recorded once: one payment of ₹2,000.
      await expect.poll(() => [...server.records.values()].filter((r) => r.k === 'payment' && !r.x).length, { timeout: 15_000 }).toBe(moneyBefore + 1);
      await page.waitForTimeout(1500);
      expect([...server.records.values()].filter((r) => r.k === 'payment' && !r.x)).toHaveLength(moneyBefore + 1);

      const payment = [...server.records.values()].find((r) => r.k === 'payment' && !r.x)?.d;
      expect(payment?.amountP).toBe(200000);
      expect(payment?.method).toBe('upi');
      expect(payment?.upiTo).toBe('shaktigym@okhdfc');
      const row = page.getByTestId('r978-went-to-row');
      await expect(row).toContainText('Went to shaktigym@okhdfc');
      await row.scrollIntoViewIfNeeded();
      await shot(page, `r978-${size}-2-member-page-went-to`);

      await go(page, `/receipts/${payment.id}`);
      // R-995 item 7: "Went to" sits in the staff box under the receipt ("Only your staff see this part").
      await expect(page.getByTestId('r995-staff-box')).toContainText('Only your staff see this part', { timeout: 15_000 });
      await expect(page.getByTestId('r978-went-to')).toContainText('Went to shaktigym@okhdfc');
      // No discount and no plan note on this sale: the staff box shows no empty "Discount reason" or "Plan note" row.
      await expect(page.getByTestId('r995-staff-reason')).toHaveCount(0);
      await expect(page.getByTestId('r995-staff-note')).toHaveCount(0);
      // Must NOT see: the printed part never carries the UPI ID the money went to.
      await expect(page.locator('.print-sheet')).not.toContainText('shaktigym@okhdfc');
      await shot(page, `r978-${size}-3-receipt-went-to`);

      // "No plan now": the person only, and the main button says just "Add member".
      await nav(page, 'Members');
      await tap(page.getByRole('button', { name: '+ Add member' }).first());
      const next = sheet(page, 'Add member');
      await personSteps(next, { name: 'Kabir Rao', phone: '98290 41133' });
      await tap(next.getByTestId('r978-no-plan'));
      await expect(next).toContainText('They join with no plan. You can sell one later from their page.');
      // "Pick a plan" brings the plans back; "No plan now" again.
      await tap(next.getByTestId('r978-pick-plan'));
      await see(next.getByRole('radio', { name: 'Monthly' }));
      await tap(next.getByTestId('r978-no-plan'));
      await expect(next.getByRole('radio', { name: 'Monthly' })).toHaveCount(0);
      // No plan: the Payment step is skipped.
      await tap(next.getByTestId('r978-next'));
      await see(next.getByTestId('r978-step-body-check'));
      // Back from Check goes to Plan (Payment is skipped both ways).
      await tap(next.getByTestId('r978-back'));
      await see(next.getByTestId('r978-step-body-plan'));
      await tap(next.getByTestId('r978-next'));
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
      // R-995 item 4 (11 Dec board): the line, Reason, the note, then the money tick last; "Yes, decline".
      await expect(dec).toContainText('Neha gets a kind message. Your reason and note stay inside your team.');
      await expect(dec).toContainText('Neha has paid ₹2,000. Declining does not give the money back. Give it back from your payment app first.');
      await tap(dec.getByRole('button', { name: 'Not a real request' }));
      await dec.getByLabel('Note for your team (optional)').fill('Number belongs to a staff member');
      await expect(dec.getByTestId('r978-decline-confirm')).toHaveText('Yes, decline');
      await expect(dec.getByTestId('r978-decline-confirm')).toBeDisabled();
      const order = await dec.evaluate((el) => ['Reason', 'Note for your team', 'I gave'].map((w) => el.textContent.indexOf(w)));
      expect(order[0]).toBeLessThan(order[1]);
      expect(order[1]).toBeLessThan(order[2]);
      await tap(dec.getByRole('checkbox', { name: 'I gave ₹2,000 back to Neha' }));
      await expectFitsPhone(page, 'in Decline');
      await shot(page, `r978-${size}-4-decline-sheet`, false);
      await tap(dec.getByTestId('r978-decline-confirm'));

      // R-995 item 5 (11 Dec board "declinedScreen"): its own screen, "Tell Neha on WhatsApp" as the main button.
      const done = sheet(page, 'Neha’s request is declined');
      await see(done.getByTestId('r978-declined-screen'), { timeout: 15_000 });
      await expect(done.getByTestId('r978-declined-gave-pill')).toHaveText('₹2,000 given back', { timeout: 15_000 });
      await expect(done).toContainText('Neha sees only this:');
      await expect(done.getByTestId('r978-decline-message')).toHaveText('Shakti Gym could not accept your request. Talk to the front desk if this is a mistake.');
      const wa = done.getByTestId('r978-decline-whatsapp');
      await expect(wa).toHaveText('Tell Neha on WhatsApp');
      await expect(done.getByTestId('r978-decline-done')).toHaveText('Back to requests');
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

      // R-995 item 6: a declined request has its own "Declined" chip; "Not interested" no longer lists it.
      await go(page, '/enquiries/lost');
      await expect(main.getByTestId('r978-declined-line')).toHaveCount(0, { timeout: 15_000 });
      await go(page, '/enquiries/declined');
      const line = main.getByTestId('r978-declined-line');
      await expect(line).toContainText('Declined: Not a real request', { timeout: 15_000 });
      await expect(line).toContainText('Number belongs to a staff member');
      // Feel review 11 Dec: the next desk sees that the money went back.
      await expect(main.getByTestId('r978-declined-gave-back')).toContainText('₹2,000 given back before declining');
      expect(saved.declined.gaveBackP).toBe(200000);
      // R-995: the chip is also called "Declined"; the row's pill comes after the chips.
      await see(main.getByText('Declined', { exact: true }).last());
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
      // R-978 redesign: the number is checked on the Number step, before anything else is typed.
      await add.getByLabel('Mobile number').fill('98290 41155');
      await tap(add.getByTestId('r978-next'));
      const ask = add.getByTestId('r978-same-number');
      await expect(ask).toContainText('This number is already on your list');
      await expect(ask).toContainText('belongs to Rahul Sharma. Families often share one phone.');
      // R-995 item 2 (board "dup"): the question names the person; the card shows them; the footer is only Cancel.
      await expect(ask).toContainText('Is the person in front of you Rahul?');
      await expect(ask.getByTestId('r978-same-yes')).toHaveText('Yes, this is Rahul');
      await expect(ask.getByTestId('r978-same-no')).toHaveText('No, this is someone else');
      await expect(add.getByTestId('r978-next')).toHaveCount(0);
      await see(add.getByTestId('member-form-close'));
      await expectFitsPhone(page, 'in Same person?');
      await shot(page, `r978-${size}-7-same-number-ask`, false);
      await tap(ask.getByTestId('r978-same-no'));
      await expect(ask).toContainText('Ask them for their own mobile number and type it here. Two members cannot share one number yet.');
      // Nothing was saved: still one member, never attached silently.
      expect([...server.records.values()].filter((r) => r.k === 'member' && !r.x)).toHaveLength(1);

      // Again, and this time it IS Rahul: the form links to him (no second member, his name kept).
      await tap(add.getByTestId('member-form-close'));
      await tap(add.getByTestId('form-close-yes')); // R-1314: words were typed
      await expect(add).toHaveCount(0);
      await tap(page.getByRole('button', { name: '+ Add member' }).first());
      await add.getByLabel('Mobile number').fill('98290 41155');
      await tap(add.getByTestId('r978-next'));
      await tap(add.getByTestId('r978-same-yes'));
      // R-995 owner decision 12 Dec: Yes asks once more before the plan goes on Rahul's account.
      const confirm = add.getByTestId('r995-same-confirm');
      await see(confirm);
      await expect(confirm).toContainText('Add a plan to Rahul’s account?');
      await expect(confirm).toContainText('The plan and payment you add next go on Rahul Sharma’s account (98XXX X1155). No new member is made.');
      await expect(confirm.getByTestId('r995-same-confirm-yes')).toHaveText('Add plan to Rahul');
      await expect(confirm.getByTestId('r995-same-confirm-back')).toHaveText('Go back');
      await expect(add.getByTestId('r978-next')).toHaveCount(0);
      await expectFitsPhone(page, 'in Add a plan to Rahul’s account?');
      await shot(page, `r995-${size}-same-number-confirm`, false);
      // Go back: the question again, nothing linked, nothing saved.
      await tap(confirm.getByTestId('r995-same-confirm-back'));
      await see(add.getByTestId('r978-same-number'));
      await expect(add.getByTestId('r978-same-number')).toContainText('Is the person in front of you Rahul?');
      await expect(add.getByTestId('r978-linked')).toHaveCount(0);
      expect([...server.records.values()].filter((r) => r.k === 'member' && !r.x)).toHaveLength(1);
      // Yes again, then confirm: now the form links to Rahul.
      await tap(add.getByTestId('r978-same-yes'));
      await tap(add.getByTestId('r995-same-confirm-yes'));
      await expect(add.getByTestId('r978-linked')).toContainText('No second member is made, and their name is not changed.');
      await tap(add.getByTestId('r978-next'));
      await add.getByLabel('Full name').fill('Rahul S');
      await tap(add.getByTestId('r978-next'));
      await noPlanNow(add);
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

      /**
       * The steps as the desk sees them, the same both ways: Number, Name, Plan, Payment (Discount behind "Give a
       * discount", the joining fee box closed, Payment reference once money is typed), Check (More details closed).
       * `typed`: what the desk types on Number and Name. A request comes filled in and opens at the payment (R-1189).
       */
      async function sameSteps(form, typed, shotName) {
        if (typed) {
          await see(form.getByRole('heading', { name: 'What is their mobile number?' }));
          await form.getByLabel('Mobile number').fill(typed.phone);
          await tap(form.getByTestId('r978-next'));
          await see(form.getByRole('heading', { name: 'What is their name?' }));
          await form.getByLabel('Full name').fill(typed.name);
          await tap(form.getByTestId('r978-next'));
        } else {
          await requestOpensAt(form, 'payment', { name: 'Riya Sharma' });
          await formStep(form, 'plan');
        }
        await see(form.getByRole('heading', { name: 'Which plan do they want?' }));
        // R-1103 #6: by hand the desk picks the plan; a request comes with the plan the member picked.
        if (typed) await tap(form.getByRole('radio', { name: 'Monthly' }));
        await expect(form.getByRole('radio', { name: 'Monthly' })).toHaveAttribute('aria-checked', 'true');
        if (typed) await tap(form.getByTestId('r978-next'));
        else await formStep(form, 'payment');
        await see(form.getByRole('heading', { name: 'How much did they pay now?' }));
        await expect(form.getByLabel('Discount (optional)')).toHaveCount(0);
        await tap(form.getByTestId('sale-give-discount'));
        await see(form.getByLabel('Discount (optional)'));
        await expect(form.getByLabel('Joining fee')).toHaveCount(0);
        await form.getByLabel('Received now').fill('2000');
        // F470: another way of paying empties the box: card digits never become a UPI number.
        await tap(form.getByTestId('tile-sale-paid-by-card'));
        await form.getByLabel('Card: last 4 digits (optional)').fill('4411');
        await tap(form.getByTestId('tile-sale-paid-by-upi'));
        await expect(form.getByLabel('UPI ref no. (optional)')).toHaveValue('');
        await tap(form.getByTestId('tile-sale-paid-by-cash'));
        // R-995 item 3: cash has no reference box and no online collect box; nit: "Received on: Today".
        await expect(form.getByLabel(/ref no|Payment number|Payment reference|Card: last 4/)).toHaveCount(0);
        await expect(form.getByTestId('sale-received-on')).toHaveText('Received on: Today');
        await shot(page, shotName, false);
        await tap(form.getByTestId('r978-next'));
        await see(form.getByRole('heading', { name: 'Check and save' }));
        await expect(form.getByLabel('Date of birth (optional)')).toHaveCount(0);
        await expect(form.getByTestId('r978-more-details')).toHaveAttribute('aria-expanded', 'false');
      }

      /** Steps 5 and 6 (R-995 item 1): the Saved screen first; its WhatsApp message is the receipt; then the page. */
      async function sameEnd(name, shotName) {
        const first = name.split(' ')[0];
        const saved = page.getByTestId('r995-saved');
        await see(saved, { timeout: 15_000 });
        await expect(saved.getByTestId('r995-saved-title')).toHaveText(`${first} is a member now`);
        await expect(saved.getByTestId('r995-saved-amount')).toHaveText('₹2,000');
        await expect(saved).toContainText('received, cash');
        await see(saved.getByTestId('r978-joined-receipt'));
        await see(saved.getByTestId('r995-saved-again'));
        // Paid in full: no "due" pill.
        await expect(saved.getByTestId('r995-saved-due')).toHaveCount(0);
        const href = await saved.getByTestId('r978-joined-whatsapp').getAttribute('href');
        const text = decodeURIComponent(href.split('text=')[1] ?? '');
        expect(text).toContain('we received your ₹2,000');
        expect(text).toContain('Receipt no.');
        await shot(page, shotName, false);
        await tap(saved.getByTestId('r995-saved-open-page'));
        await see(page.getByRole('heading', { name, exact: true }));
        await expect(page.getByTestId('r995-saved')).toHaveCount(0);
        return text.replace(first, 'NAME').replace(/Receipt no\. \S+/, 'Receipt no. N');
      }

      // 1. By hand: Members > + Add member.
      await nav(page, 'Members');
      await tap(page.getByRole('button', { name: '+ Add member' }).first());
      const add = sheet(page, 'Add member');
      await sameSteps(add, { name: 'Kiran Rao', phone: '98290 41177' }, `r978-${size}-8-by-hand-form`);
      await tap(add.getByTestId('member-form-save'));
      const byHand = await sameEnd('Kiran Rao', `r995-${size}-saved-by-hand`);
      await shot(page, `r978-${size}-9-by-hand-done`, false);

      // 2. From a request (Enquiries > Add as member on a "Joined online" request): her boxes start filled in.
      await go(page, '/enquiries');
      await tap(page.getByRole('main').getByRole('button', { name: 'Make Riya Sharma a member' }));
      const req = sheet(page, 'Membership request');
      await see(req.getByTestId('r978-decline'));
      await sameSteps(req, null, `r978-${size}-10-request-form`);
      await expect(req.getByTestId('r978-check-name')).toContainText('Riya Sharma');
      await tap(req.getByTestId('member-form-save'));
      const fromRequest = await sameEnd('Riya Sharma', `r995-${size}-saved-request`);
      await shot(page, `r978-${size}-11-request-done`, false);

      // F455: the message names the plan's days. By hand it starts today; Riya's own request asked for 20 Oct.
      expect(byHand).toContain('Your plan: Monthly, 17 Oct 2026 to 16 Nov 2026.');
      expect(fromRequest).toContain('Your plan: Monthly, 20 Oct 2026 to 19 Nov 2026.');
      // The same message to the member, whichever way she joined (only the name, the receipt number and the days differ).
      const noDays = (text) => text.replace(/^(Your plan: Monthly), .*$/m, '$1');
      expect(noDays(fromRequest)).toBe(noDays(byHand));
    });

    test(`${size}: Renew uses the same steps (Plan, Payment, Check and save) and the same live bill`, async ({ page }) => {
      const server = await openApp(page);
      await startOnlineGym(page);
      await addPlan(page, { name: 'Monthly', price: '1500', joining: '500', months: '1' });
      await addMember(page, { name: 'Kavya Iyer', phone: '98290 41133' });
      expect(await sell(page, { received: '2000' })).toBe('Membership saved. Receipt 2026-27/0001.');
      // The first sale's toast goes before the renewal opens, so the pictures show only the renewal.
      await expect(page.getByText(/^Membership saved\./)).toHaveCount(0, { timeout: 20_000 });
      // The note from joining ("No plan yet: sell one from this page") goes once a plan is sold.
      await expect(page.getByTestId('r978-joined-note')).toHaveCount(0);
      await wide(page);
      // Money: nothing is written while the steps are walked; only Confirm saves.
      const saved = () => [...server.records.values()].filter((r) => (r.k === 'payment' || r.k === 'membership') && !r.x).length;
      const before = saved();

      await tap(page.getByRole('button', { name: 'Renew', exact: true }).first());
      const s = sheet(page, 'Renew membership');
      await see(s.getByRole('heading', { name: 'Which plan do they want?' }));
      await expect(s.getByTestId('r978-step-plan')).toHaveAttribute('aria-current', 'step');
      // Number and Name are already known: three steps only.
      await expect(s.getByTestId('r978-step-number')).toHaveCount(0);
      await expect(s.getByTestId('r978-step-name')).toHaveCount(0);
      await expect(s.getByRole('radio', { name: /^Monthly/ })).toHaveAttribute('aria-checked', 'true');
      await tap(s.getByTestId('r978-next'));
      await see(s.getByRole('heading', { name: 'How much did they pay now?' }));
      // Not her first plan: no joining fee. The live bill says the same total.
      await expect(s.getByTestId('sale-total')).toContainText('₹1,500');
      await expect(s.getByTestId('r978-bill')).toContainText('₹1,500');
      await expect(s.getByTestId('r978-bill')).not.toContainText('Joining fee');
      // R-995 item 10: a renewal says why there is no joining fee, and offers no "Change joining fee".
      await expect(s.getByTestId('sale-no-fee')).toHaveText('No joining fee. Charged once, on a member’s first plan.');
      // R-995 nit: the plan note waits behind a link until asked for.
      await expect(s.getByTestId('sale-add-note')).toHaveText('Add a note about this plan');
      // R-995 item 8: the phone keeps its own step bar at the top; a computer shows the steps its own way.
      await expect(s.getByTestId('r995-step-bar')).toHaveCount(size === 'phone' ? 1 : 0);
      await tap(s.getByTestId('sale-full'));
      await expect(s.getByLabel('Received now')).toHaveValue('1500');
      await tap(s.getByTestId('tile-sale-paid-by-cash'));
      await expect(s.getByTestId('r978-bill')).toContainText('Paid');
      await expectFitsPhone(page, 'in Renew membership');
      await shot(page, `r978-${size}-12-renew-payment`, false);
      await tap(s.getByTestId('r978-next'));
      await see(s.getByTestId('r978-step-body-check'));
      await expect(s.getByTestId('r978-check-plan')).toContainText('Monthly');
      await expect(s.getByTestId('r978-check-payment')).toContainText('₹1,500');
      // R-978 redesign (owner, 11 Dec 2026): the save button names what happens.
      await expect(s.getByTestId('sell-confirm')).toHaveText('Renew Kavya');
      await shot(page, `r978-${size}-13-renew-check`, false);
      expect(saved()).toBe(before);
      // Change goes back to its step; Next comes back here.
      await tap(s.getByTestId('r978-change-payment'));
      await see(s.getByTestId('r978-step-body-payment'));
      await tap(s.getByTestId('r978-next'));
      expect(saved()).toBe(before);
      await tap(s.getByTestId('sell-confirm'));
      await see(page.getByText('Membership saved. Receipt 2026-27/0002.'));
      await expect.poll(saved).toBe(before + 2);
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

// ---------------------------------------------------------------------------------------------------------------------
// R-978 G6 life events (11 Dec 2026): what a busy desk really does to the form. Phone width.

const people = (server, name) => [...server.records.values()].filter((r) => r.k === 'member' && !r.x && r.d.fullName === name);
const moneyRows = (server) => [...server.records.values()].filter((r) => (r.k === 'payment' || r.k === 'membership') && !r.x).length;

/** Members > + Add member, Number, Name, Plan, Payment (₹2,000 cash) up to Check and save. */
async function byHandToCheck(page, name, phone) {
  await open(page, 'Members');
  await page.getByRole('button', { name: '+ Add member' }).first().tap();
  const add = sheet(page, 'Add member');
  await see(add.getByRole('heading', { name: 'What is their mobile number?' }));
  await add.getByLabel('Mobile number').fill(phone);
  await add.getByTestId('r978-next').tap();
  await add.getByLabel('Full name').fill(name);
  await add.getByTestId('r978-next').tap();
  await see(add.getByRole('heading', { name: 'Which plan do they want?' }));
  await add.getByRole('radio', { name: 'Monthly' }).tap(); // R-1103 #6: the desk picks the plan
  await add.getByTestId('r978-next').tap();
  await see(add.getByRole('heading', { name: 'How much did they pay now?' }));
  await add.getByLabel('Received now').fill('2000');
  await add.getByTestId('tile-sale-paid-by-cash').tap();
  await add.getByTestId('r978-next').tap();
  await see(add.getByRole('heading', { name: 'Check and save' }));
  return add;
}

test('R-978 life event: a reload on Check and save saves nothing (no member, no money)', async ({ page }) => {
  const server = await openApp(page);
  await startOnlineGym(page);
  await addPlan(page, { name: 'Monthly', price: '1500', joining: '500', months: '1' });
  const before = moneyRows(server);
  await byHandToCheck(page, 'Kiran Rao', '98290 41177');
  await shot(page, 'r978-life-1-check-before-reload', false);
  await page.reload();
  // The panel opens again where it was, with the form closed (nothing typed is kept as a save).
  await see(page.getByRole('main'), { timeout: 15_000 });
  await expect(sheet(page, 'Add member')).toHaveCount(0);
  await page.waitForTimeout(1500);
  expect(people(server, 'Kiran Rao')).toHaveLength(0);
  expect(moneyRows(server)).toBe(before);
  await open(page, 'Members');
  await expect(page.getByRole('main')).not.toContainText('Kiran Rao');
  await shot(page, 'r978-life-2-after-reload-nothing-saved', false);
});

test('R-978 life event: the internet drops at Confirm; the member is saved once when it is back', async ({ page }) => {
  const server = await openApp(page);
  await startOnlineGym(page);
  await addPlan(page, { name: 'Monthly', price: '1500', joining: '500', months: '1' });
  const add = await byHandToCheck(page, 'Kiran Rao', '98290 41177');
  // The line drops while the desk is on Check and save: the browser does not know yet, so Confirm is pressed and
  // every call to the server fails.
  const paymentsBefore = server.rows('payment').length;
  server.disconnect();
  const save = add.getByTestId('member-form-save');
  await save.tap();
  await page.waitForTimeout(2000);
  await shot(page, 'r978-life-3-offline-confirm', false);
  expect(people(server, 'Kiran Rao')).toHaveLength(0);
  server.reconnect();
  // The shared save sends the very same change again by itself (cloud.ts pushOnce: 1.5 s, then 4 s), so the desk never
  // presses twice. The old forms and this one both close about 3.7 s after the line is back (16 of 16 runs each, probe
  // runs 48836611133 and 48838609151). 15 s is generous; anything slower is a real hang, not a slow test.
  await expect(add).toBeHidden({ timeout: 15_000 });
  expect(people(server, 'Kiran Rao')).toHaveLength(1);
  await page.waitForTimeout(3000);
  expect(people(server, 'Kiran Rao')).toHaveLength(1);
  expect(server.rows('payment')).toHaveLength(paymentsBefore + 1);
  await shot(page, 'r978-life-4-back-online-saved-once', false);
});

test('R-978 life event: two desks on one request; a decline at one desk stops the other from making a member', async ({ page, browser }) => {
  const server = await openApp(page);
  await startOnlineGym(page);
  await addPlan(page, { name: 'Monthly', price: '1500', joining: '500', months: '1' });
  await addDeskPerson(page);
  const eid = 'join-1c2d3e4f5a6b70819203a4b5c6d7e8f9';
  personSendsTheForm(server, { id: eid, name: 'Riya Sharma', phone: '+919000077031' });
  await page.reload();
  await see(page.getByRole('main'), { timeout: 15_000 });

  // The owner opens the request and gets to Check and save.
  await go(page, '/enquiries');
  await page.getByRole('main').getByRole('button', { name: 'Make Riya Sharma a member' }).tap();
  const req = sheet(page, 'Membership request');
  await requestOpensAt(req, 'payment');
  await req.getByLabel('Received now').fill('2000');
  await req.getByTestId('tile-sale-paid-by-cash').tap();
  await req.getByTestId('r978-next').tap();
  await see(req.getByRole('heading', { name: 'Check and save' }));

  // Meanwhile the desk declines the same request on their own phone.
  const desk = await secondPhone(browser, server);
  await signIn(desk, DESK.phone);
  await go(desk, '/enquiries');
  const deskMain = desk.getByRole('main');
  await expect(deskMain).toContainText('Riya Sharma', { timeout: 15_000 });
  await deskMain.getByTestId('r978-row-decline').tap();
  const dec = sheet(desk, 'Decline Riya’s request?');
  await see(dec);
  await dec.getByTestId('r978-decline-confirm').tap();
  await expect.poll(() => server.records.get(`enquiry:${eid}`)?.d?.status, { timeout: 15_000 }).toBe('lost');

  // The owner presses Confirm: refused in words, and nothing is saved for a declined request.
  const before = moneyRows(server);
  await req.getByTestId('member-form-save').tap();
  await expect(req).toContainText('Another desk already approved or declined this request.', { timeout: 15_000 });
  await shot(page, 'r978-life-5-two-desks-refused', false);
  await page.waitForTimeout(1500);
  expect(people(server, 'Riya Sharma')).toHaveLength(0);
  expect(moneyRows(server)).toBe(before);
  expect(server.records.get(`enquiry:${eid}`)?.d?.status).toBe('lost');
});

// ---------------------------------------------------------------------------------------------------------------------
// R-1244 (24 Dec 2026): a member under 18 at the desk. The narrowest phone (360), the edit in both languages.

const GUARDIAN = 'Parent or guardian who agreed';
const GUARDIAN_ERROR = 'Type the name of the parent or guardian who agreed. No parent here? Add this member when a parent or guardian agrees.';

test.describe('R-1244: a member under 18', () => {
  test.use({ viewport: { width: 360, height: 800 } });

  /** Members > + Add member up to Check and save, with More details open (this gym has no plans). */
  async function toMoreDetails(page, name, phone) {
    await go(page, '/members');
    await page.getByRole('button', { name: '+ Add member' }).first().tap();
    const add = sheet(page, 'Add member');
    await personSteps(add, { name, phone });
    await toCheck(add);
    await add.getByTestId('r978-more-details').tap();
    return add;
  }

  test('a new member under 18 is saved only with the name of the parent or guardian', async ({ page }) => {
    const server = await openApp(page);
    await startOnlineGym(page);
    const add = await toMoreDetails(page, 'Kabir Rao', '98290 41201');
    const dob = add.getByLabel('Date of birth (optional)');
    const box = add.getByLabel(GUARDIAN);
    // No birth date: no box. Under 18: the box. An adult: the box goes.
    await expect(box).toHaveCount(0);
    await dob.fill('2010-05-10');
    await see(box);
    await expect(add).toContainText('This member is under 18. Ask a parent or guardian, then type their name.');
    await dob.fill('1990-05-10');
    await expect(box).toHaveCount(0);
    await dob.fill('2010-05-10');

    // A wrong mobile number too: the save stops, and both boxes are marked at the same time.
    await formStep(add, 'number');
    await add.getByLabel('Mobile number').fill('123');
    await formStep(add, 'check');
    await add.getByTestId('member-form-save').tap();
    await see(add.getByTestId('r978-step-body-number'));
    await expect(add.getByLabel('Mobile number')).toHaveAttribute('aria-invalid', 'true');
    await formStep(add, 'check');
    await expect(box).toHaveAttribute('aria-invalid', 'true');
    await expect(add).toContainText(GUARDIAN_ERROR);

    // The number is right again, the name is still missing: nothing is saved.
    await formStep(add, 'number');
    await add.getByLabel('Mobile number').fill('98290 41201');
    await formStep(add, 'check');
    await add.getByTestId('member-form-save').tap();
    await expect(box).toHaveAttribute('aria-invalid', 'true');
    await expectFitsPhone(page, 'in Add member, under 18');
    await shot(page, 'r1244-01-name-missing', false);
    await page.waitForTimeout(1000);
    expect(people(server, 'Kabir Rao')).toHaveLength(0);

    // With the name: saved with the name, the day and who at the desk asked.
    await box.fill('Sunita Rao');
    await expect(add).not.toContainText(GUARDIAN_ERROR);
    await shot(page, 'r1244-02-name-typed', false);
    await add.getByTestId('member-form-save').tap();
    await expect(add).toBeHidden({ timeout: 15_000 });
    await expect.poll(() => people(server, 'Kabir Rao')[0]?.d?.guardian ?? null, { timeout: 15_000 }).toEqual({ name: 'Sunita Rao', on: TODAY, by: 'Ramesh Sharma' });
    await see(page.getByRole('main').getByText('Sunita Rao agreed on 17 Oct 2026'), { timeout: 15_000 });
    await expectFitsPhone(page, 'on the page of a member under 18');
    await shot(page, 'r1244-04-member-page');
  });

  test('"Same person": no box; the birth date under 18 is not saved, and the form says so', async ({ page }) => {
    const server = await openApp(page);
    await startOnlineGym(page);
    await addMember(page, { name: 'Rahul Sharma', phone: '98290 41155' });
    const add = await toMoreDetails(page, 'Kabir Rao', '98290 41202');
    await add.getByLabel('Date of birth (optional)').fill('2010-05-10');
    await see(add.getByLabel(GUARDIAN));
    await formStep(add, 'number');
    await add.getByLabel('Mobile number').fill('98290 41155');
    await add.getByTestId('r978-next').tap();
    await add.getByTestId('r978-same-yes').tap();
    await add.getByTestId('r995-same-confirm-yes').tap();
    await see(add.getByTestId('r978-linked'));
    await formStep(add, 'check');
    await see(add.getByLabel('Date of birth (optional)'));
    await expect(add.getByLabel(GUARDIAN)).toHaveCount(0);
    // Fresh review, 25 Dec 2026: the date was saved on Rahul, and nobody was asked for a parent.
    await add.getByTestId('member-form-save').tap();
    await see(add.getByText('Rahul Sharma is saved, but these details are not: Date of birth, Parent or guardian who agreed. Open Rahul Sharma’s page, tap Edit, and add them there.'), { timeout: 15_000 });
    await expectFitsPhone(page, 'after "Same person" with a birth date under 18');
    await shot(page, 'r1244-05-same-person-not-saved', false);
    await page.waitForTimeout(1000);
    expect(people(server, 'Rahul Sharma')).toHaveLength(1);
    expect(people(server, 'Rahul Sharma')[0].d.dateOfBirth ?? null).toBeNull();
    expect(people(server, 'Kabir Rao')).toHaveLength(0);
  });

  test('an edit that makes a member under 18 is saved only with the name of the parent or guardian', async ({ page }) => {
    const server = await openApp(page);
    await startOnlineGym(page);
    await addMember(page, { name: 'Kabir Rao', phone: '98290 41204' });
    await expect.poll(() => people(server, 'Kabir Rao').length, { timeout: 15_000 }).toBe(1);
    await go(page, `/members/${people(server, 'Kabir Rao')[0].id}`);
    const main = page.getByRole('main');
    await main.getByRole('button', { name: 'Edit', exact: true }).tap();
    const edit = page.getByRole('dialog');
    const box = edit.getByLabel(GUARDIAN);
    await see(edit.getByLabel('Date of birth (optional)'));
    await expect(box).toHaveCount(0);
    await edit.getByLabel('Date of birth (optional)').fill('2010-05-10');
    await see(box);
    await edit.getByTestId('member-form-save').tap();
    await expect(box).toHaveAttribute('aria-invalid', 'true');
    await expect(edit).toContainText('Type the name of the parent or guardian who agreed. No parent here? Leave the date of birth as it was for now.');
    await expectFitsPhone(page, 'in Edit member, now under 18');
    await shot(page, 'r1244-06-edit-name-missing', false);
    await page.waitForTimeout(1000);
    expect(people(server, 'Kabir Rao')[0].d.dateOfBirth ?? null).toBeNull();

    await box.fill('Sunita Rao');
    await edit.getByTestId('member-form-save').tap();
    await expect(edit).toBeHidden({ timeout: 15_000 });
    await expect.poll(() => [people(server, 'Kabir Rao')[0]?.d?.dateOfBirth, people(server, 'Kabir Rao')[0]?.d?.guardian?.name], { timeout: 15_000 }).toEqual(['2010-05-10', 'Sunita Rao']);
  });

  test('an old member under 18 is edited and saved with an empty box, in English and Hinglish', async ({ page }) => {
    const server = await openApp(page);
    await startOnlineGym(page);
    await addMember(page, { name: 'Kabir Rao', phone: '98290 41203' });
    await expect.poll(() => people(server, 'Kabir Rao').length, { timeout: 15_000 }).toBe(1);
    const old = people(server, 'Kabir Rao')[0];
    server.version += 1;
    server.records.set(`member:${old.id}`, { ...old, ver: server.version, d: { ...old.d, dateOfBirth: '2010-05-10' } });
    await page.reload();
    await go(page, `/members/${old.id}`);
    const main = page.getByRole('main');
    await see(main.getByText('Not asked yet. Add the name with "Edit".'), { timeout: 15_000 });

    await main.getByRole('button', { name: 'Edit', exact: true }).tap();
    const edit = page.getByRole('dialog');
    await see(edit.getByLabel(GUARDIAN));
    await expect(edit).toContainText('This member is under 18. Type the name when a parent or guardian agrees.');
    await see(edit.getByLabel(GUARDIAN));
    await expectFitsPhone(page, 'in Edit member, under 18');
    await shot(page, 'r1244-03-old-member-calm-line', false);
    await edit.getByLabel('Notes (optional)').fill('Evening');
    await edit.getByTestId('member-form-save').tap();
    await expect(edit).toBeHidden({ timeout: 15_000 });
    await expect.poll(() => people(server, 'Kabir Rao')[0]?.d?.notes, { timeout: 15_000 }).toBe('Evening');
    expect(people(server, 'Kabir Rao')[0].d.guardian ?? null).toBeNull();

    // The same page and form in Hinglish.
    await page.evaluate(() => localStorage.setItem('forgeai.lang.v1', 'hinglish'));
    await page.reload();
    await see(main.getByText('Abhi poocha nahi. "Edit" se naam likhein.'), { timeout: 15_000 });
    await main.getByRole('button', { name: 'Edit', exact: true }).tap();
    await see(edit.getByLabel('Maata-pita ya guardian, jinhone haan kaha'));
    await expect(edit).toContainText('Jab maata-pita ya guardian haan kahein, tab unka naam likhein.');
    await see(edit.getByLabel('Maata-pita ya guardian, jinhone haan kaha'));
    await expectFitsPhone(page, 'in Edit member, under 18, Hinglish');
    await shot(page, 'r1244-03-old-member-hinglish', false);
  });
});

// R-950 join page from the MettleUp app (owner approved the prototype 9 Dec 2026 ~23:35 IST), UAT on a phone (390 x 844).
// Every step taps the real screen; pictures go to e2e/.results/uat.
//
// public/join-online.html at app.mettleup.fit/m/<code>, served the way the Worker serves it (window.__GYM__), with the
// app's ticket swap (self_join_ticket), the WhatsApp check, pay-info and /api/self-join answered here. The cases:
// - from the app: the ticket is taken off the address, "Number verified" locked, no WhatsApp step, no 18+ tick, the
//   gym's rules line (D1), adult:true sent;
// - a ticket that does not work: the usual page with the WhatsApp check, no extra error;
// - how you pay for the 3 gym setups (a payment company, a UPI ID only, neither);
// - the photo step: Skip sends no photo; a photo from the gallery is made small, shown, and sent.
import { mkdirSync, readFileSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { expectJoinerGone, expectJoinerHeld } from './joinerGone.mjs';
import { see } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });

async function shot(page, name) {
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${DIR}/${name}.png`, fullPage: true });
}

async function noSideways(page) {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over).toBeLessThanOrEqual(1);
}

const PUB = new URL('../public/', import.meta.url);
const TICKET = 'ab'.repeat(24);
const APP_PROOF = `v1.join.9820012345.1999999999.${'c'.repeat(32)}.${'d'.repeat(64)}`;
const WA_PROOF = `v1.join.9000077001.1999999999.${'a'.repeat(32)}.${'b'.repeat(64)}`;
const GYM = {
  gymName: 'Shakti Gym',
  joinCode: 'QA0002',
  brand: { accent: '#0E7C66' },
  closed: false,
  today: '2026-11-14',
  lastDay: '2026-12-14',
  plans: [{ id: 'plan-month', name: 'Monthly', durationUnit: 'month', durationCount: 1, priceP: 150000, joiningFeeP: 0, totalP: 150000 }],
};
const SENT_OK = [201, { ok: true, gymName: 'Shakti Gym', planName: 'Monthly', startsOn: '2026-11-14', totalP: 150000, linked: false }];
// A 40 x 30 PNG (red half, blue half): a real picture the page must crop square, shrink and turn into a JPEG.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAACgAAAAeCAIAAADRv8uKAAAAL0lEQVR4nO3NsQkAAAgEMQf7/XEsd9DGInDtkepk3WHtAoPBYDAYDAaDwWDwX3gAQXHcTIIZxbsAAAAASUVORK5CYII=', 'base64');

/** `ticket`: self_join_ticket's answer (null = 404, an older server); `info`: pay-info's answer (null = 404). */
async function servePage(page, { ticket = null, info = null } = {}) {
  const sent = [];
  const tickets = [];
  let polls = 0;
  await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.route('https://hdxzqbdiokjklnypfisq.supabase.co/rest/v1/rpc/self_join_ticket', (r) => {
    tickets.push(r.request().postDataJSON());
    return ticket
      ? r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(ticket) })
      : r.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ code: 'PGRST202' }) });
  });
  await page.route(/^https:\/\/app\.mettleup\.fit\//, async (route) => {
    const url = new URL(route.request().url());
    const json = (status, body) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (url.pathname === '/api/phone-code/inbound/start') {
      polls = 0;
      return json(200, { ok: true, id: '0b7c6f0e-1111-4222-8333-944455556666', code: '123456', waNumber: '919000000000', waText: 'MettleUp code 123456.', expiresAt: Date.now() + 600000 });
    }
    if (url.pathname === '/api/phone-code/inbound/status') {
      polls += 1;
      if (polls >= 2) return json(200, { ok: true, state: 'verified', proof: WA_PROOF, expiresAt: Date.now() + 15 * 60000 });
      return json(200, { ok: true, state: 'waiting', expiresAt: Date.now() + 600000 });
    }
    if (url.pathname === '/api/self-join/pay-info') return info ? json(200, info) : json(404, { error: 'NOT_FOUND' });
    if (url.pathname === '/api/self-join') {
      sent.push(route.request().postDataJSON());
      return json(...SENT_OK);
    }
    if (/^\/m\/[A-Za-z0-9]{6}$/.test(url.pathname)) {
      return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: readFileSync(new URL('join-online.html', PUB)) });
    }
    if (url.pathname === '/privacy') return route.fulfill({ status: 200, contentType: 'text/html', body: '<p>Privacy</p>' });
    return route.fulfill({ status: 404, body: 'Not found' });
  });
  await page.addInitScript((g) => {
    window.__GYM__ = g;
  }, GYM);
  return { sent, tickets };
}

/** R-1226: Rahul Sharma from the app, as the page could still hold him. */
const RAHUL = ['Rahul', 'Sharma', '9820012345', '98200 12345', APP_PROOF];

const APP_TICKET = { ok: true, phone: '9820012345', proof: APP_PROOF, expiresAt: Date.now() + 19 * 60000, adult: true, firstName: 'Rahul', lastName: 'Sharma' };

/** The usual way in: both names, the WhatsApp check, Next. */
async function aboutYou(page) {
  await page.locator('#first').fill('Ravi');
  await page.locator('#last').fill('Kumar');
  await page.locator('#phone').fill('90000 77001');
  await page.locator('#verify').click();
  await see(page.locator('#checked'), { timeout: 15_000 });
  await page.locator('#next1').click();
  await see(page.locator('#step2'));
}

test.describe('R-950 join page, phone', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('from the app: number verified and locked, no 18+ tick, the gym rules line, adult sent', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const { sent, tickets } = await servePage(page, { ticket: APP_TICKET });
    await page.goto(`https://app.mettleup.fit/m/QA0002#t=${TICKET}`);
    await expect(page.locator('#title')).toHaveText('Shakti Gym');
    // The one-use ticket is swapped once, then gone from the address.
    expect(tickets).toEqual([{ p_code: 'QA0002', p_ticket: TICKET }]);
    expect(new URL(page.url()).hash).toBe('');
    await expect(page.locator('#first')).toHaveValue('Rahul');
    await expect(page.locator('#last')).toHaveValue('Sharma');
    await expect(page.locator('#first')).toHaveAttribute('placeholder', 'e.g. Rahul');
    await expect(page.locator('#checked-line')).toHaveText('✓ Number verified: +91 98200 12345');
    await expect(page.locator('#verify-box')).toBeHidden();
    await expect(page.locator('#change')).toBeHidden();
    await expect(page.locator('#phone')).toHaveAttribute('readonly', '');
    await noSideways(page);
    await shot(page, 'r950-join-1-from-app-about-you-phone');
    await page.locator('#next1').click();
    await page.locator('input[name=plan][value=plan-month]').check();
    // No joining fee on this plan: no fee line.
    await expect(page.locator('#total-parts')).toHaveText('');
    await page.locator('#next2').click();

    // The photo step: recommended, never required.
    await see(page.locator('#step-photo'));
    await expect(page.locator('#step-photo')).toContainText('Recommended');
    await expect(page.locator('#step-photo h2')).toContainText('Add a photo of your face');
    await expect(page.locator('#step-photo')).toContainText('It helps the front desk recognise you.');
    await expect(page.locator('#photo-only')).toHaveText('Only Shakti Gym sees your photo.');
    await expect(page.locator('#step-photo')).toContainText('If you do not join, it is deleted in 30 days.');
    await shot(page, 'r950-join-2-photo-step-phone');
    await page.locator('#photo-skip').click();

    // Step 3: no 18+ tick, the app's line instead; the health tick and the rules line stay.
    await see(page.locator('#step3'));
    await expect(page.locator('#adult')).toBeHidden();
    await expect(page.locator('#adult-app')).toHaveText('✓ 18 or older: confirmed in the MettleUp app');
    await see(page.locator('#health'));
    await expect(page.locator('#rules')).toHaveText('By sending, you agree to Shakti Gym’s rules.');
    await expect(page.locator('#privacy')).toHaveText('Only Shakti Gym sees your details.');
    await expect(page.locator('#summary')).toContainText('Rahul Sharma');
    await expect(page.locator('#summary-photo')).toHaveCount(0);
    // Neither a payment company nor a UPI ID: no choice, one line.
    await expect(page.locator('#pay-opts')).toBeHidden();
    await expect(page.locator('#pay-note')).toHaveText('You pay when you come to the gym. Nothing is paid on this page.');
    await noSideways(page);
    await shot(page, 'r950-join-3-from-app-agree-phone');
    await page.locator('#send').click();
    // The health tick: not ticked = not sent, and the line never says "second box" (there is one box).
    await expect(page.locator('#send-err')).toHaveText('Tick the box above to send. If you have a health problem, please talk to the gym first.');
    expect(sent).toHaveLength(0);
    await page.locator('#health').check();
    await page.locator('#send').click();
    await expect(page.locator('#done-title')).toHaveText('Sent to Shakti Gym');
    await expect(page.locator('#done-close')).toHaveText('You can close this page now.');
    // R-1055 NEGATIVE: an older app (no "app=1055" in the address) gets no "Back to MettleUp" (its link would fail there).
    await expect(page.locator('#done-app')).toBeHidden();
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ code: 'QA0002', name: 'Rahul Sharma', proof: APP_PROOF, adult: true, health: true, pay: 'desk' });
    expect(sent[0].photo).toBeUndefined();
    await shot(page, 'r950-join-4-from-app-sent-phone');
    expect(errors).toEqual([]);
  });

  test('R-1055: from a new app ("#t=<ticket>&app=1055"): the ticket still works and the done card has "Back to MettleUp"', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const { sent, tickets } = await servePage(page, { ticket: APP_TICKET });
    await page.goto(`https://app.mettleup.fit/m/QA0002#t=${TICKET}&app=1055`);
    await expect(page.locator('#title')).toHaveText('Shakti Gym');
    expect(tickets).toEqual([{ p_code: 'QA0002', p_ticket: TICKET }]);
    expect(new URL(page.url()).hash).toBe('');
    await expect(page.locator('#checked-line')).toHaveText('✓ Number verified: +91 98200 12345');
    await page.locator('#next1').click();
    await page.locator('input[name=plan][value=plan-month]').check();
    await page.locator('#next2').click();
    await page.locator('#photo-skip').click();
    await page.locator('#health').check();
    await page.locator('#send').click();
    await expect(page.locator('#done-title')).toHaveText('Sent to Shakti Gym');
    await expect(page.locator('#done-app')).toHaveText('Back to MettleUp');
    await expect(page.locator('#done-app')).toHaveAttribute('href', 'mettleup://joined');
    await see(page.locator('#done-app'));
    expect(sent).toHaveLength(1);
    // R-1226 (F555): nothing of the person is left, and the way back stays, also after a reload.
    await expectJoinerGone(page, RAHUL);
    await page.reload();
    await see(page.locator('#done-app'));
    await expectJoinerGone(page, RAHUL);
    // Hindi: the same button in Hindi.
    await page.locator('#lang').click();
    await expect(page.locator('#done-app')).toHaveText('MettleUp पर वापस जाएँ');
    await shot(page, 'r1055-join-back-to-app-phone');
    expect(errors).toEqual([]);
  });

  test('R-1055: "#app=1055" with no ticket, or with a ticket that does not work, still shows the way back at the end', async ({ page }) => {
    const { sent } = await servePage(page, { ticket: { error: 'BAD_TICKET' } });
    await page.goto(`https://app.mettleup.fit/m/QA0002#t=${TICKET}&app=1055`);
    await expect(page.locator('#title')).toHaveText('Shakti Gym');
    expect(new URL(page.url()).hash).toBe('');
    // The ticket did not work: the usual page with the WhatsApp check.
    await see(page.locator('#verify-box'));
    await aboutYou(page);
    await page.locator('input[name=plan][value=plan-month]').check();
    await page.locator('#next2').click();
    await page.locator('#photo-skip').click();
    await page.locator('#adult').check();
    await page.locator('#health').check();
    await page.locator('#send').click();
    await see(page.locator('#done'));
    await expect(page.locator('#done-app')).toHaveText('Back to MettleUp');
    expect(sent).toHaveLength(1);
  });

  test('a ticket that does not work: the usual page, the WhatsApp check, the 18+ tick, no extra error', async ({ page }) => {
    const { sent } = await servePage(page, { ticket: { error: 'BAD_TICKET' } });
    await page.goto(`https://app.mettleup.fit/m/QA0002#t=${TICKET}`);
    await expect(page.locator('#title')).toHaveText('Shakti Gym');
    expect(new URL(page.url()).hash).toBe('');
    await expect(page.locator('#first')).toHaveValue('');
    await see(page.locator('#verify-box'));
    await expect(page.locator('.err:visible')).toHaveCount(0);
    // Both name boxes are required, each with its own line.
    await page.locator('#next1').click();
    await expect(page.locator('#first-err')).toHaveText('Type your first name.');
    await expect(page.locator('#last-err')).toHaveText('Type your last name.');
    await aboutYou(page);
    await expect(page.locator('#checked-line')).toHaveText('✓ Number verified: +91 90000 77001');
    await page.locator('input[name=plan][value=plan-month]').check();
    await page.locator('#next2').click();
    await page.locator('#photo-skip').click();
    await see(page.locator('#adult'));
    await expect(page.locator('#adult-app')).toBeHidden();
    await expect(page.locator('#rules')).toHaveText('By sending, you agree to Shakti Gym’s rules.');
    await page.locator('#health').check();
    await page.locator('#send').click();
    await expect(page.locator('#send-err')).toContainText('18 or older');
    await page.locator('#adult').check();
    await page.locator('#send').click();
    await see(page.locator('#done'));
    expect(sent[0]).toMatchObject({ name: 'Ravi Kumar', proof: WA_PROOF, adult: true });
    await shot(page, 'r950-join-5-bad-ticket-sent-phone');
  });

  for (const [setup, info, words] of [
    ['payment company', { online: true, how: 'link', testMode: false }, ['Pay now (UPI or card)', 'Pay at the desk']],
    ['UPI ID only', { online: true, how: 'upi', testMode: false }, ['Pay now by UPI', 'Pay at the desk']],
    ['neither', { online: false }, null],
  ]) {
    test(`how you pay follows the gym: ${setup}`, async ({ page }) => {
      await servePage(page, { info });
      await page.goto('https://app.mettleup.fit/m/QA0002');
      await aboutYou(page);
      await page.locator('input[name=plan][value=plan-month]').check();
      await page.locator('#next2').click();
      await page.locator('#photo-skip').click();
      await see(page.locator('#step3'));
      if (words) {
        await see(page.locator('#pay-opts'));
        await expect(page.locator('#pay-online-words')).toHaveText(words[0]);
        await expect(page.locator('#pay-opts')).toContainText(words[1]);
        await expect(page.locator('#send')).toHaveText('Send and pay');
        await page.locator('input[name=pay][value=desk]').check();
        await expect(page.locator('#send')).toHaveText('Send to the gym');
      } else {
        await expect(page.locator('#pay-opts')).toBeHidden();
        await expect(page.locator('#pay-legend')).toBeHidden();
        await expect(page.locator('#pay-note')).toHaveText('You pay when you come to the gym. Nothing is paid on this page.');
        await expect(page.locator('#send')).toHaveText('Send to the gym');
      }
      await noSideways(page);
      await shot(page, `r950-join-6-pay-${setup.replace(/\W+/g, '-')}-phone`);
    });
  }

  test('the photo: from the gallery, made small, shown, sent; removed again; Back and Hindi', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const { sent } = await servePage(page, { ticket: APP_TICKET });
    await page.goto(`https://app.mettleup.fit/m/QA0002#t=${TICKET}`);
    await page.locator('#next1').click();
    await page.locator('input[name=plan][value=plan-month]').check();
    await page.locator('#next2').click();
    await expect(page.locator('#photo-face')).toBeHidden();
    // A picture that is not a picture: said plainly, Skip still there.
    await page.locator('#photo-file').setInputFiles({ name: 'notes.png', mimeType: 'image/png', buffer: Buffer.from('not a picture') });
    await expect(page.locator('#photo-err')).toHaveText('We could not read this photo. Try another one, or tap "Skip".');
    await see(page.locator('#photo-skip'));
    await page.locator('#photo-file').setInputFiles({ name: 'me.png', mimeType: 'image/png', buffer: PNG });
    await see(page.locator('#photo-face'));
    await expect(page.locator('#photo-err')).toBeHidden();
    await expect(page.locator('#photo-skip')).toBeHidden();
    await expect(page.locator('#photo-remove')).toHaveText('Remove this photo');
    await shot(page, 'r950-join-7-photo-added-phone');
    // Remove, add again.
    await page.locator('#photo-remove').click();
    await expect(page.locator('#photo-face')).toBeHidden();
    await see(page.locator('#photo-take'));
    await page.locator('#photo-file').setInputFiles({ name: 'me.png', mimeType: 'image/png', buffer: PNG });
    await page.locator('#photo-next').click();
    await see(page.locator('#step3'));
    await expect(page.locator('#summary')).toContainText('Photo');
    await see(page.locator('#summary-photo'));
    // Back from step 3 is the photo step, still holding the photo.
    await page.locator('#back3').click();
    await see(page.locator('#photo-face'));
    await page.locator('#lang').click();
    await expect(page.locator('#step-photo h2')).toContainText('अपने चेहरे की फ़ोटो जोड़ें');
    await expect(page.locator('#photo-only')).toHaveText('आपकी फ़ोटो सिर्फ़ Shakti Gym देखेगा।');
    await shot(page, 'r950-join-8-photo-step-phone-hi');
    await page.locator('#photo-next').click();
    await expect(page.locator('#adult-app')).toContainText('MettleUp');
    await expect(page.locator('#rules')).toHaveText('भेजकर आप Shakti Gym के नियम मानते हैं।');
    await page.locator('#lang').click();
    await page.locator('#health').check();
    await expectJoinerHeld(page, RAHUL);
    await page.locator('#send').click();
    await see(page.locator('#done'));
    // R-1226 (F555): the photo, the name and the number are gone from this phone.
    await expectJoinerGone(page, RAHUL);
    // Only a small JPEG goes (the Worker refuses anything else); the address never carried it.
    expect(sent[0].photo).toMatch(/^\/9j\/[A-Za-z0-9+/]+={0,2}$/);
    expect(sent[0].photo.length).toBeLessThan(60000);
    expect(errors).toEqual([]);
  });
});

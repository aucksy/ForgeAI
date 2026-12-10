// R-916 (owner approved the board Sat 5 Dec 2026 ~17:40 IST: "Yes, build it"; docs/designs/R-916-board.dc.html).
// UAT: a member who joined in the MettleUp app with NO confirmed number can be added to the list from their row, sold
// a plan, and then shows as ONE person. Every step taps the real screen; the server is the pretend one (support.mjs).
// Pictures of every board state, light and dark, go to e2e/.results/uat/r916-<theme>-<state>.png (CI uploads them as
// "dashboard-uat-pictures").
//
// The gym's list: Digvijay Singh and Kiran Rao. In the app, no number confirmed: Seeta Pahuja (not on the list),
// Digvijay Singh and Kiran Rao (same names as the list people).
//  1. today/fixed: Seeta's row says "Not on your list yet. Tap to add them." (never the old dead-end line); the
//     same-name rows ask "Is this the ... on your list?".
//  2. form: tapping Seeta opens "Add member" with her name, an EMPTY number and the note (W2).
//  3. page: after saving, her page shows "Number not confirmed in the app" with the next step and the pill.
//  4. done: after "Sell membership", Members shows ONE Seeta row: "In the app · number not confirmed", her app row gone.
//  5. "Joined in the app": her card opens her page now (never the add form again).
//  6. sameName: "Yes, same person" on Digvijay: the one-time line, one row.
//  7. sameNameNo: "Not the same person" on Kiran: the row offers the add, the question never comes back.
//  8. formSameName: tapping Kiran's row now opens the form with "Someone named Kiran Rao is already on your list."
//  9. mismatch: Seeta's app later confirms a different number: the row asks; "Use the app's number" joins them.
// 10. Separate: on Digvijay's page, "Not the same person? Separate them" -> Separate: two rows again.
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import {
  addMember,
  addPlan,
  noPlanNow,
  open,
  openApp,
  see,
  sell,
  sheet,
  startOnlineGym,
  formNext,
} from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });

const go = (page, path) =>
  page.evaluate((p) => {
    window.location.hash = p;
  }, path);

const appPerson = (id, name, phone = null, joined = '2026-10-15T10:00:00Z') => ({
  member_id: id,
  name,
  phone,
  roster_id: null,
  joined_at: joined,
  last_seen: '2026-10-16T10:00:00Z',
  orders: 0,
  spent_p: 0,
});

const OLD_DEAD_END = 'Their mobile number is not confirmed yet, so it is not linked to a member on your list.';

for (const theme of ['light', 'dark']) {
  test(`R-916 ${theme}: add an app member with no confirmed number, one person, same-name questions, separate`, async ({ page }) => {
    test.setTimeout(180_000);
    const shot = async (name) => {
      await page.waitForTimeout(300);
      await page.screenshot({ path: `${DIR}/r916-${theme}-${name}.png`, fullPage: true });
    };
    await page.addInitScript((t) => localStorage.setItem('forgeai.theme.v1', t), theme);
    const server = await openApp(page);
    await startOnlineGym(page);
    await addPlan(page, { name: 'Monthly', price: '1000' });
    await addMember(page, { name: 'Digvijay Singh', phone: '98290 18608' });
    await addMember(page, { name: 'Kiran Rao', phone: '98290 12345' });
    server.appMembers = [
      appPerson('app-seeta', 'Seeta Pahuja', null, '2026-10-16T08:00:00Z'),
      appPerson('app-dig', 'Digvijay Singh'),
      appPerson('app-kiran', 'Kiran Rao', null, '2026-10-14T10:00:00Z'),
    ];
    await go(page, '/');
    await open(page, 'Members');
    const main = page.getByRole('main');

    // 1. The rows: Seeta can be added; the same names ask; the old dead-end line is gone.
    const seeta = main.getByRole('button', { name: 'Seeta Pahuja: Not on your list yet. Tap to add them.' });
    await see(seeta);
    await see(main.getByText('Is this the Digvijay Singh on your list?'));
    await see(main.getByText('Is this the Kiran Rao on your list?'));
    await expect(main.getByText(OLD_DEAD_END)).toHaveCount(0);
    await shot('today');

    // 2. Tap Seeta: "Add member", her name, an empty number, the note.
    await seeta.tap();
    await expect.poll(() => page.evaluate(() => window.location.hash)).toContain('/members/new');
    const form = sheet(page, 'Add member');
    await see(form);
    await expect(form.getByLabel('Mobile number')).toHaveValue('');
    await see(form.getByText(/^Seeta Pahuja joined in the MettleUp app but has not confirmed their mobile number\./));
    await shot('form');

    // 3. Save with the number she gives: her page, the note and the pill.
    await form.getByLabel('Mobile number').fill('98290 55210');
    // R-978 redesign: the Name step keeps her name; this journey sells the plan from her page (step 4).
    await formNext(form);
    await expect(form.getByLabel('Full name')).toHaveValue('Seeta Pahuja');
    await formNext(form);
    await noPlanNow(form);
    await form.getByRole('button', { name: 'Add member' }).tap();
    await expect(form).toBeHidden();
    await see(page.getByRole('heading', { name: 'Seeta Pahuja', exact: true }));
    await see(main.getByText('Number not confirmed in the app', { exact: true }));
    await see(main.getByText(/Then tap “Yes, it’s theirs” under “Numbers to confirm”\.$/));
    await see(main.getByText('In the app · number not confirmed', { exact: true }));
    await see(main.getByTestId('r916-remind-whatsapp'));
    await expect(main.getByTestId('r916-remind-whatsapp')).toHaveText('Remind on WhatsApp');
    await shot('page');

    // 4. Sell a plan; Members shows ONE Seeta row.
    await sell(page, { received: '1000' });
    await go(page, '/members');
    await see(main.getByRole('link', { name: /Seeta Pahuja/ }));
    await expect(main.getByRole('button', { name: /^Seeta Pahuja: / })).toHaveCount(0);
    await see(main.getByText('In the app · number not confirmed', { exact: true }));
    await shot('done');

    // 5. "Joined in the app": her card opens her page, never the add form.
    await go(page, '/members/app');
    await main.getByTestId('joined-app-card').filter({ hasText: 'Seeta Pahuja' }).tap();
    await expect.poll(() => page.evaluate(() => window.location.hash)).not.toContain('/members/new');
    await see(page.getByRole('heading', { name: 'Seeta Pahuja', exact: true }));

    // 6. "Yes, same person" on Digvijay.
    await go(page, '/members');
    await see(main.getByText('Is this the Digvijay Singh on your list?'));
    await shot('sameName');
    const digBlock = main.getByTestId('r916-question').filter({ hasText: 'Is this the Digvijay Singh on your list?' });
    await digBlock.getByTestId('r916-same-yes').tap();
    await see(page.getByText(/^Digvijay Singh now shows as one person in your member list\./));
    await expect(main.getByText('Is this the Digvijay Singh on your list?')).toHaveCount(0);
    await shot('sameNameYes');

    // 7. "Not the same person" on Kiran: the row offers the add; the question is gone for good.
    const kiranBlock = main.getByTestId('r916-question').filter({ hasText: 'Is this the Kiran Rao on your list?' });
    await kiranBlock.getByTestId('r916-not-same').tap();
    const kiran = main.getByRole('button', { name: 'Kiran Rao: Not on your list yet. Tap to add them.' });
    await expect(main.getByText('Is this the Kiran Rao on your list?')).toHaveCount(0);
    await expect(page.getByText(/^Digvijay Singh now shows as one person/)).toHaveCount(0);
    await expect(main.getByTestId('r916-question').filter({ hasText: 'Kiran Rao' })).toHaveCount(0);
    await see(kiran);
    await shot('sameNameNo');

    // 8. The form asks before a second Kiran Rao.
    await kiran.tap();
    const form2 = sheet(page, 'Add member');
    await see(form2.getByText('Someone named Kiran Rao is already on your list.'));
    await expect(form2.getByText(/joined in the MettleUp app but has not confirmed/)).toHaveCount(0);
    await shot('formSameName');
    // "Add as a new person" hides the note; "Open their page" goes to the Kiran Rao on the list.
    await form2.getByTestId('r916-form-add-new').tap();
    await expect(form2.getByText('Someone named Kiran Rao is already on your list.')).toHaveCount(0);
    await form2.getByRole('button', { name: 'Cancel' }).tap();
    await expect(form2).toBeHidden();
    await go(page, '/members');
    await kiran.tap();
    await see(form2.getByText('Someone named Kiran Rao is already on your list.'));
    await form2.getByTestId('r916-form-open-page').tap();
    await expect(form2).toBeHidden();
    await see(page.getByRole('heading', { name: 'Kiran Rao', exact: true }));

    // 9. Seeta's app confirms a different number: the row asks; "Use the app’s number" joins them.
    server.appMembers = server.appMembers.map((a) => (a.member_id === 'app-seeta' ? { ...a, phone: '+919829055201' } : a));
    await go(page, '/');
    await open(page, 'Members');
    await see(main.getByText(/^This person confirmed \+91 98290 55201 in their app, but your list has \+91 98290 55210/));
    await shot('mismatch');
    const seetaAsk = main.getByTestId('r916-question').filter({ hasText: 'Is this the Seeta Pahuja on your list?' });
    await seetaAsk.getByTestId('r916-use-app-number').tap();
    await expect(main.getByRole('button', { name: /^Seeta Pahuja: / })).toHaveCount(0);

    // 10. Separate Digvijay from the app entry on his page: two rows again.
    await main.getByRole('link', { name: /Digvijay Singh/ }).first().tap();
    await see(main.getByText('Number not confirmed in the app', { exact: true }));
    await main.getByTestId('r916-separate').tap();
    const sep = sheet(page, 'Separate Digvijay Singh from the app entry?');
    await see(sep);
    await shot('separate');
    // "Keep" closes it with nothing changed; then Separate for real.
    await sep.getByTestId('r916-separate-keep').tap();
    await expect(sep).toBeHidden();
    await see(main.getByText('Number not confirmed in the app', { exact: true }));
    await main.getByTestId('r916-separate').tap();
    await see(sep);
    await sep.getByTestId('r916-separate-confirm').tap();
    await expect(sep).toBeHidden();
    await expect(main.getByText('Number not confirmed in the app', { exact: true })).toHaveCount(0);
    await go(page, '/members');
    await see(main.getByRole('button', { name: 'Digvijay Singh: Not on your list yet. Tap to add them.' }));
  });
}

test.describe('on a computer', () => {
  test.use({ viewport: { width: 1280, height: 900 }, isMobile: false, hasTouch: true });

  test('R-916 on a computer: the question sits in the table row; the add form from the row', async ({ page }) => {
    test.setTimeout(120_000);
    const server = await openApp(page);
    await startOnlineGym(page);
    await addMember(page, { name: 'Digvijay Singh', phone: '98290 18608' });
    server.appMembers = [appPerson('app-seeta', 'Seeta Pahuja'), appPerson('app-dig', 'Digvijay Singh')];
    await go(page, '/members');
    const main = page.getByRole('main');
    const row = main.getByRole('row').filter({ hasText: 'Is this the Digvijay Singh on your list?' });
    await see(row.getByTestId('r916-same-yes'));
    await see(main.getByRole('button', { name: 'Seeta Pahuja: Not on your list yet. Tap to add them.' }));
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${DIR}/r916-computer-members.png`, fullPage: true });
    await main.getByRole('button', { name: 'Seeta Pahuja: Not on your list yet. Tap to add them.' }).click();
    await see(sheet(page, 'Add member').getByLabel('Mobile number'));
    await expect(sheet(page, 'Add member').getByTestId('r978-step-name')).toContainText('Seeta Pahuja');
  });
});

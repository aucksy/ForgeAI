/**
 * R-894 G5 pictures and G6 runs (No gaps v3), on a phone (390) and a computer, light and dark:
 *  1. Joining fee only on a member's first plan (owner, 2 Dec 2026, R-827 Q5 b). A member whose FIRST plan carried no
 *     fee (Starter, Rs 0 joining fee) renews onto Monthly (Rs 500 joining fee): the Renew sheet adds no joining fee,
 *     says why ("No joining fee. Charged once, on a member's first plan."), and the saved plan holds Rs 0 fee.
 *     A brand-new member buying Monthly still sees the Rs 500 fee (the contrast picture).
 *  2. Counts say "1 member" and "1 day", never "1 members" / "1 days": Today with one member's fee due, and
 *     Freeze / extra days with 1 day ("Add 1 day", "Plan moved 1 day later.").
 *  3. Life events on the Renew sheet (G6): turn and back, leave and come back (also screen off and on), 10 minutes
 *     open (server calls counted), no internet while it opens, the page reloaded (a phone browser killing the tab).
 *  4. Every control on the Renew sheet's Payment and Check steps tapped once (regression_30d).
 * Pictures in e2e/.results/uat/r894-*.png (CI uploads them as "dashboard-uat-pictures"). Fake numbers only.
 */
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { addMember, addPlan, expectFitsPhone, open, openApp, see, sellSave, sellTo, sheet, startOnlineGym, themeByEvents, wait } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });

/** A count of one written as many: what R-894 removed. */
const WRONG_ONE = /\b1 (members|days|visits|sessions|weeks|months|payments|receipts|plans)\b/;

async function shot(page, name) {
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${DIR}/r894-${name}.png`, fullPage: false });
}

/** Light, then dark, then back to light. */
async function shotBoth(page, name) {
  // The panel can open dark (the first run's "light" picture 1 was dark): set light first, never assume it.
  await themeByEvents(page, 'light');
  await shot(page, `${name}-light`);
  await themeByEvents(page, 'dark');
  await shot(page, `${name}-dark`);
  await themeByEvents(page, 'light');
}

async function noWrongOne(page, where) {
  const text = (await page.locator('body').innerText()).replace(/\s+/g, ' ');
  expect(text.match(WRONG_ONE)?.[0] ?? null, `a count of one written as many ${where}`).toBeNull();
}

async function turnAndBack(page, where) {
  const was = page.viewportSize();
  await page.setViewportSize({ width: was.height, height: was.width });
  await page.waitForTimeout(200);
  await page.setViewportSize(was);
  if (was.width <= 400) await expectFitsPhone(page, `after turning ${where}`);
}

async function leaveAndComeBack(page) {
  await page.evaluate(() => {
    const set = (hidden) => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (hidden ? 'hidden' : 'visible') });
      document.dispatchEvent(new Event('visibilitychange'));
      window.dispatchEvent(new Event(hidden ? 'blur' : 'focus'));
    };
    set(true);
    set(false);
  });
}

const go = (page, path) =>
  page.evaluate((p) => {
    window.location.hash = p;
  }, path);

for (const size of ['phone', 'computer']) {
  test.describe(`R-894 on a ${size}`, () => {
    // The shared setup helpers walk the phone tab bar, so setup runs at phone width; the computer run widens after.
    test.use({ viewport: { width: 390, height: 844 } });
    const tap = (l) => (size === 'phone' ? l.tap() : l.click());
    const wide = async (page) => {
      if (size === 'computer') await page.setViewportSize({ width: 1280, height: 900 });
    };

    /** The Renew sheet on its Payment step with Monthly picked. Ends with the checks that must always hold. */
    async function renewToPayment(page) {
      await tap(page.getByRole('button', { name: 'Renew', exact: true }).first());
      const s = sheet(page, 'Renew membership');
      await see(s.getByRole('heading', { name: 'Which plan do they want?' }));
      await tap(s.getByRole('radio', { name: /^Monthly/ }));
      await expect(s.getByRole('radio', { name: /^Monthly/ })).toHaveAttribute('aria-checked', 'true');
      await tap(s.getByTestId('r978-next'));
      await see(s.getByRole('heading', { name: 'How much did they pay now?' }));
      await feeStaysOff(s);
      return s;
    }

    async function feeStaysOff(s) {
      await expect(s.getByTestId('sale-total')).toContainText('₹1,500');
      await expect(s.getByTestId('r978-bill')).toContainText('₹1,500');
      await expect(s.getByTestId('r978-bill')).not.toContainText('Joining fee');
      await expect(s.getByTestId('sale-no-fee')).toHaveText('No joining fee. Charged once, on a member’s first plan.');
    }

    test(`${size}: a renewal after a first plan with no joining fee adds none; counts of one say "1 member", "1 day"`, async ({ page }) => {
      test.setTimeout(180_000);
      const server = await openApp(page);
      await startOnlineGym(page);
      await addPlan(page, { name: 'Starter', price: '1000', joining: '0', months: '1' });
      await addPlan(page, { name: 'Monthly', price: '1500', joining: '500', months: '1' });

      // Contrast: a brand-new member's first plan carries the Rs 500 joining fee.
      await addMember(page, { name: 'Kiran Rao', phone: '98290 41155' });
      await wide(page);
      await tap(page.getByRole('button', { name: 'Sell membership', exact: true }).first());
      const first = sheet(page, 'Sell membership');
      await see(first.getByRole('heading', { name: 'Which plan do they want?' }));
      await tap(first.getByRole('radio', { name: /^Monthly/ }));
      await sellTo(first, 'payment');
      await expect(first.getByTestId('sale-total')).toContainText('₹2,000');
      await expect(first.getByTestId('r978-bill')).toContainText('Joining fee');
      await expect(first.getByTestId('sale-no-fee')).toHaveCount(0);
      await shotBoth(page, `${size}-1-first-plan-has-fee`);
      await tap(first.getByTestId('sale-full'));
      await tap(first.getByTestId('tile-sale-paid-by-cash'));
      await sellSave(first);
      await see(page.getByText(/^Membership saved\./));
      await expect(page.getByText(/^Membership saved\./)).toHaveCount(0, { timeout: 20_000 });

      // Asha's first plan is Starter, which has no joining fee; nothing paid yet, so one member has a fee due.
      if (size === 'computer') await page.setViewportSize({ width: 390, height: 844 });
      await addMember(page, { name: 'Asha Nair', phone: '98290 41144' });
      await tap(page.getByRole('button', { name: 'Sell membership', exact: true }).first());
      const starter = sheet(page, 'Sell membership');
      await see(starter.getByRole('heading', { name: 'Which plan do they want?' }));
      await tap(starter.getByRole('radio', { name: /^Starter/ }));
      await sellTo(starter, 'payment');
      await expect(starter.getByTestId('sale-total')).toContainText('₹1,000');
      await expect(starter.getByTestId('r978-bill')).not.toContainText('Joining fee');
      await tap(starter.getByTestId('sale-nothing'));
      await sellSave(starter);
      await see(page.getByText(/^Membership saved\./));
      await expect(page.getByText(/^Membership saved\./)).toHaveCount(0, { timeout: 20_000 });
      const memberPage = await page.evaluate(() => window.location.hash);

      // Today: one member's fee is due: "1 member", never "1 members".
      await wide(page);
      await go(page, '/');
      await see(page.getByRole('heading', { name: 'Today', exact: true }), { timeout: 15_000 });
      await see(page.getByText(/\b1 member\b/));
      await noWrongOne(page, 'on Today');
      await shotBoth(page, `${size}-2-today-one-member`);

      // Renew Asha onto Monthly: the Rs 500 fee is not added (her first plan was Starter).
      await go(page, memberPage.replace(/^#/, ''));
      await see(page.getByRole('heading', { name: 'Asha Nair', exact: true }), { timeout: 15_000 });
      let s = await renewToPayment(page);
      await expectFitsPhone(page, 'in Renew membership');
      await shotBoth(page, `${size}-3-renewal-no-fee`);

      // G6 life events on the open Renew sheet.
      await turnAndBack(page, 'with Renew open');
      await feeStaysOff(s);
      await leaveAndComeBack(page);
      await feeStaysOff(s);
      const callsBefore = server.calls.length;
      await wait(page, 10 * 60_000);
      const callsIn10 = server.calls.length - callsBefore;
      console.log(`R-894 life ${size}: server calls in 10 minutes with Renew open: ${callsIn10}`);
      expect(callsIn10).toBeLessThanOrEqual(120);
      await feeStaysOff(s);
      await shot(page, `${size}-4-renewal-after-10-min`);

      // The page reloads (a phone browser kills the tab): the sheet is gone, nothing was saved, Renew again works.
      const saved = () => [...server.records.values()].filter((r) => (r.k === 'payment' || r.k === 'membership') && !r.x).length;
      const before = saved();
      await page.reload();
      await see(page.getByRole('heading', { name: 'Asha Nair', exact: true }), { timeout: 20_000 });
      await expect(page.getByRole('dialog')).toHaveCount(0);
      expect(saved()).toBe(before);

      // No internet while the sheet opens: the fee rule is worked out on the device, so the answer is the same.
      await page.context().setOffline(true);
      s = await renewToPayment(page);
      await shot(page, `${size}-5-renewal-offline`);
      await page.context().setOffline(false);

      // regression_30d: every control on the Payment and Check steps, once.
      await tap(s.getByTestId('sale-give-discount'));
      await see(s.getByLabel(/Discount/).first());
      await tap(s.getByRole('button', { name: 'Change price' }));
      await see(s.getByLabel('Plan price'));
      // Blank means "use the plan's price" (the box shows it as its placeholder).
      await expect(s.getByLabel('Plan price')).toHaveValue('');
      await expect(s.getByLabel('Plan price')).toHaveAttribute('placeholder', '₹1,500');
      await feeStaysOff(s);
      await tap(s.getByTestId('sale-full'));
      await expect(s.getByLabel('Received now')).toHaveValue('1500');
      await tap(s.getByTestId('sale-nothing'));
      await expect(s.getByLabel('Received now')).toHaveValue('');
      await tap(s.getByTestId('sale-full'));
      const ways = s.getByRole('radiogroup', { name: 'Paid by' }).getByRole('radio');
      const wayCount = await ways.count();
      expect(wayCount).toBeGreaterThanOrEqual(4);
      for (let i = 0; i < wayCount; i += 1) {
        await tap(ways.nth(i));
        await expect(ways.nth(i)).toHaveAttribute('aria-checked', 'true');
      }
      await tap(s.getByTestId('tile-sale-paid-by-cash'));
      await feeStaysOff(s);
      await tap(s.getByTestId('sale-change-day'));
      await see(s.getByLabel('Received on'));
      await tap(s.getByTestId('sale-add-note'));
      await see(s.getByLabel('Notes about this plan (optional)'));
      await tap(s.getByTestId('r978-back'));
      await see(s.getByRole('heading', { name: 'Which plan do they want?' }));
      await expect(s.getByRole('radio', { name: /^Monthly/ })).toHaveAttribute('aria-checked', 'true');
      await tap(s.getByTestId('r978-next'));
      await feeStaysOff(s);
      await tap(s.getByTestId('r978-next'));
      await see(s.getByTestId('r978-step-body-check'));
      await expect(s.getByTestId('r978-check-plan')).toContainText('Monthly');
      await expect(s.getByTestId('r978-check-payment')).toContainText('₹1,500');
      await noWrongOne(page, 'on Check and save');
      await shotBoth(page, `${size}-6-renewal-check`);
      await tap(s.getByTestId('r978-change-payment'));
      await see(s.getByTestId('r978-step-body-payment'));
      await tap(s.getByTestId('r978-next'));
      expect(saved()).toBe(before);
      await tap(s.getByTestId('sell-confirm'));
      await see(page.getByText(/^Membership saved\./));
      await expect.poll(saved).toBe(before + 2);

      // What the database row holds: the Monthly renewal carries a Rs 0 joining fee.
      const monthly = [...server.records.values()].filter((r) => r.k === 'membership' && !r.x && r.d.planName === 'Monthly');
      const ashaMonthly = monthly.filter((r) => r.d.priceP === 150000 && (r.d.joiningFeeP ?? 0) === 0);
      expect(ashaMonthly.length, 'Asha’s Monthly renewal saved with no joining fee').toBe(1);
      expect(monthly.some((r) => r.d.joiningFeeP === 50000), 'Kiran’s first Monthly kept its Rs 500 fee').toBe(true);

      // Freeze / extra days with 1 day: "Add 1 day", then "Plan moved 1 day later."
      await expect(page.getByText(/^Membership saved\./)).toHaveCount(0, { timeout: 20_000 });
      await tap(page.getByRole('button', { name: 'Freeze / extra days' }).first());
      const f = sheet(page, 'Freeze / extra days');
      await see(f);
      await f.getByLabel('Or type the days (1–365)').fill('1');
      await see(f.getByRole('button', { name: 'Add 1 day' }));
      await noWrongOne(page, 'in Freeze / extra days');
      await shotBoth(page, `${size}-7-freeze-one-day`);
      await tap(f.getByRole('button', { name: 'Add 1 day' }));
      await see(page.getByText('Plan moved 1 day later.'));
      await noWrongOne(page, 'on the member page after a 1-day freeze');
      await shot(page, `${size}-8-member-after-one-day`);
    });
  });
}

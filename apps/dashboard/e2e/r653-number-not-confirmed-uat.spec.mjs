// R-653 (A-02, Q2 = A; supabase 0123): an enquiry a web form made ("Ask the gym", "Bring a friend", the web page chat)
// says "Number not confirmed" under its number. A Join online enquiry never does (WhatsApp confirmed that number),
// and neither does one the desk typed. Fake numbers only.
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { NOW, TODAY, expectFitsPhone, open, openApp, startOnlineGym } from './support.mjs';

// The kept UAT pictures (ci.yml uploads e2e/.results/uat as dashboard-uat-pictures).
const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });

function enquiry(server, id, name, phone, extra = {}) {
  server.version += 1;
  const d = {
    id, gymId: server.gym.gymId, name, phone, interest: null, followUpOn: TODAY, status: 'open', memberId: null,
    source: null, createdAt: NOW.getTime(), updatedAt: NOW.getTime(), ...extra,
  };
  server.records.set(`enquiry:${id}`, { k: 'enquiry', id, x: false, ver: server.version, d });
}

test('R-653 Enquiries: "Number not confirmed" on a web form enquiry only', async ({ page }) => {
  const server = await openApp(page);
  await startOnlineGym(page);
  // As 0123 keeps them: a friend invite (marked), a walk-in the desk typed (not marked), and a Join online enquiry
  // (never marked, even if an odd server marked it).
  enquiry(server, 'friend-0001', 'Ravi Kumar', '+919829066001', {
    source: 'friend', interest: 'Best time to train: Evening', numberNotChecked: true,
    referral: { by: 'Asha Rao', memberId: null, time: 'evening' },
  });
  enquiry(server, 'walk-0001', 'Sunil Rao', '+919829066002', { interest: '3 months, evening batch' });
  enquiry(server, 'join-0001', 'Pooja Meena', '+919829066003', {
    numberNotChecked: true,
    selfJoin: {
      v: 1, name: 'Pooja Meena', gender: 'female', planId: 'p1', planName: 'Monthly', durationUnit: 'month', durationCount: 1,
      priceP: 150000, joiningFeeP: 0, totalP: 150000, startsOn: TODAY, pay: 'desk', paid: false, phoneChecked: true,
      lang: 'en', consents: { adultAt: NOW.getTime(), healthAt: NOW.getTime(), wording: '2026-11-14' }, at: NOW.getTime(),
    },
  });
  await page.reload();
  await open(page, 'Enquiries');
  const main = page.getByRole('main');
  await expect(main.getByText('Ravi Kumar').first()).toBeVisible({ timeout: 15_000 });
  await expect(main.getByText('Sunil Rao').first()).toBeVisible();

  const marks = main.getByTestId('number-not-confirmed');
  await expect(marks).toHaveCount(1);
  await expect(marks).toContainText('Number not confirmed');
  // Ravi came from a friend invite: the line names that, not the web page, and names Ravi as the one who typed it
  // (desk feel review 29 Nov: "The person" left readers asking which person).
  await expect(marks).toContainText('Ravi Kumar typed this number on a “Bring a friend” invite, so it may be wrong. When you call, first make sure you are talking to Ravi Kumar.');
  await expect(marks).not.toContainText('The person');
  await expect(marks).not.toContainText('web page');
  await expectFitsPhone(page, 'on Enquiries with a number not confirmed');
  await page.screenshot({ path: `${DIR}/r653-enquiries-number-not-confirmed.png`, fullPage: true });
});

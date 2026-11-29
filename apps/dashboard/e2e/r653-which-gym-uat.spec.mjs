// R-653 (A-02, supabase 0121): a mobile number and PIN on the logins of two gym businesses no longer opens the one
// "seen last". The panel asks "Which gym?" and opens only the picked one (staff_sign_in_gym). Fake numbers only.
import { expect, test } from '@playwright/test';

import { OWNER, expectFitsPhone, open, openApp, sheet, startOnlineGym, typeSignIn } from './support.mjs';

const OWNER_TEN = '9829012345';
const TWO_GYMS = [
  { gymId: 'gym-a', gymName: OWNER.gym, role: 'owner', madeAt: '2026-10-01T04:30:00Z' },
  { gymId: 'gym-b', gymName: 'Body Shop Gym', role: 'staff', madeAt: '2026-03-01T04:30:00Z' },
];

async function signOutHere(page) {
  await open(page, 'Staff & sign-in');
  await page.getByRole('button', { name: 'Sign out of this device' }).tap();
  await sheet(page, 'Sign out of this device?').getByRole('button', { name: 'Sign out' }).tap();
  await expect(page.getByText('You are signed out of this device.')).toBeVisible();
}

test('R-653 Which gym?: a number on two gyms picks one, and only that one opens', async ({ page }) => {
  const server = await openApp(page);
  server.pinServer = true;
  await startOnlineGym(page);
  await signOutHere(page);
  server.pickGyms.set(OWNER_TEN, TWO_GYMS);

  // The right PIN: the list, not a gym.
  await typeSignIn(page, OWNER.phone, OWNER.pin);
  await expect(page.getByRole('heading', { name: 'Which gym?' })).toBeVisible();
  await expect(page.getByText('Your mobile number is added to more than one gym. Pick the gym you want to open now.')).toBeVisible();
  await expect(page.getByRole('button', { name: `${OWNER.gym} · Owner` })).toBeVisible();
  await expectFitsPhone(page, 'on Which gym?');
  await page.screenshot({ path: test.info().outputPath('which-gym.png'), fullPage: true });
  expect(server.calls.filter((c) => c === 'staff_sign_in_gym')).toHaveLength(0);

  // Back: the sign-in form again, nothing opened.
  await page.getByRole('button', { name: 'Back to sign in', exact: true }).tap();
  await expect(page.getByRole('heading', { name: 'Which gym?' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Today', exact: true })).toHaveCount(0);

  // Pick the other gym: only that one is asked for.
  await typeSignIn(page, OWNER.phone, OWNER.pin);
  await page.getByRole('button', { name: 'Body Shop Gym · Staff' }).tap();
  await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeVisible({ timeout: 15_000 });
  expect(server.picked).toEqual(['gym-b']);
});

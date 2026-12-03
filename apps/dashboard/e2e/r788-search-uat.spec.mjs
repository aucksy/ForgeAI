// R-788 (OWNER-INBOX F306) G5 pictures: the trainer's exercise picker (Workout plans -> + New plan -> Start empty ->
// "Add an exercise") finds exercises by the body area a person types: "back" lists pulldowns and rows, "legs" squats,
// "core" planks, and the Hindi "peeth" the same as "back". An exact name still comes first. Pictures go to
// e2e/.results/uat (CI uploads them as "dashboard-uat-pictures"): phone-r788-*.png.
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { expectFitsPhone, open, openApp, sheet, startDemo } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });

test('R-788 exercise picker: back, peeth, legs and core find their exercises; an exact name stays first', async ({ page }) => {
  await openApp(page);
  await startDemo(page);
  await open(page, 'Workout plans');
  await page.getByRole('button', { name: '+ New plan' }).first().tap();
  await sheet(page, 'New workout plan').getByRole('button', { name: /^Start empty/ }).tap();
  const s = sheet(page, 'New workout plan');
  const box = s.getByRole('searchbox', { name: /^Search: bench/ });
  // The picker's result rows ("+ <name>"), not the builder's own "+ Add day" button.
  const rows = s.getByRole('button', { name: /^\+ (?!Add day$)/ });
  const shot = async (name) => {
    await page.waitForTimeout(300);
    // The results sit under the box, inside the sheet's scrolling body: bring the last row up so the box and
    // its rows show together.
    await rows.last().scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${DIR}/${name}.png` });
  };

  await box.fill('back');
  await expect(rows.filter({ hasText: /Pulldown/ }).first()).toBeVisible();
  await expectFitsPhone(page, 'in the picker after "back"');
  await shot('phone-r788-1-back');

  await box.fill('peeth');
  await expect(rows.filter({ hasText: /Pulldown/ }).first()).toBeVisible();
  await shot('phone-r788-2-peeth');

  await box.fill('legs');
  await expect(rows.filter({ hasText: /Squat/ }).first()).toBeVisible();
  await shot('phone-r788-3-legs');

  await box.fill('core');
  await expect(rows.filter({ hasText: /Plank|Crunch/ }).first()).toBeVisible();
  await shot('phone-r788-4-core');

  // An exact name is the first row, never pushed down by area matches.
  await box.fill('back extension');
  await expect(rows.first()).toContainText(/Back Extension/i);
  await shot('phone-r788-5-exact-name');
});

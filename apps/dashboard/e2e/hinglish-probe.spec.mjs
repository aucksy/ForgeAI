// R-1415 (openspec calm-today): the parts of its scenarios that no other test looks at. The fresh reader of 31 Dec 2026 found
// them. The other parts are in today-calm, today-jobs, today-rows-end, desk-side-parts and offline-money-said.
import { mkdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';

import { NOW, TODAY, formStep, installAlertInbox, installQuestions, installTalk, see, sheet, toCheck } from './support.mjs';
import { calmGym, every, person, put, show } from './today-calm.seed.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
test.describe.configure({ timeout: 240_000 });
test.use({ serviceWorkers: 'block' });

const PHONE = { width: 360, height: 800, theme: 'dark' };
const line = (page, kind) => page.getByTestId(`needs-you-${kind}`);
const kept = (server, k, id) => server.records.get(`${k}:${id}`)?.d;
const at = Date.parse(`${TODAY}T09:00:00+05:30`);
const shot = (page, name) => page.screenshot({ path: `${DIR}/calm-part-${name}.png`, animations: 'disabled' });
/** To another page the way a tap goes there: no reload. */
const goTo = (page, path) => page.evaluate((p) => { window.location.hash = p; }, path);
/** True while the page was not loaded again. */
const mark = (page) => page.evaluate(() => { window.__same = true; });
const same = (page) => page.evaluate(() => window.__same === true);

test('41 PROBE Hinglish: every line, and the cards that open', async ({ page }) => {
  await calmGym(page, 'busy');
  await show(page, { ...PHONE, lang: 'hinglish' });
  await page.getByTestId('needs-show-more').click();
  console.log(`PROBE 41 lines: ${(await page.getByTestId('needs-lines').locator('li:visible > button').allInnerTexts()).join(' | ').replace(/\n/g, ' / ')}`);
  await line(page, 'plan-request').click();
  await see(page.locator('[data-request-row="req-1"]'));
  console.log(`PROBE 41 plan card: ${(await page.locator('[data-request-row]:visible').allInnerTexts()).join(' | ').replace(/\n/g, ' / ')}`);
  await shot(page, '41-plan-card');
  await line(page, 'phone-link').click();
  await see(page.locator('[data-request-row="link-1"]'));
  console.log(`PROBE 41 number card: ${(await page.locator('[data-request-row]:visible').allInnerTexts()).join(' | ').replace(/\n/g, ' / ')}`);
  await shot(page, '41-number-card');
});


// Try-out only (R-1415, scenario 37): pictures of every other page, once with the shared card and title as they were
// before this change (KIT=old) and once as they are now. The workflow compares them byte for byte.
import { mkdirSync } from 'node:fs';
import { test } from '@playwright/test';
import { calmGym, show } from './today-calm.seed.mjs';

const DIR = `e2e/.kit/${process.env.KIT}`;
mkdirSync(DIR, { recursive: true });
test.use({ serviceWorkers: 'block' });
const PATHS = ['/members', '/members/asha', '/attendance', '/attendance/risk', '/enquiries', '/settings/invite', '/money', '/money/dues', '/plans', '/shop', '/expenses', '/growth', '/trainers', '/workouts', '/diet', '/challenges', '/messages', '/messages/offer', '/settings/branding', '/settings/timings', '/settings', '/settings/people', '/feedback', '/more', '/setup', '/assistant', '/numbers/owed'];

for (const [size, box] of [['phone', { width: 360, height: 800 }], ['computer', { width: 1280, height: 900 }]]) {
  test(`pages on a ${size}`, async ({ page }) => {
    test.setTimeout(400_000);
    await calmGym(page, 'busy');
    for (const path of PATHS) {
      await show(page, { ...box, theme: 'dark', path });
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      await page.waitForTimeout(1_200);
      await page.screenshot({ path: `${DIR}/${size}${path.replace(/\//g, '-')}.png`, fullPage: true, animations: 'disabled', caret: 'hide' });
    }
  });
}

const FORMS = [
  ['add-member', '/members', '+ Add member'],
  ['add-enquiry', '/enquiries', '+ Add enquiry'],
  ['add-expense', '/expenses', '+ Add expense'],
  ['add-plan', '/plans', '+ Add plan'],
  ['renew', '/members/asha', /^(Renew|Sell membership)/],
  ['collect', '/money/dues', /^Collect$/],
];
for (const [size, box] of [['phone', { width: 360, height: 800 }], ['computer', { width: 1280, height: 900 }]]) {
  for (const theme of ['dark', 'light']) {
    test(`forms on a ${size}, ${theme}`, async ({ page }) => {
      test.setTimeout(300_000);
      await calmGym(page, 'busy');
      for (const [name, path, button] of FORMS) {
        await show(page, { ...box, theme, path });
        await page.getByRole('main').getByRole('button', { name: button }).filter({ visible: true }).first().click({ timeout: 15_000 });
        await page.locator('[aria-modal="true"]').first().waitFor({ timeout: 15_000 });
        await page.evaluate(() => document.fonts.ready.then(() => undefined));
        await page.waitForTimeout(1_200);
        await page.screenshot({ path: `${DIR}/form-${size}-${theme}-${name}.png`, animations: 'disabled', caret: 'hide' });
      }
    });
  }
}

// R-1250 (owner-sees-every-look), beside forgeaccess.spec.mjs: the MettleUp access card while the server has not answered,
// its error in a Hinglish panel, and who never sees the card (the demo gyms and the front desk). Pretend server: support.mjs.
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { DESK, addDeskPerson, expectFitsPhone, open, openApp, secondPhone, see, signIn, startDemo, startOnlineGym } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
const NONE = 'MettleUp support has not opened your records in the last 2 years.';
const accessHeading = (page) => page.getByRole('heading', { name: 'MettleUp access' });

test.use({ viewport: { width: 360, height: 800 } });

test('J51f the access card says "Loading…" until the server answers, with no list and no words about support', async ({ page }) => {
  await openApp(page);
  await startOnlineGym(page);
  // The answer waits until `answer` is called; then the pretend server gives it.
  let answer;
  const held = new Promise((done) => { answer = done; });
  await page.route(/\/rpc\/owner_hq_access$/, async (route) => {
    await held;
    await route.fallback();
  });
  await open(page, 'Help and feedback');
  const card = page.getByRole('main');
  const loading = card.getByText('Loading…', { exact: true });
  await see(loading);
  await expect(page.getByRole('list', { name: 'MettleUp access list' })).toHaveCount(0);
  await expect(card.getByText(NONE)).toHaveCount(0);
  await expect(card.getByTestId('access-ask')).toBeDisabled();
  await page.screenshot({ path: `${DIR}/r1250-06-loading.png` });

  answer();
  await see(card.getByText(NONE));
  await expect(loading).toHaveCount(0);
  await expect(card.getByTestId('access-ask')).toBeEnabled();
});

test('J51g a failed read in the Hinglish panel: the error is in English, the button in Hinglish', async ({ page }) => {
  const server = await openApp(page);
  await startOnlineGym(page);
  await page.evaluate(() => localStorage.setItem('forgeai.lang.v1', 'hinglish'));
  server.offline.add('owner_hq_access');
  await page.goto('./#/feedback');
  await page.reload();
  const again = page.getByTestId('access-try-again');
  await see(again);
  await expect(again).toHaveText('Phir se try karo');
  const card = page.getByRole('main');
  await see(card.getByText('Can’t reach the internet. Check the connection and try again.', { exact: true }));
  await expectFitsPhone(page, 'on a failed access list in Hinglish');
  await page.screenshot({ path: `${DIR}/r1250-07-failed-hinglish.png` });
});

test('J51h the front desk opens Help and feedback: no access card; the owner of the same gym has it', async ({ page, browser }) => {
  const server = await openApp(page);
  await startOnlineGym(page);
  await addDeskPerson(page);
  await open(page, 'Help and feedback');
  await see(accessHeading(page));

  const desk = await secondPhone(browser, server);
  await signIn(desk, DESK.phone);
  const before = server.calls.filter((fn) => fn === 'owner_hq_access').length;
  await open(desk, 'Help and feedback');
  await see(desk.getByLabel('Your message'));
  await expect(accessHeading(desk)).toHaveCount(0);
  await expect(desk.getByTestId('access-ask')).toHaveCount(0);
  expect(server.calls.filter((fn) => fn === 'owner_hq_access'), 'the desk never asks for the list').toHaveLength(before);
  await desk.screenshot({ path: `${DIR}/r1250-08-desk.png`, fullPage: true });
});

test('J51i a demo gym opens Help and feedback: no access card', async ({ page }) => {
  // The demo gym of the welcome page.
  const server = await openApp(page);
  await startDemo(page);
  await open(page, 'Help and feedback');
  await see(page.getByLabel('Your message'));
  await expect(accessHeading(page)).toHaveCount(0);
  expect(server.calls).not.toContain('owner_hq_access');
  await page.screenshot({ path: `${DIR}/r1250-09-demo.png`, fullPage: true });

  // The sales demo (/demo) has an online gym and an owner; its Help and feedback page is switched off as a whole.
  await page.goto('./demo#/feedback');
  await see(page.getByText('This works in your own gym'));
  await expect(accessHeading(page)).toHaveCount(0);
});

// Launch H7 (21 Oct 2026): the owner writes to MettleUp from More → Send feedback. The feedback box
// (/api/feedback, the panel Worker) is answered here; the real one is tested in deploy/panel.
import { expect, test } from '@playwright/test';

import { open, openApp, startDemo } from './support.mjs';

test('J30 Help and feedback: written, sent, thanked; offline keeps the message', async ({ page }) => {
  const sent = [];
  let up = false;
  const tries = [];
  await page.route('**/api/help', async (route) => {
    tries.push(route.request().postDataJSON());
    if (!up) return route.abort('internetdisconnected');
    sent.push(route.request().postDataJSON());
    return route.fulfill({ status: 201, contentType: 'application/json', body: '{"ok":true}' });
  });
  await openApp(page);
  await startDemo(page);
  await open(page, 'Help and feedback');
  const box = page.getByLabel('Your message');
  const send = page.getByRole('button', { name: 'Send', exact: true });
  await expect(send).toBeDisabled();
  await box.fill('Receipt print button is hard to find');

  await send.tap();
  // R-946: no answer came back, so it may have been saved: the owner-approved words (9 Dec 2026); sending again is safe.
  await expect(page.getByRole('status').filter({ hasText: 'We could not confirm this was sent. Try again.' })).toBeVisible();
  await expect(box).toHaveValue('Receipt print button is hard to find');

  up = true;
  await send.tap();
  await expect(page.getByRole('status').filter({ hasText: 'Thanks! We read every message.' })).toBeVisible();
  await expect(box).toHaveValue('');
  expect(sent).toHaveLength(1);
  expect(sent[0]).toMatchObject({ source: 'admin', text: 'Receipt print button is hard to find' });
  // R-946: the second try carried the first try's once id, so the help box saves the question once.
  expect(sent[0].once).toMatch(/^[A-Za-z0-9]{16}-[0-9a-f]{8}$/);
  expect(tries[0].once).toBe(sent[0].once);
});

// R-1196 (24 Dec 2026) UAT: emails to contact@mettleup.fit in HQ. Plan: openspec/changes/contact-mail-in-hq. The HQ page is the
// real one (apps/hq/public, served as files); only its Worker (/api/*) is pretend. How an email is saved is proven in
// deploy/mail/worker.test.mjs, how it is counted and deleted in deploy/hq/hq.test.mjs. Pictures: e2e/.results/uat/r1196-*.png,
// each at 390 px (phone) and 1280 px (computer). Made-up names and example.com only.
import { mkdirSync, readFileSync } from 'node:fs';
import { extname } from 'node:path';

import { expect, test } from '@playwright/test';

import { fixClock, see, wait } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
const HQ = 'http://hq.test';
const PUBLIC = new URL('../../hq/public/', import.meta.url);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
const NOW = new Date('2026-12-24T05:00:00Z');
const PHONE = { width: 390, height: 844 };
const COMPUTER = { width: 1280, height: 900 };
const NO_TEXT = 'HQ has no text of this email. It is in the copy in Gmail.';
const NOT_TAKEN = 'Gmail has not taken the copy yet. Files are only in that copy.';
const CARE = 'Anybody can write a name in an email. Before you give a code, or change or delete something, call the number that is saved for the gym.';
const QUESTION = 'Delete this email from HQ? The copy in Gmail stays. Delete it there too if the person asked for it.';

/** One saved email, as deploy/mail/worker.js writes it. */
const email = (id, { from = 'Asha', address = 'asha@example.com', answerTo = address, subject = 'Refund', proven = 'yes', text = 'Hello, I paid two times. Please look.', kind = 'person', status = 'mail', app = 'copy sent' } = {}) => ({
  id, at: `2026-12-24T04:${String(60 - id).padStart(2, '0')}:00Z`, source: 'email', screen: 'mail/contact', app, status, input: kind,
  text: `From: ${from}\nAddress: ${address}\nAnswer to: ${answerTo}\nSubject: ${subject}\nProven: ${proven}\n\n${text}`,
});

/** The pretend Worker of HQ: `s.rows` are the saved emails. */
async function hq(page, rows, { needs = {} } = {}) {
  const s = { rows, needs, closed: [], deleted: [], lists: [] };
  await page.route(`${HQ}/**`, async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.startsWith('/api/')) {
      const waiting = s.rows.filter((r) => r.status === 'mail');
      const persons = waiting.filter((r) => r.input === 'person').length;
      let answer = [404, { error: 'NOT_FOUND' }];
      if (url.pathname === '/api/me') answer = [200, { email: 'hq@test.example' }];
      else if (url.pathname === '/api/needs') {
        answer = [200, { callsWaiting: 0, mailsWaiting: persons, mailsQuiet: waiting.length - persons, mailFull: false, leadsNew: 0, feedbackNew: 0, helpNeedsReply: 0, gymsNew: 0, paymentsWaiting: 0, paymentsToCheck: null, ...s.needs }];
      } else if (url.pathname === '/api/feedback') {
        s.lists.push(url.searchParams.get('status'));
        answer = [200, { rows: url.searchParams.get('status') === 'mail' ? s.rows : [], more: Boolean(s.more) }];
      } else if (url.pathname === '/api/feedback/status') {
        const b = route.request().postDataJSON();
        s.closed.push([b.id, b.status]);
        s.rows = s.rows.map((r) => (r.id === b.id ? { ...r, status: b.status } : r));
        answer = [200, { ok: true }];
      } else if (url.pathname === '/api/mail/delete') {
        const b = route.request().postDataJSON();
        s.deleted.push(b.id);
        s.rows = s.rows.filter((r) => r.id !== b.id);
        answer = [200, { ok: true }];
      }
      return route.fulfill({ status: answer[0], contentType: 'application/json', body: JSON.stringify(answer[1]) });
    }
    const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    try {
      return await route.fulfill({ status: 200, contentType: TYPES[extname(file)] ?? 'application/octet-stream', body: readFileSync(new URL(file, PUBLIC)) });
    } catch {
      return route.fulfill({ status: 404, body: '' });
    }
  });
  await fixClock(page, NOW);
  return s;
}

async function shot(page, name) {
  for (const [size, box] of [['phone', PHONE], ['computer', COMPUTER]]) {
    await page.setViewportSize(box);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth), { message: `${name} ${size}: no sideways scroll` }).toBeLessThanOrEqual(box.width);
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${DIR}/r1196-${name}-${size}.png`, fullPage: true });
  }
  await page.setViewportSize(PHONE);
}
const cards = (page) => page.locator('.card.mail');
const card = (page, subject) => cards(page).filter({ hasText: subject });
const badge = (page) => page.locator('#needs-badge');

test.describe('R1196 HQ', () => {
  test.use({ serviceWorkers: 'block', viewport: PHONE });

  test('HQ is open: an email comes in: the line, the red number, the sound and the pop-up within a minute; a tap opens the card', async ({ page }) => {
    await page.addInitScript(() => {
      window.__popUps = [];
      window.__sounds = 0;
      class FakeNotification {
        constructor(title, o) { window.__popUps.push(o.body); }
        close() {}
        static get permission() { return 'granted'; }
        static async requestPermission() { return 'granted'; }
      }
      window.Notification = FakeNotification;
      const part = () => ({ frequency: {}, gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect: (x) => x, start() { window.__sounds += 1; }, stop() {} });
      window.AudioContext = class {
        constructor() { this.currentTime = 0; }
        createOscillator() { return part(); }
        createGain() { return part(); }
        async resume() {}
        async suspend() {}
      };
    });
    const s = await hq(page, []);
    await page.goto(`${HQ}/#needs`);
    await see(page.getByRole('heading', { name: 'All clear' }));
    const alerts = page.locator('.card').filter({ has: page.getByRole('heading', { name: 'Alerts', exact: true }) });
    await expect(alerts).toContainText('For something new, that is at most one an hour, sooner when an owner cannot sign in or a report in the Gym feed must be answered, and none from 10 pm to 8 am.');

    // A robot and a sender that failed the check: the quiet line, and nothing rings.
    s.rows = [email(3, { kind: 'robot' }), email(4, { kind: 'doubt', proven: 'no' })];
    await wait(page, 60_000);
    const lines = page.locator('.needs-line');
    await expect(lines).toHaveText(['Look at 2 emails from robots or senders that failed the check']);
    await expect(page.locator('#main')).toContainText('Nothing to do. Only messages to read.');
    await expect(badge(page)).toBeHidden();
    expect(await page.evaluate(() => [window.__popUps, window.__sounds])).toEqual([[], 0]);
    await shot(page, '1-only-quiet');

    // A person.
    s.rows = [email(1), ...s.rows];
    await wait(page, 60_000);
    await expect(lines).toHaveText(['Answer 1 email to contact@mettleup.fit', 'Look at 2 emails from robots or senders that failed the check']);
    await expect(badge(page)).toHaveText('1');
    expect(await page.evaluate(() => [window.__popUps, window.__sounds])).toEqual([['Answer 1 email to contact@mettleup.fit'], 1]);

    // After the calls; and the line when HQ is full.
    s.needs = { callsWaiting: 1, mailFull: true, helpNeedsReply: 1 };
    await wait(page, 60_000);
    await expect(lines).toHaveText(['Call 1 person who cannot sign in', 'Answer 1 email to contact@mettleup.fit', 'HQ can take no more emails now. New ones may be only in Gmail. Delete some to make room.',
      '1 help question waiting for your reply', 'Look at 2 emails from robots or senders that failed the check']);
    await shot(page, '2-needs-you');

    await lines.filter({ hasText: 'Answer 1 email' }).click();
    await expect(page).toHaveURL(/#feedback\/mail$/);
    await expect(page.locator('#main')).toContainText('Emails to contact@mettleup.fit. “Answer” opens your mail program. Then tap “Done”.');
    await expect(page.getByLabel('Show')).toHaveValue('mail');
    await expect(cards(page)).toHaveCount(3);
  });

  test('the cards: a forged name that passes another check; Gmail refuses; the text cannot be read; only plain words; a robot; no good address', async ({ page }) => {
    await hq(page, [
      email(1, { subject: 'Refund' }),
      email(2, { from: 'Ravi, Iron House', address: 'ravi@example.com', subject: 'I lost my PIN', proven: 'no', text: 'Please send me a new code.' }),
      email(3, { from: '', address: 'meera@example.com', subject: 'Photo of my receipt', app: 'copy waits', text: 'The photo is in the file.' }),
      email(4, { subject: 'Nothing read', text: '' }),
      email(5, { from: 'Sale', address: 'sale@example.com', subject: '', text: 'Win now https://example.com/win or call 9000000001 <a href="https://example.com/win">here</a>' }),
      email(6, { from: 'Mail Delivery', address: 'mailer-daemon@example.com', subject: 'Not delivered', proven: 'no', kind: 'robot', text: '' }),
      email(7, { from: 'Someone', address: 'a%40x.com%2Cb@y.com', subject: 'Odd address' }),
      email(8, { subject: 'Long words', text: `${'a'.repeat(300)}\n${'Long line of a long email. '.repeat(60)}` }),
    ]);
    await page.goto(`${HQ}/#feedback/mail`);
    await expect(cards(page)).toHaveCount(8);

    const plain = card(page, 'Refund');
    await see(plain);
    await expect(plain).toContainText('Waiting');
    await expect(plain).toContainText('Email to contact@mettleup.fit');
    await expect(plain).toContainText('From: Asha, asha@example.com');
    await expect(plain).toContainText('Hello, I paid two times. Please look.');
    await expect(plain).toContainText('Files and the rest of a long text are in the copy in Gmail.');
    await expect(plain).toContainText(CARE);
    await expect(plain).not.toContainText('Sender not proven');
    await expect(plain).not.toContainText('From a robot');

    const forged = card(page, 'I lost my PIN');
    await expect(forged).toContainText('Sender not proven');
    await expect(forged).toContainText(CARE);

    const refused = card(page, 'Photo of my receipt');
    await expect(refused).toContainText(NOT_TAKEN);
    await expect(refused).toContainText('The photo is in the file.');
    await expect(refused).toContainText('From: meera@example.com');

    await expect(card(page, 'Nothing read')).toContainText(NO_TEXT);

    // Nothing in the text is a link, and its HTML is only words.
    const words = card(page, 'No subject');
    await expect(words.locator('.quote')).toContainText('<a href="https://example.com/win">here</a>');
    await expect(cards(page).locator('.quote a')).toHaveCount(0);
    await expect(cards(page).locator('a:not([href^="mailto:"])')).toHaveCount(0);

    const robot = card(page, 'Not delivered');
    await expect(robot).toContainText('From a robot');
    await expect(robot).toContainText(NO_TEXT);
    await expect(robot.getByRole('link', { name: 'Answer' })).toHaveCount(0);
    await expect(robot.getByRole('button')).toHaveText(['Done', 'Not real', 'Delete']);

    const odd = card(page, 'Odd address');
    await expect(odd).toContainText('This email has no address to answer to.');
    await expect(odd.getByRole('link')).toHaveCount(0);
    await shot(page, '3-cards');
  });

  test('the owner answers; the answer goes to another address; done, and a wrong tap', async ({ page }) => {
    const s = await hq(page, [email(1, { subject: 'Refund' }), email(2, { subject: 'Re: Plans', answerTo: 'office@example.com' })]);
    await page.goto(`${HQ}/#feedback/mail`);
    const refund = card(page, 'Refund');
    const plans = card(page, 'Re: Plans');
    await see(refund);
    await expect(refund.getByRole('link', { name: 'Answer' })).toHaveAttribute('href', 'mailto:asha@example.com?subject=Re%3A%20Refund');
    await expect(refund).not.toContainText('another address');
    await expect(plans).toContainText('Your answer goes to another address: office@example.com.');
    await expect(plans.getByRole('link', { name: 'Answer' })).toHaveAttribute('href', 'mailto:office@example.com?subject=Re%3A%20Plans');
    await expect(badge(page)).toHaveText('2');

    // "Answer" leaves the card open (the test browser has no mail program, so the link itself is stopped).
    await page.evaluate(() => document.addEventListener('click', (e) => { if (e.target.closest('a[href^="mailto:"]')) e.preventDefault(); }));
    await refund.getByRole('link', { name: 'Answer' }).click();
    await expect(refund).toContainText('Waiting');
    expect(s.closed).toEqual([]);
    await shot(page, '4-answer');

    await refund.getByRole('button', { name: 'Done', exact: true }).click();
    await expect(refund.getByRole('button')).toHaveText(['Put it back', 'Delete']);
    await expect(refund.getByRole('link', { name: 'Answer' })).toHaveCount(0);
    await expect(badge(page)).toHaveText('1');
    await plans.getByRole('button', { name: 'Not real' }).click();
    await expect(plans.locator('.flag').first()).toHaveText('Not real');
    await expect(badge(page)).toBeHidden();
    await shot(page, '5-closed');
    await plans.getByRole('button', { name: 'Put it back' }).click();
    await expect(plans.locator('.flag').first()).toHaveText('Waiting');
    await expect(badge(page)).toHaveText('1');
    expect(s.closed).toEqual([[1, 'done'], [2, 'spam'], [2, 'mail']]);
    await page.goto(`${HQ}/#needs`);
    await expect(page.locator('.needs-line')).toHaveText(['Answer 1 email to contact@mettleup.fit']);
  });

  test('a person asks us to delete their email: HQ asks first, "Cancel" deletes nothing, then the list is empty', async ({ page }) => {
    const s = await hq(page, [email(1, { subject: 'Please delete my emails' })]);
    s.more = true; // some are missing in the list: it says so
    await page.goto(`${HQ}/#feedback/mail`);
    await see(cards(page));
    await see(page.getByText('Showing the first 500 emails.', { exact: true }));
    s.more = false;
    const asked = [];
    let yes = false;
    page.on('dialog', async (d) => {
      asked.push(d.message());
      await (yes ? d.accept() : d.dismiss());
    });
    await cards(page).getByRole('button', { name: 'Delete' }).click();
    await expect.poll(() => asked).toEqual([QUESTION]);
    await expect(cards(page)).toHaveCount(1);
    expect(s.deleted).toEqual([]);
    yes = true;
    await cards(page).getByRole('button', { name: 'Delete' }).click();
    await expect(cards(page)).toHaveCount(0);
    await see(page.getByText('No emails here.', { exact: true }));
    await expect(page.getByText('Showing the first 500 emails.')).toHaveCount(0);
    expect(s.deleted).toEqual([1]);
    await expect(badge(page)).toBeHidden();
    await shot(page, '6-no-emails');
  });

  test('a count cannot be read: "Needs you" says that one part could not be counted, and shows the rest', async ({ page }) => {
    await hq(page, [], { needs: { mailsWaiting: null, mailsQuiet: null, mailFull: null, leadsNew: 1 } });
    await page.goto(`${HQ}/#needs`);
    await see(page.getByText('One part of this list could not be counted right now. The rest is up to date.', { exact: true }));
    await expect(page.locator('.needs-line')).toHaveText(['1 new lead to call']);
    await shot(page, '7-not-counted');
  });
});

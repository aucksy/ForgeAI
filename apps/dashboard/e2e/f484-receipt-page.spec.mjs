/**
 * F484 (openspec/changes/receipt-link-on-whatsapp, design D8 and D9): the member's page behind a receipt's private link.
 * The built receipt.html, sent with the Worker's real security policy, and POST /api/receipt answered here from the rows
 * of f484-data.mjs. No console error is allowed; only a test whose server refuses on purpose may have the browser's own
 * "Failed to load resource" line. Pictures: e2e/.results/uat/f484-page-<size>-*.png.
 * The desk's button: f484-receipt-link.spec.mjs.
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';

import { expect, test } from '@playwright/test';
import qrcode from 'qrcode-generator';

import { RECEIPT_CSP } from '../../../deploy/panel/receiptLink.js';
import { BRAND, LOGO, LONG_GYM, UPI, linkAnswer, paymentIds, paymentRow, putGym } from './f484-data.mjs';
import { expectFitsPhone, openApp, see, startOnlineGym } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
const PNG = readFileSync(new URL('./fixtures/logo-white-box.png', import.meta.url));

/** Made up. No "ff" or "fi" in it, which a font may draw as one letter. */
const SECRET = '7c1e90ab5d2843e6'.repeat(3);
const PAY_LINK = `upi://pay?pa=${UPI}&pn=Shakti%20Gym&am=1500.00&cu=INR&tn=Balance%20of%202026-27-0042`;
const SHARED = "If other people use this computer, remove this page from the browser's history when you finish.";

const SIZES = [
  ['phone', { viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36' }],
  ['computer', { viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false, userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36' }],
];

const paper = (page) => page.getByTestId('receipt-paper');
const refuse = (status, error) => ({ status, body: { error } });
/** The question never leaves the device. */
const NO_INTERNET = 'no internet';
const receiptOf = (id, options) => ({ status: 200, body: linkAnswer(id, options) });

/**
 * Gets a page ready. `net.answer`: what the next question gets, { status, body }, a promise of it, or NO_INTERNET; a test may change it.
 * `net.asked`: the bodies the page sent. `net.errors`: console errors and faults.
 */
async function ready(page, answer) {
  const net = { answer, asked: [], errors: [] };
  page.on('console', (m) => { if (m.type() === 'error') net.errors.push(m.text()); });
  page.on('pageerror', (e) => net.errors.push(String(e)));
  await page.route(LOGO, (r) => r.fulfill({ body: PNG, contentType: 'image/png' }));
  await page.route(/\/receipt\.html([?#].*)?$/, async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, headers: { ...response.headers(), 'content-security-policy': RECEIPT_CSP } });
  });
  await page.route(/\/api\/receipt$/, async (route) => {
    net.asked.push({ method: route.request().method(), body: route.request().postDataJSON() });
    const answer = await net.answer;
    if (answer === NO_INTERNET) {
      await route.abort('internetdisconnected');
      return;
    }
    const { status, body } = answer;
    // The page may have stopped waiting by now.
    await route.fulfill({ status, contentType: 'application/json; charset=utf-8', body: JSON.stringify(body) }).catch(() => {});
  });
  return net;
}

async function openLink(page, answer, hash = `#${SECRET}`) {
  const net = await ready(page, answer);
  const response = await page.goto(`./receipt.html${hash}`);
  expect(response.headers()['content-security-policy']).toBe(RECEIPT_CSP);
  return net;
}

async function openReceipt(page, id, options) {
  const net = await openLink(page, receiptOf(id, options));
  await expect(paper(page)).toContainText(paymentRow(id).receiptNo, { timeout: 15_000 });
  return net;
}

/** `refused`: the server said no on purpose, and the browser itself writes that down. */
function noErrors(net, { refused = false } = {}) {
  expect(net.errors.filter((e) => !(refused && e.startsWith('Failed to load resource')))).toEqual([]);
}

/** Back from another app: the page is in front again. */
const toFront = (page) => page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); });

/* ---------------------------------------------------------------- reading a PDF */

/**
 * The words of a PDF that Chrome wrote, without spaces: every stream unpacked, and every letter read through its font's
 * own table (ToUnicode). A search in the raw file finds nothing, because the letters are numbers of a cut-down font.
 */
function pdfText(pdf) {
  const raw = pdf.toString('latin1');
  const objects = new Map();
  const head = /(\d+) 0 obj\b/g;
  for (let m = head.exec(raw); m; m = head.exec(raw)) {
    const end = raw.indexOf('endobj', head.lastIndex);
    const at = raw.indexOf('stream', head.lastIndex);
    if (at < 0 || (end >= 0 && end < at)) {
      objects.set(m[1], { dict: raw.slice(head.lastIndex, end < 0 ? undefined : end), data: '' });
      if (end >= 0) head.lastIndex = end;
      continue;
    }
    const dict = raw.slice(head.lastIndex, at);
    const from = at + (raw.startsWith('stream\r\n', at) ? 8 : 7);
    const length = Number(/\/Length (\d+)\b(?! \d+ R)/.exec(dict)?.[1] ?? raw.indexOf('endstream', from) - from);
    const bytes = pdf.subarray(from, from + length);
    objects.set(m[1], { dict, data: /\/FlateDecode/.test(dict) ? inflateSync(bytes).toString('latin1') : bytes.toString('latin1') });
    head.lastIndex = from + length;
  }

  const letters = (hex) => Buffer.from(hex, 'hex').swap16().toString('utf16le');
  const tables = new Map();
  const tableOf = (id) => {
    if (tables.has(id)) return tables.get(id);
    const cmap = objects.get(/\/ToUnicode (\d+) 0 R/.exec(objects.get(id)?.dict ?? '')?.[1])?.data;
    const table = cmap ? { digits: /begincodespacerange\s*<([0-9A-Fa-f]+)>/.exec(cmap)?.[1].length ?? 4, map: new Map() } : null;
    for (const [, part] of cmap?.matchAll(/beginbfchar([\s\S]*?)endbfchar/g) ?? []) {
      for (const [, code, to] of part.matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g)) table.map.set(parseInt(code, 16), letters(to));
    }
    for (const [, part] of cmap?.matchAll(/beginbfrange([\s\S]*?)endbfrange/g) ?? []) {
      for (const [, a, b, to] of part.matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g)) {
        for (let i = 0; i <= parseInt(b, 16) - parseInt(a, 16); i += 1) table.map.set(parseInt(a, 16) + i, letters((parseInt(to, 16) + i).toString(16).padStart(to.length, '0')));
      }
    }
    tables.set(id, table);
    return table;
  };

  // "/F7 7 0 R": the name of a font on a page, and its object. Chrome names a font by its object, the same on every page.
  const fonts = new Map();
  for (const { dict } of objects.values()) for (const [, name, id] of dict.matchAll(/\/(F\d+) (\d+) 0 R/g)) fonts.set(name, id);

  let text = '';
  for (const { dict, data } of objects.values()) {
    if (!data || /\/(FontFile|CIDInit|Subtype \/Image)/.test(dict) || !/\bBT\b/.test(data)) continue;
    let table = null;
    for (const [, font, hex] of data.matchAll(/\/ActualText\s*<[^>]*>|\/(F\d+) [\d.]+ Tf|<([0-9A-Fa-f]+)>/g)) {
      if (font) table = tableOf(fonts.get(font));
      else if (hex && table) for (let i = 0; i < hex.length; i += table.digits) text += table.map.get(parseInt(hex.slice(i, i + table.digits), 16)) ?? '';
    }
  }
  return text.replace(/\s+/g, '');
}

/** True when any 8 letters of the secret stand in the text. */
const holdsSecret = (text) => Array.from({ length: SECRET.length - 7 }, (_, i) => SECRET.slice(i, i + 8)).some((part) => text.includes(part));
const pagesOf = (pdf) => pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g)?.length ?? 0;
const PRINT = {
  format: 'A4',
  margin: { top: '14mm', right: '14mm', bottom: '14mm', left: '14mm' },
  displayHeaderFooter: true,
  headerTemplate: '<span></span>',
  footerTemplate: '<div style="font-size:6px;width:100%;padding:0 5mm;white-space:nowrap"><span class="url"></span></div>',
};

/**
 * Prints the page with the browser's header and footer on. `by`: the page's button, the keys Ctrl + P, or the browser's own
 * menu (nothing before it). `keepAddress`: a fault on purpose, a page that hides nothing. A cloud PDF draws the address over the
 * page also with no margin, so it proves the address, not the margin.
 */
async function printed(context, { by = 'button', keepAddress = false, path } = {}) {
  const page = await context.newPage();
  if (keepAddress) await page.addInitScript(() => { History.prototype.replaceState = () => {}; });
  const net = await openReceipt(page, 'part');
  await page.evaluate(() => document.fonts.ready);
  const margins = await page.evaluate(() => [...document.styleSheets].flatMap((s) => { try { return [...s.cssRules]; } catch { return []; } })
    .flatMap((r) => (r instanceof CSSMediaRule && r.media.mediaText === 'print' ? [...r.cssRules] : [r]))
    .filter((r) => r instanceof CSSPageRule).map((r) => r.style.marginTop));
  if (by === 'button') {
    await page.evaluate(() => { window.print = () => { window.__printed = true; }; });
    await page.getByTestId('receipt-print').click();
    await page.waitForFunction(() => window.__printed === true);
  }
  if (by === 'keys') await page.keyboard.press('Control+p');
  const pdf = await page.pdf({ ...PRINT, ...(path ? { path } : {}) });
  noErrors(net);
  await page.close();
  return { text: pdfText(pdf), pages: pagesOf(pdf), margins };
}

/* ---------------------------------------------------------------- the page */

for (const [size, use] of SIZES) {
  test.describe(`F484 the member's page on a ${size}`, () => {
    test.use(use);

    const shot = async (page, name) => {
      await page.evaluate(() => document.fonts.ready);
      await expectFitsPhone(page, `on the member's page, ${name}`);
      await page.screenshot({ path: `${DIR}/f484-page-${size}-${name}.png`, fullPage: true });
    };

    const KINDS = [
      ['part', '1-part-paid', ['₹2,000', '₹3,000paid of ₹4,500', '₹1,500 dueby Sat, 31 Oct 2026', 'Quarterly']],
      ['full', '2-paid-in-full', ['₹12,000', 'Paid in full', 'Yearly']],
      ['pt', '3-pt-pack-with-free-days', ['PT 12 sessions', '12 sessions, Trainer: Rohit Meena', 'Now ends 23 Dec 2026', 'Extended free by 7 days (freeze) to 23 Dec 2026']],
      ['imported', '4-imported-plan', ['Payment received₹1,500', 'Paid in full']],
      ['gst', '5-gst-invoice', ['Tax invoice 2026-27/0051 for Pooja Rani', 'CGST @ 2.5%₹47.62', 'Authorised signatory']],
      ['void', '6-cancelled-receipt', ['Cancelled: this receipt does not count']],
      ['stopped', '7-cancelled-plan', ['This plan was cancelled.']],
      ['long', '8-long-name-no-logo', [LONG_GYM.name, 'Venkata Naga Lakshmi Subramaniam Iyer', '₹5,000 due'], { gym: LONG_GYM, brand: null }],
    ];
    /** With money due on a running plan. */
    const TO_PAY = ['part', 'gst', 'long'];

    for (const [id, name, words, options] of KINDS) {
      test(`${size}: ${name}`, async ({ page }) => {
        const net = await openReceipt(page, id, options);
        for (const w of words) await expect(paper(page)).toContainText(w);
        await expect(paper(page)).not.toContainText(/Rahul|Friend or family|medical/);
        await expect(page.getByTestId('receipt-pay')).toHaveCount(TO_PAY.includes(id) ? 1 : 0);
        // The next step of a cancelled receipt stands in the card under the paper, never on the paper.
        const next = page.getByTestId('receipt-cancelled-next');
        if (id === 'void') {
          await see(next);
          await expect(next).toContainText('Ask your gym\'s front desk about this payment.');
          await expect(next).toContainText('Is payment ke baare mein apne gym ke front desk se poochhiye.');
        } else await expect(next).toHaveCount(0);
        const logo = page.getByTestId('receipt-logo').locator('img');
        if (options?.brand === null) await expect(logo).toHaveCount(0);
        else await expect.poll(() => logo.evaluate((img) => img.complete && img.naturalWidth > 0)).toBe(true);
        await see(page.getByText('Anyone who has this link can see this receipt, so keep it private. The link works until 14 Jan 2027.'));
        await see(page.getByTestId('receipt-print'));
        await shot(page, name);
        expect(pagesOf(await page.pdf({ format: 'A4' })), 'A4 pages').toBe(1);
        noErrors(net);
      });
    }

    test(`${size}: paying what is due, copying the UPI ID, and the line for a shared computer`, async ({ page, context }) => {
      await context.grantPermissions(['clipboard-read', 'clipboard-write']);
      const net = await openReceipt(page, 'part');
      const pay = page.getByTestId('receipt-pay');
      await expect(pay).toContainText('₹1,500 is still due on this plan');
      await expect(pay).toContainText('This money goes to Shakti Gym.');
      await expect(pay).toContainText('Did you pay this ₹1,500 already? Do not pay again. Show your payment at the front desk, and they save it.');
      const button = page.getByTestId('receipt-pay-button');
      const qr = page.getByTestId('receipt-qr');
      const shared = page.getByTestId('receipt-shared-computer');
      if (size === 'phone') {
        await see(button);
        await expect(button).toContainText('Pay ₹1,500 with UPI');
        await expect(button).toHaveAttribute('href', PAY_LINK);
        await expect(qr).toHaveCount(0);
        await expect(shared).toHaveCount(0);
      } else {
        await see(qr.getByRole('img', { name: 'UPI QR code to pay ₹1,500' }));
        await expect(button).toHaveCount(0);
        // The code's own squares: the same payment as the phone's button.
        const code = qrcode(0, 'M');
        code.addData(PAY_LINK);
        code.make();
        let squares = '';
        for (let r = 0; r < code.getModuleCount(); r += 1) for (let c = 0; c < code.getModuleCount(); c += 1) if (code.isDark(r, c)) squares += `M${c + 4} ${r + 4}h1v1h-1z`;
        expect((await qr.locator('path').getAttribute('d')) === squares, 'the QR code holds the exact payment address').toBe(true);
        await see(shared);
        await expect(shared).toContainText(SHARED);
      }

      const copy = page.getByTestId('receipt-copy');
      await expect(page.getByTestId('receipt-upi-id')).toHaveText(UPI);
      await expect(copy).toContainText('Copy UPI ID');
      await see(copy);
      await copy.click();
      await expect(copy).toContainText('Copied');
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(UPI);
      await expect(copy).toContainText('Copy UPI ID');

      // On paper: only the paper.
      await page.emulateMedia({ media: 'print' });
      for (const gone of [pay, page.getByTestId('receipt-print'), shared]) await expect(gone).toBeHidden();
      await page.emulateMedia({ media: null });

      // The secret went out once, and only in the body.
      expect(net.asked).toEqual([{ method: 'POST', body: { t: SECRET } }]);
      noErrors(net);
    });

    test(`${size}: back in front, the page asks again: a payment the desk added shows, and no internet keeps the receipt`, async ({ page }) => {
      const net = await openReceipt(page, 'part');
      await see(page.getByTestId('receipt-pay'));
      net.answer = receiptOf('part', { paidSince: 150000 });
      await toFront(page);
      await expect(page.getByTestId('receipt-due')).toHaveText('Paid in full');
      await expect(page.getByTestId('receipt-pay')).toHaveCount(0);
      await expect(page.locator('body')).not.toContainText(UPI);
      expect(net.asked).toHaveLength(2);
      noErrors(net);

      net.answer = refuse(503, 'TRY_AGAIN');
      const answered = page.waitForResponse(/\/api\/receipt$/);
      await toFront(page);
      await (await answered).finished();
      // The page has drawn again after that answer.
      await page.evaluate(() => new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(done)); }));
      expect(net.asked).toHaveLength(3);
      await expect(page.getByTestId('receipt-due')).toHaveText('Paid in full');
      await expect(page.getByTestId('receipt-state-offline')).toHaveCount(0);
      noErrors(net, { refused: true });
    });

    test(`${size}: a link that ended, and a link with a part missing`, async ({ page, context }) => {
      const net = await openLink(page, refuse(404, 'ENDED'));
      const ended = page.getByTestId('receipt-state-ended');
      await see(ended, { timeout: 15_000 });
      await expect(ended).toContainText('This receipt link does not work');
      await expect(ended).toContainText("Receipt links work for 90 days. Ask your gym's front desk to send you a new one.");
      await expect(ended.getByRole('button')).toHaveCount(0);
      await shot(page, '9-link-ended');
      noErrors(net, { refused: true });

      for (const hash of [`#${SECRET.slice(0, 30)}`, '']) {
        const other = await context.newPage();
        const cutNet = await openLink(other, receiptOf('part'), hash);
        const cut = other.getByTestId('receipt-state-cut');
        await see(cut, { timeout: 15_000 });
        await expect(cut).toContainText('Part of this receipt link is missing');
        await expect(cut).toContainText('Go back to the WhatsApp message from your gym and tap the whole link.');
        if (hash) await shot(other, '10-link-cut');
        expect(cutNet.asked, 'no question to the server').toEqual([]);
        noErrors(cutNet);
        await other.close();
      }
    });

    test(`${size}: opening, no answer in 10 seconds, then "Try again" asks again`, async ({ page }) => {
      let late;
      const net = await openLink(page, new Promise((done) => { late = done; }));
      await see(page.getByRole('status').filter({ hasText: 'Opening your receipt…' }));
      await shot(page, '11-opening');
      const offline = page.getByTestId('receipt-state-offline');
      await see(offline, { timeout: 20_000 });
      await expect(offline).toContainText('We could not load your receipt');
      await expect(offline).toContainText('Make sure your phone or computer is connected to the internet');
      await shot(page, '12-could-not-load');
      expect(net.asked).toHaveLength(1);
      late(refuse(503, 'TRY_AGAIN'));

      // Still no: the database step is not live, or the gym server is down. The same words.
      net.answer = refuse(503, 'NOT_READY');
      await page.getByTestId('receipt-retry').click();
      await expect.poll(() => net.asked.length).toBe(2);
      await see(offline);

      net.answer = receiptOf('part');
      await page.getByTestId('receipt-retry').click();
      await expect(paper(page)).toContainText('2026-27/0042');
      expect(net.asked).toHaveLength(3);
      noErrors(net, { refused: true });
    });

    test(`${size}: no internet at the first opening, then "Try again" opens the receipt when the internet is back`, async ({ page }) => {
      const net = await openLink(page, NO_INTERNET);
      const offline = page.getByTestId('receipt-state-offline');
      const saysWhatToDo = async () => {
        // Sooner than the 10 seconds of a server that does not answer.
        await see(offline, { timeout: 8_000 });
        await expect(offline).toContainText('We could not load your receipt');
        await expect(offline).toContainText('Aapki receipt load nahi ho paayi');
        await expect(offline).toContainText("Make sure your phone or computer is connected to the internet, then tap “Try again”. If it still does not load, ask your gym's front desk.");
      };
      await saysWhatToDo();
      await expect(paper(page)).toHaveCount(0);
      expect(net.asked).toHaveLength(1);
      await shot(page, '13-no-internet-at-first-opening');

      // Tapped too early: the same words, and the button is still there.
      await page.getByTestId('receipt-retry').click();
      await expect.poll(() => net.asked.length).toBe(2);
      await saysWhatToDo();

      net.answer = receiptOf('part');
      await page.getByTestId('receipt-retry').click();
      await expect(paper(page)).toContainText('2026-27/0042');
      await see(page.getByTestId('receipt-pay'));
      await expect(offline).toHaveCount(0);
      expect(net.asked.map((a) => a.body.t)).toEqual([SECRET, SECRET, SECRET]);
      noErrors(net, { refused: true });
    });

    test(`${size}: the secret leaves the address while the page prints, and comes back`, async ({ page }) => {
      const net = await openReceipt(page, 'part');
      // Added after the page's own listeners, so each runs after them.
      await page.evaluate(() => {
        window.__seen = [];
        for (const e of ['beforeprint', 'afterprint']) window.addEventListener(e, () => window.__seen.push([e, location.href]));
      });
      const address = page.url().split('#')[0];
      const seen = () => page.evaluate(() => window.__seen);
      // The browser's own print.
      await page.pdf({ format: 'A4' });
      await expect.poll(seen).toEqual([['beforeprint', address], ['afterprint', `${address}#${SECRET}`]]);

      // The page's button: the address is clean before the browser is asked to print.
      await page.evaluate(() => {
        window.__seen = [];
        window.print = () => { window.__seen.push(['print', location.href]); };
      });
      await page.getByTestId('receipt-print').click();
      await expect.poll(seen).toEqual([['print', address]]);
      // A browser that never says that printing ended: loading the page again opens the same receipt.
      await page.reload();
      await expect(paper(page)).toContainText('2026-27/0042', { timeout: 15_000 });
      expect(await page.evaluate(() => location.hash)).toBe(`#${SECRET}`);
      expect(net.asked.map((a) => a.body.t)).toEqual([SECRET, SECRET]);
      noErrors(net);
    });
  });
}

test.describe('F484 what is on the paper', () => {
  test.use(SIZES[1][1]);

  test('the PDF is one page with only the paper, and holds no part of the secret', async ({ context }) => {
    test.slow();
    // The control first: with the address kept and a normal margin the secret IS on the paper, and this test sees it.
    const control = await printed(context, { keepAddress: true });
    expect(control.text, 'the PDF can be read').toContain('SitaDevi');
    expect(holdsSecret(control.text), 'the control: a page that hides nothing prints its secret, and the test finds it').toBe(true);

    // From the browser's own menu the page gets no word before Chrome takes the address: there the empty margin protects it.
    const menu = await printed(context, { by: 'menu' });
    expect(Number.parseFloat(menu.margins.at(-1)), 'the last @page rule leaves no margin').toBe(0);
    console.log(`F484 print: from the browser's menu the address ${holdsSecret(menu.text) ? 'is taken BEFORE the page can hide it, so only the empty margin protects it' : 'is hidden in time'}.`);

    const keys = await printed(context, { by: 'keys' });
    expect(keys.text, 'the PDF can be read').toContain('SitaDevi');
    expect(holdsSecret(keys.text), 'Ctrl + P: the printed page holds the secret of the link').toBe(false);

    const real = await printed(context, { path: `${DIR}/f484-page-part-paid-a4.pdf` });
    expect(real.text, 'the PDF can be read').toContain('SitaDevi');
    expect(holdsSecret(real.text), 'the button: the printed page holds the secret of the link').toBe(false);
    expect(real.pages, 'A4 pages').toBe(1);
    for (const never of ['PrintorsaveasPDF', 'keepitprivate', 'CopyUPIID', UPI, 'Ifotherpeople']) expect(real.text).not.toContain(never);
  });

});

// The panel's set-up needs a touch screen, so this one keeps the config's own phone.
test.describe('F484 the two papers', () => {
  test('every receipt: the text of the paper equals the panel\'s paper', async ({ page, browser, baseURL }) => {
    test.slow();
    await page.context().route(LOGO, (r) => r.fulfill({ body: PNG, contentType: 'image/png' }));
    const server = await openApp(page);
    await startOnlineGym(page);
    putGym(server);
    await page.reload();
    const panel = {};
    for (const id of paymentIds) {
      await page.evaluate((x) => { window.location.hash = `/receipts/${x}`; }, id);
      await expect(paper(page)).toContainText(paymentRow(id).receiptNo, { timeout: 15_000 });
      panel[id] = await paper(page).textContent();
    }
    // The member's own browser: nothing of the panel in it.
    const member = await browser.newContext({ baseURL });
    try {
      for (const id of paymentIds) {
        const theirs = await member.newPage();
        const net = await openReceipt(theirs, id, { brand: BRAND });
        // Design D6: the desk types the reason of a cancelled receipt for itself, so the member's page never shows it.
        const reason = id === 'void' ? 'Reason: Typed twice for Rahul' : '';
        if (reason) expect(panel[id]).toContain(reason);
        expect(await paper(theirs).textContent(), `receipt ${id}`).toBe(panel[id].replace(reason, ''));
        noErrors(net);
        await theirs.close();
      }
    } finally {
      await member.close();
    }
  });
});

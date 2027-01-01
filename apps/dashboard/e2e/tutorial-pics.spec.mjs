// Pictures of the panel pages that the public demo does not show, for the tutorial films (F685, MAIN 1 Jan 2027).
// A made-up gym on the pretend server. Nothing real: no gym, no number, no code, no bank detail. Never landed.
import { mkdirSync, writeFileSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';

import { expect, test } from '@playwright/test';
import * as XLSX from 'xlsx';

import {
  NOW, TODAY, addDeskPerson, addPlan, chooseFile, installAlertInbox, installHelpBox, installQuestions, installTalk, openApp, see, startOnlineGym, themeByEvents,
} from './support.mjs';
import { GYM_UUID, installAi, installWebPage, installWebPush, installWorker, pagesSwitch, payServer, photoBucket, pushBrowser } from './tutorial-parts.mjs';

const OUT = 'e2e/.results/tutorial';
const GYM = { gym: 'Iron Temple Fitness', name: 'Vikram Rathore', phone: '98765 00101', pin: '271828' };
const UPI = 'irontemple@demo';
const MIN = 60_000;

test.use({
  viewport: { width: 390, height: 844 }, isMobile: false, hasTouch: true, deviceScaleFactor: 2,
  launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] },
  permissions: ['microphone', 'clipboard-read', 'clipboard-write'],
});

const go = async (page, path) => {
  await page.evaluate((p) => { window.location.hash = p; window.scrollTo(0, 0); }, path);
  await page.waitForTimeout(700);
};
const at = (loc, block = 'center') => loc.first().evaluate((el, b) => el.scrollIntoView({ block: b }), block);
const main = (page) => page.getByRole('main');
const button = (scope, name) => scope.getByRole('button', { name });
const dialog = (page, name) => page.getByRole('dialog', name ? { name } : undefined);

/** The made-up gym, opened at phone size (the shared steps need it), then the screen of the films: 1600 x 775, light. */
async function gym(page, { members = false, before, server: change } = {}) {
  await pushBrowser(page, 'https://fcm.googleapis.com/fcm/send/e2e-owner');
  if (before) await before(page);
  const server = await openApp(page);
  Object.assign(server, { pinServer: true, reminderServer: true, timingsServer: true, friendServer: true, scheduleServer: true, bodyServer: true, offerServer: true, termsServer: true, receiptLinks: true, payServer: true });
  const ai = installAi(server);
  const push = installWebPush(server);
  const qs = installQuestions(server);
  const talk = installTalk(server);
  const box = installAlertInbox(server);
  const help = installHelpBox(server);
  await help.attach(page.context());
  const worker = await installWorker(page);
  const base = server.answer.bind(server);
  server.answer = (fn, args) => {
    if (fn !== 'owner_branches') return base(fn, args);
    return {
      groupId: null, groupName: server.gym.name, canOpen: true, newBranchTrialEndsAt: '2027-04-02T04:30:00Z',
      branches: [{ gymId: server.gym.gymId, name: server.gym.name, joinCode: server.gym.joinCode, receiptPrefix: null, branchNo: 1, isThis: true }],
    };
  };
  if (change) await change(server);
  await startOnlineGym(page, GYM);
  ai.on = true; push.on = true; qs.on = true; talk.on = true; box.on = true;
  if (members) await seedMembers(page);
  await page.setViewportSize({ width: 1600, height: 775 });
  await page.reload();
  await see(page.getByRole('heading', { level: 1 }).first(), { timeout: 15_000 });
  await themeByEvents(page, 'light');
  await hideBars(page);
  return { server, ai, push, qs, talk, box, help, worker };
}
const hideBars = (page) => page.addStyleTag({ content: '::-webkit-scrollbar{width:0!important;height:0!important}*{scrollbar-width:none!important;caret-color:transparent!important}' });

const SEED = [
  ['Amit Sharma', '9876500201', 'Quarterly', '05/12/2026', '04/03/2027', 4000, 2500, '05/12/2026'],
  ['Neha Gupta', '9876500202', 'Monthly', '20/12/2026', '19/01/2027', 1500, 500, '20/12/2026'],
  ['Rohit Meena', '9876500203', '6 months', '10/11/2026', '09/05/2027', 7500, 5000, '10/11/2026'],
  ['Pooja Sharma', '9876500204', 'Monthly', '12/12/2026', '11/01/2027', 1500, 1500, '12/12/2026'],
  ['Karan Singh', '9876500205', 'Yearly', '01/10/2026', '30/09/2027', 12000, 12000, '01/10/2026'],
  ['Divya Nair', '9876500206', 'Quarterly', '15/11/2026', '14/02/2027', 4000, 4000, '15/11/2026'],
  ['Sanjay Verma', '9876500207', 'Monthly', '28/12/2026', '27/01/2027', 1500, 1500, '28/12/2026'],
  ['Ritu Agarwal', '9876500208', '6 months', '01/12/2026', '31/05/2027', 7500, 7500, '01/12/2026'],
];
async function seedMembers(page) {
  const csv = test.info().outputPath('members.csv');
  await writeFile(csv, ['Name,Mobile,Plan,Plan start,Valid till,Plan price,Amount paid,Payment date', ...SEED.map((r) => r.join(',')), ''].join('\n'));
  await chooseFile(page, csv);
  await page.getByTestId('import-run').tap();
  await expect(main(page)).toContainText(`${SEED.length} added`, { timeout: 20_000 });
}

/** One film: its folder, and one picture for each step. A step that fails is noted, and the next ones still run. */
function film(page, folder) {
  const dir = `${OUT}/${folder}`;
  mkdirSync(dir, { recursive: true });
  page.setDefaultTimeout(9_000);
  const faults = [];
  let n = 0;
  const pic = async (name, step, { cover = [], on = page, quiet = 0 } = {}) => {
    if (quiet) await on.waitForTimeout(quiet); // the short message of the step before is gone
    n += 1;
    let fault = '';
    try { if (step) await step(); } catch (e) { fault = String(e?.message ?? e).replace(/\x1b\[[0-9;]*m/g, '').split('\n').slice(0, 5).join(' | ').slice(0, 500); faults.push(`${folder} ${n} ${name}: ${fault}`); }
    await on.waitForTimeout(450);
    for (const c of cover) await c.evaluateAll((els) => els.forEach((e) => { e.style.filter = 'blur(9px)'; })).catch(() => undefined);
    const file = `${dir}/${String(n).padStart(2, '0')}-${name}${fault ? '-FAULT' : ''}`;
    await on.screenshot({ path: `${file}.png`, caret: 'hide' });
    const rects = await on.evaluate(() => [...document.querySelectorAll('button,a,[role=button],[role=radio],[role=tab],input,select,textarea,label,h1,h2,h3,p,li,[data-testid]')].map((e) => {
      const r = e.getBoundingClientRect();
      if (!r.width || !r.height || r.bottom < 0 || r.top > innerHeight) return null;
      return { tag: e.tagName, id: e.getAttribute('data-testid') || undefined, t: (e.getAttribute('aria-label') || e.innerText || e.placeholder || '').trim().replace(/\s+/g, ' ').slice(0, 90), x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
    }).filter(Boolean));
    writeFileSync(`${file}.json`, JSON.stringify(rects));
  };
  pic.end = () => expect(faults, faults.join('\n')).toEqual([]);
  return pic;
}

test('invite', async ({ page }) => {
  test.setTimeout(200_000);
  await gym(page, { members: true });
  const pic = film(page, 'invite');
  const m = main(page);
  await pic('page', () => go(page, '/settings/invite'));
  await pic('poster-buttons', () => at(button(m, 'Print poster'), 'end'));
  await pic('whatsapp-copy', () => at(button(m, 'Send on WhatsApp')));
  await pic('link-copied', () => button(m, 'Copy link').tap());
  await pic('gym-code', async () => { await go(page, '/settings/app'); });
  await pic('members', () => go(page, '/members'));
  await pic('share-app-link', async () => { await m.getByRole('link', { name: /Pooja Sharma/ }).first().click(); await at(button(m, 'Share app link')); });
  await pic('checkin-poster', () => go(page, '/attendance/qr'));
  pic.end();
});

test('import', async ({ page }) => {
  test.setTimeout(200_000);
  await gym(page, {
    before: (p) => p.route('**/api/ai/match-columns', (r) => r.fulfill({
      status: 200, contentType: 'application/json',
      body: JSON.stringify({ columns: [{ column: 0, target: 'fullName', confidence: 0.99 }, { column: 1, target: 'phone', confidence: 0.98 }, { column: 2, target: 'extra:Locker No.', confidence: 0.9 }], provider: 'gemini', left: 19 }),
    })),
  });
  const HEAD = ['Name', 'Mobile', 'Lkr', 'Plan', 'Plan start', 'Valid till', 'Plan price', 'Aadhaar No.'];
  const people = [
    ['Arjun Mehta', '9876500301', 'A-12', 'Monthly', '15/12/2026', '14/01/2027', 1500, '2345 6789 0124'],
    ['Sneha Kulkarni', '9876500302', 'A-13', 'Quarterly', '01/11/2026', '31/01/2027', 4000, ''],
    ['Farhan Ali', '9876500303', 'B-02', 'Monthly', '20/12/2026', '19/01/2027', 1500, ''],
    ['Kavya Reddy', '9876500304', '', '6 months', '01/10/2026', '31/03/2027', 7500, ''],
    ['Manish Yadav', '98765', 'B-07', 'Monthly', '22/12/2026', '21/01/2027', 1500, ''],
    ['Ishita Jain', '9876500306', 'C-01', 'Yearly', '01/08/2026', '31/07/2027', 12000, ''],
    ['Gaurav Saini', '9876500307', 'C-04', 'Quarterly', '10/12/2026', '09/03/2027', 4000, ''],
    ['Nisha Rawat', '9876500308', '', 'Monthly', '28/12/2026', '27/01/2027', 1500, ''],
    ['Arjun Mehta', '9876500301', 'A-12', 'Monthly', '15/12/2026', '14/01/2027', 1500, ''],
  ];
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([HEAD, ...people]), 'Members');
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([HEAD, ['Vivek Joshi', '9876500321', '', 'Monthly', '01/05/2026', '31/05/2026', 1500, '']]), 'Old members');
  const file = test.info().outputPath('Iron Temple members.xlsx');
  await writeFile(file, XLSX.write(book, { type: 'buffer', bookType: 'xlsx' }));
  const pic = film(page, 'import');
  const m = main(page);
  await pic('members-page', () => go(page, '/members'));
  await pic('import-page', async () => { await button(m, 'Import from Excel').first().tap(); await see(page.getByRole('heading', { name: 'Import members from Excel', exact: true })); });
  await pic('file-open', async () => {
    const chooser = page.waitForEvent('filechooser');
    await button(m, 'Choose file').tap();
    await (await chooser).setFiles(file);
    await see(page.getByText('Check the list', { exact: true }), { timeout: 15_000 });
    await page.waitForTimeout(1200);
    await page.evaluate(() => window.scrollTo(0, 0));
  });
  await pic('sheet', () => at(m.getByLabel('Sheet', { exact: true })));
  await pic('columns', () => at(m.getByLabel(/^Mobile/)));
  await pic('id-numbers-left-out', () => at(m.getByText(/ID numbers are never imported/)), { cover: [m.getByText(/^e\.g\. 2345/)] });
  await pic('list-count', () => at(m.getByText(/rows: \d+ will be added/), 'start').then(() => page.evaluate(() => window.scrollBy(0, -130))));
  await pic('row-with-a-problem', () => at(m.getByText('Manish Yadav')));
  await pic('have-they-paid', () => at(page.getByTestId('r1065-question')));
  await pic('not-paid', async () => { await page.getByTestId('tile-r1065-paid-owe').tap(); await at(page.getByTestId('r1065-money')); });
  await pic('paid', async () => { await page.getByTestId('tile-r1065-paid-paid').tap(); await at(page.getByTestId('r1065-money')); });
  await pic('add-button', () => at(page.getByTestId('import-run')));
  await pic('added', async () => { await page.getByTestId('import-run').tap(); await expect(m).toContainText(/\d+ added/, { timeout: 20_000 }); await page.evaluate(() => window.scrollTo(0, 0)); });
  await pic('undo-button', () => at(button(m, /^Undo the import of/)));
  await pic('undo-question', async () => { await button(m, /^Undo the import of/).tap(); await at(button(m, 'Yes, undo it')); });
  await pic('undone', async () => { await button(m, 'Yes, undo it').tap(); await expect(m).toContainText(/Import undone/, { timeout: 15_000 }); await at(m.getByText(/Import undone/)); });
  pic.end();
});

/** The gym's made-up logo: a navy disc, a white barbell, an orange line. `box`: the white box behind it. */
async function logo(page, box) {
  const b64 = await page.evaluate((withBox) => {
    const c = document.createElement('canvas'); c.width = 640; c.height = 640;
    const g = c.getContext('2d');
    if (withBox) { g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, 640, 640); }
    g.fillStyle = '#F26A1B'; g.beginPath(); g.arc(320, 320, 270, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#FFFFFF'; g.beginPath(); g.arc(320, 320, 240, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#1B2A4A'; g.beginPath(); g.arc(320, 320, 226, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#FFFFFF';
    const bar = (x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
    bar(170, 250, 300, 24, 8); bar(196, 196, 34, 132, 10); bar(238, 216, 26, 92, 8); bar(410, 196, 34, 132, 10); bar(376, 216, 26, 92, 8);
    g.textAlign = 'center'; g.font = '800 62px Arial, sans-serif'; g.fillText('IRON', 320, 408); g.font = '700 40px Arial, sans-serif'; g.fillText('TEMPLE', 320, 456);
    return c.toDataURL('image/png').split(',')[1];
  }, box);
  return Buffer.from(b64, 'base64');
}

test('branding', async ({ page }) => {
  test.setTimeout(200_000);
  let clean = null;
  await gym(page, {
    before: (p) => p.context().route(/\/storage\/v1\/object\//, async (route) => {
      if (route.request().method() === 'GET') return route.fulfill({ status: 200, contentType: 'image/png', body: clean, headers: { 'access-control-allow-origin': '*' } });
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ Key: 'gym-logos/x', Id: 'x' }) });
    }),
    server: (server) => {
      const base = server.answer.bind(server);
      server.answer = (fn, args) => (fn === 'owner_photo_ticket' ? 'ab'.repeat(24) : base(fn, args));
    },
  });
  const withBox = await logo(page, true);
  clean = await logo(page, false);
  const pic = film(page, 'branding');
  const m = main(page);
  const top = () => page.evaluate(() => window.scrollTo(0, 0));
  await pic('page', async () => { await go(page, '/settings/branding'); await see(button(m, 'Upload logo')); });
  await pic('logo-box-off', async () => {
    const chooser = page.waitForEvent('filechooser');
    await button(m, 'Upload logo').tap();
    await (await chooser).setFiles({ name: 'iron-temple-logo.png', mimeType: 'image/png', buffer: withBox });
    await see(page.getByTestId('logo-choice'), { timeout: 15_000 });
    await at(page.getByTestId('logo-choice'));
  });
  await pic('logo-uploaded', async () => { await button(page.getByTestId('logo-choice'), 'Upload this logo').tap(); await see(page.getByTestId('logo-colour'), { timeout: 15_000 }); await top(); });
  await pic('colour-from-logo', () => at(page.getByTestId('logo-colour')));
  await pic('colour-used', async () => { await button(page.getByTestId('logo-colour'), 'Use this colour').first().tap(); await at(m.getByLabel('Your brand colour', { exact: true })); });
  await pic('headings', () => at(m.getByRole('radiogroup', { name: 'Heading style' })));
  await pic('headings-bold-italic', async () => { await m.getByText('Bold italic', { exact: true }).tap(); });
  await pic('save-button', () => at(button(m, 'Save').last()));
  await pic('saved', async () => { await m.getByRole('button', { name: 'Save', exact: true }).tap(); await see(button(m, 'Use MettleUp’s look')); });
  await pic('use-mettleup-look-button', () => at(button(m, 'Use MettleUp’s look')), { quiet: 4000 });
  await pic('back-to-mettleup-look', async () => { await button(m, 'Use MettleUp’s look').tap(); await see(dialog(page, 'Go back to MettleUp’s look?')); });
  pic.end();
});

/** A drawn gym room, so no real gym is shown. */
async function room(page, kind) {
  const b64 = await page.evaluate((k) => {
    const c = document.createElement('canvas'); c.width = 1800; c.height = 1200; const g = c.getContext('2d');
    const wall = g.createLinearGradient(0, 0, 0, 760); wall.addColorStop(0, k === 'weights' ? '#2B3A55' : '#31504A'); wall.addColorStop(1, k === 'weights' ? '#42557A' : '#4B7A70');
    g.fillStyle = wall; g.fillRect(0, 0, 1800, 760); g.fillStyle = '#23262E'; g.fillRect(0, 760, 1800, 440); g.fillStyle = '#F26A1B'; g.fillRect(0, 740, 1800, 20);
    g.fillStyle = 'rgba(255,255,255,.85)'; for (let i = 0; i < 5; i += 1) g.fillRect(150 + i * 330, 60, 200, 14);
    if (k === 'weights') {
      for (let r = 0; r < 3; r += 1) { g.fillStyle = '#8C96A8'; g.fillRect(200, 560 + r * 150, 1400, 18); for (let i = 0; i < 9; i += 1) { const x = 240 + i * 150; const y = 500 + r * 150; g.fillStyle = '#11141B'; g.beginPath(); g.roundRect(x, y, 34, 60, 8); g.roundRect(x + 76, y, 34, 60, 8); g.fill(); g.fillStyle = '#C9CFDA'; g.fillRect(x + 34, y + 24, 42, 12); } }
    } else {
      for (let i = 0; i < 4; i += 1) { const x = 190 + i * 390; g.fillStyle = '#11141B'; g.beginPath(); g.roundRect(x, 930, 300, 46, 16); g.fill(); g.strokeStyle = '#C9CFDA'; g.lineWidth = 20; g.beginPath(); g.moveTo(x + 50, 930); g.lineTo(x + 20, 560); g.lineTo(x + 130, 560); g.stroke(); g.fillStyle = '#F26A1B'; g.beginPath(); g.roundRect(x - 10, 500, 130, 70, 12); g.fill(); }
    }
    return c.toDataURL('image/png').split(',')[1];
  }, kind);
  return Buffer.from(b64, 'base64');
}

test('webpage', async ({ page }) => {
  test.setTimeout(240_000);
  const photos = { one: null };
  let srv;
  await gym(page, {
    members: true,
    before: async (p) => { await pagesSwitch(p, true); },
    server: async (server) => { srv = server; installWebPage(server); },
  });
  const one = await room(page, 'weights'); const two = await room(page, 'cardio');
  let k = 0; const byUrl = new Map();
  await page.context().route(/\/storage\/v1\/object\/(authenticated\/)?gym-page-photos\//, async (route) => {
    const r = route.request(); const id = /([0-9a-f]{32})\.webp/.exec(r.url())?.[1] ?? '';
    if (r.method() === 'GET') return route.fulfill({ status: 200, contentType: 'image/png', body: byUrl.get(id) ?? one, headers: { 'access-control-allow-origin': '*' } });
    byUrl.set(id, k === 0 ? one : two); k += 1;
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ Key: 'gym-page-photos/x', Id: 'x' }) });
  });
  void photos; void photoBucket; void GYM_UUID;
  const m = main(page);
  await go(page, '/settings');
  await m.getByLabel('Phone', { exact: true }).fill('98765 00101');
  await m.getByLabel('Address', { exact: true }).fill('Plot 4, Sector 12, Jaipur');
  await button(m, 'Save details').tap();
  await page.waitForTimeout(3000);
  const pic = film(page, 'webpage');
  await pic('page', async () => { await go(page, '/settings/web-page'); await see(m.getByLabel('Page address')); });
  await pic('address-and-area', async () => { await m.getByLabel('Area').fill('Sector 12'); await m.getByLabel('City').fill('Jaipur'); await at(m.getByLabel('Page address')); });
  await pic('about', async () => { await m.getByLabel('A few lines for people who may join').fill('A friendly gym near the market. Ladies batch every morning, 7 to 8. Trainers on the floor all day.'); await at(m.getByLabel('A few lines for people who may join')); });
  await pic('facilities', async () => { for (const h of ['Air conditioned', 'Trainers on the floor', 'Women-only batch', 'Cardio machines', 'Free weights']) await button(m, h).tap(); await at(button(m, 'Free weights')); });
  await pic('photos', async () => {
    const chooser = page.waitForEvent('filechooser');
    await button(m, '+ Add photos').tap();
    await (await chooser).setFiles([{ name: 'weights.png', mimeType: 'image/png', buffer: one }, { name: 'cardio.png', mimeType: 'image/png', buffer: two }]);
    await see(m.getByLabel('Photo 2: what it shows (optional)'), { timeout: 20_000 });
    await m.getByLabel('Photo 1: what it shows (optional)').fill('The weights floor'); await m.getByLabel('Photo 2: what it shows (optional)').fill('Cardio corner');
    await page.waitForTimeout(1200);
    await at(m.getByLabel('Photo 1: what it shows (optional)'));
  });
  await pic('maps-link', async () => { await m.getByLabel('Google Maps link (optional)').fill('https://maps.app.goo.gl/IronTempleDemo'); await m.getByLabel('Google Maps link (optional)').evaluate((e) => { e.spellcheck = false; e.blur(); }); await at(m.getByLabel('Google Maps link (optional)')); });
  await pic('see-your-page-button', () => at(button(m, 'See your page')));
  await pic('preview', async () => { await button(m, 'See your page').tap(); const d = dialog(page, 'Your page, as visitors see it'); await see(d.frameLocator('iframe').getByText(GYM.gym).first(), { timeout: 15_000 }); await page.waitForTimeout(1200); });
  await pic('preview-fees', async () => { const d = dialog(page, 'Your page, as visitors see it'); await d.frameLocator('iframe').getByText('Monthly').first().evaluate((e) => e.scrollIntoView({ block: 'center' })); });
  await pic('two-ticks', async () => { await button(dialog(page, 'Your page, as visitors see it'), 'Close').last().tap(); await m.getByRole('checkbox', { name: 'Show my page to visitors' }).check(); await m.getByRole('checkbox', { name: /These fees, photos and words are my gym.s own/ }).check(); await at(m.getByRole('checkbox', { name: 'Show my page to visitors' })); });
  await pic('published', async () => { await button(m, 'Save and publish').tap(); await see(m.getByText(/^Published\. People can open your page\.$/), { timeout: 15_000 }); await page.evaluate(() => window.scrollTo(0, 0)); });
  await pic('question-in-enquiries', async () => {
    srv.version += 1;
    srv.records.set('enquiry:page-0001', { k: 'enquiry', id: 'page-0001', x: false, ver: srv.version, d: {
      id: 'page-0001', gymId: srv.gym.gymId, name: 'Anjali Meena', phone: '+919876500401', interest: 'Asked on your web page: Is there a ladies batch in the evening?', followUpOn: TODAY, status: 'open', memberId: null, source: null,
      pageAsk: { v: 1, name: 'Anjali Meena', question: 'Is there a ladies batch in the evening?', at: NOW.getTime() }, createdAt: NOW.getTime(), updatedAt: NOW.getTime() } });
    await page.reload(); await hideBars(page); await go(page, '/enquiries'); await see(m.getByText('Anjali Meena').first(), { timeout: 20_000 });
  });
  pic.end();
});

test('payonline', async ({ page }) => {
  test.setTimeout(240_000);
  await gym(page, { members: true });
  await payServer(page);
  await page.reload(); await hideBars(page);
  const pic = film(page, 'payonline');
  const m = main(page);
  await pic('settings', () => go(page, '/settings'));
  await pic('upi-id', async () => { await m.getByLabel('Gym UPI ID (optional)').fill(UPI); await at(m.getByLabel('Gym UPI ID (optional)')); });
  await pic('upi-id-saved', async () => { await button(m, 'Save details').tap(); await see(page.getByText('Saved.')); });
  await pic('member-collect-button', async () => { await go(page, '/members'); await m.getByRole('link', { name: /Amit Sharma/ }).first().click(); await see(button(m, 'Collect payment').first()); await page.evaluate(() => window.scrollTo(0, 0)); });
  const c = dialog(page, 'Collect payment');
  await pic('collect-payment', async () => { await button(m, 'Collect payment').first().tap(); await see(c); await at(button(c, /^Show UPI QR for/)); });
  await pic('upi-qr', async () => { await button(c, /^Show UPI QR for/).tap(); await see(c.getByRole('img', { name: /^UPI QR code to pay/ })); await at(c.getByRole('img', { name: /^UPI QR code to pay/ })); });
  await pic('save-payment-button', () => at(button(c, 'Save payment')));
  await pic('open-payments', async () => { await button(c, 'Cancel').last().tap(); await go(page, '/settings'); await at(button(m, 'Open payments')); });
  await pic('payments-page', async () => { await button(m, 'Open payments').tap(); await see(page.getByRole('heading', { name: 'Payments', exact: true }).first()); await see(button(m, 'Paste keys').first()); await page.evaluate(() => window.scrollTo(0, 0)); });
  await pic('paste-keys', async () => { await button(m, 'Paste keys').first().tap(); await page.getByLabel('Key Id').fill('rzp_test_FAKE00000003456'); await page.getByLabel('Key Secret').fill('fakeSecretForThePicture'); await at(page.getByLabel('Key Secret')); });
  await pic('connected', async () => { await button(page, 'Test and connect').tap(); await see(m.getByText('Connected with the key ending 3456.')); });
  await pic('two-switches', () => at(m.getByText('Where members can pay online', { exact: true })), { quiet: 4500 });
  await pic('make-link-button', async () => { await go(page, '/members'); await m.getByRole('link', { name: /Amit Sharma/ }).first().click(); await button(m, 'Collect payment').first().tap(); await at(button(c, 'Make a payment link')); });
  await pic('payment-link', async () => { await button(c, 'Make a payment link').tap(); await see(c.getByRole('img', { name: /^QR code of the payment link/ })); await at(c.getByRole('img', { name: /^QR code of the payment link/ })); });
  pic.end();
});

test('settings', async ({ page }) => {
  test.setTimeout(200_000);
  await gym(page, { members: true });
  const pic = film(page, 'settings');
  const m = main(page);
  await pic('gym-part', () => go(page, '/settings'));
  await pic('hinglish', async () => { await page.locator('[data-top-bar]').getByRole('radio', { name: 'Hinglish', exact: true }).click(); });
  await pic('gym-details', async () => {
    await page.locator('[data-top-bar]').getByRole('radio', { name: 'English', exact: true }).click();
    await m.getByLabel('Phone', { exact: true }).fill('98765 00101'); await m.getByLabel('Address', { exact: true }).fill('Plot 4, Sector 12, Jaipur'); await m.getByLabel('Gym UPI ID (optional)').fill(UPI);
    await at(button(m, 'Save details'), 'end'); await page.evaluate(() => window.scrollBy(0, 40));
  });
  await pic('details-saved', async () => { await button(m, 'Save details').tap(); await see(page.getByText('Saved.')); });
  await pic('alerts', () => at(m.getByText(/alerts/i).filter({ visible: true }).first(), 'start').then(() => page.evaluate(() => window.scrollBy(0, -130))), { quiet: 4000 });
  await pic('branches', () => at(button(m, 'Add a branch')));
  await pic('add-a-branch', async () => { await button(m, 'Add a branch').tap(); await see(dialog(page)); });
  await pic('member-app-part', async () => { await page.keyboard.press('Escape'); await go(page, '/settings/app'); });
  await pic('member-app-more', () => at(button(m, 'Open challenges')));
  await pic('sign-in-and-data-part', () => go(page, '/settings/data'));
  await pic('download-a-backup', () => at(button(m, 'Download main records')));
  await pic('clear-offline-copy', () => at(button(m, /Clear offline copy/)));
  await pic('delete-our-gym', () => at(button(m, /Delete our gym/)));
  pic.end();
});

test('staff', async ({ page, browser }) => {
  test.setTimeout(240_000);
  const whats = (p) => p.route('**/api/phone-code/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(new URL(r.request().url()).pathname.endsWith('/status') ? { available: true, mode: 'inbound' } : { ok: false }) }));
  const { server } = await gym(page);
  await whats(page); // only now: with WhatsApp on, a new gym first verifies its number
  const me = server.people.get('9876500101'); me.pin = null; server.sessions.set('e2e-owner-phone', me.staffId);
  await page.reload(); await hideBars(page);
  const pic = film(page, 'staff');
  const m = main(page);
  const code = (p) => p.locator('[aria-label^="Code "]');
  await pic('settings-sign-in', () => go(page, '/settings/data'));
  await pic('page', async () => { await button(m, /Staff & sign-in codes/).tap(); await see(button(page, 'Add a person').first()); });
  const add = dialog(page, 'Add a person');
  await pic('add-a-person', async () => { await button(page, 'Add a person').first().tap(); await add.getByLabel('Name').fill('Sunita Joshi'); await add.getByLabel('Mobile number').fill('98765 00102'); });
  await pic('owner-can-do-everything', async () => { await add.getByLabel('What is their job?').selectOption('owner'); });
  await pic('staff-picked', async () => { await add.getByLabel('What is their job?').selectOption('staff'); });
  await pic('person-added', async () => { await add.getByRole('button', { name: 'Add', exact: true }).tap(); await expect(add).toBeHidden(); await at(m.getByText('Sunita Joshi')); });
  const sheetOf = dialog(page, 'Sign-in code for Sunita Joshi');
  await pic('sign-in-code', async () => { await button(m, 'Make sign-in code').last().tap(); await see(sheetOf); }, { cover: [code(page)] });
  await pic('send-code-on-whatsapp', () => at(sheetOf.getByText(/WhatsApp/).first()), { cover: [code(page)] });
  await pic('set-my-pin-button', async () => { await button(sheetOf, 'Done').tap(); await page.evaluate(() => window.scrollTo(0, 0)); await at(button(m, /^(Change|Set) my PIN$/)); });
  await pic('set-my-pin', async () => { await button(m, /^(Change|Set) my PIN$/).tap(); await see(dialog(page)); });
  await pic('change-number', async () => { await page.keyboard.press('Escape'); const p = server.people.get('9876500102'); p.lastSeenAt = NOW.toISOString(); p.pin = '384951'; p.code = null; server.sessions.set('e2e-sunita-phone', p.staffId); await page.reload(); await hideBars(page); await go(page, '/settings/people'); await button(m, 'Change number').last().tap(); await see(dialog(page)); });
  await pic('sign-out-everywhere', async () => { await page.keyboard.press('Escape'); await button(m, 'Sign out everywhere').last().tap(); await see(dialog(page)); });
  await pic('sign-out-other-devices', async () => { await page.keyboard.press('Escape'); await button(m, 'Sign out other devices').first().tap(); await see(dialog(page)); });
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 775 }, deviceScaleFactor: 2, hasTouch: true, baseURL: test.info().project.use.baseURL, locale: 'en-IN', timezoneId: 'Asia/Kolkata' });
  const desk = await ctx.newPage();
  desk.setDefaultTimeout(9_000);
  await server.attach(ctx);
  await whats(desk);
  await pic('sign-in-page', async () => { await desk.goto('./'); await see(button(desk, 'Forgot your PIN?')); await themeByEvents(desk, 'light').catch(() => undefined); await hideBars(desk); }, { on: desk });
  await pic('forgot-pin', async () => { await button(desk, 'Forgot your PIN?').click(); await desk.waitForTimeout(900); }, { on: desk });
  await ctx.close();
  pic.end();
});

test('bell', async ({ page }) => {
  test.setTimeout(200_000);
  const { qs, talk, box } = await gym(page, { members: true });
  const t = await page.evaluate(() => Date.now());
  talk.threads.push({ id: 'c1', kind: 'question', anonymous: false, memberId: null, name: 'Neha Gupta', phone: '98765 00202', lines: [{ id: 'c1-0', fromGym: false, who: null, text: 'Is the gym open on 26 January?', at: t - 10 * MIN }] });
  qs.list.push({ id: 'q1', name: 'Rohit Meena', question: 'My shoulder hurts on the bench press. What can I do instead?', askedAt: t - 20 * MIN });
  box.list.push(
    { id: 'a1', kind: 'member_question', ref: 'c1', line: 'Neha sent your gym a question. Open Member messages to reply.', route: '/member-messages', at: t - 10 * MIN },
    { id: 'a2', kind: 'trainer_question', ref: 'q1', line: 'Rohit asked a trainer a question. Open Questions to reply.', route: '/questions', at: t - 20 * MIN },
    { id: 'i1', kind: 'member_joined', line: 'Karan joined your gym in the MettleUp app. See them in Members using the app.', route: '/members/app', at: t - 30 * MIN },
    { id: 'i2', kind: 'member_joined', line: 'Divya joined your gym in the MettleUp app. See them in Members using the app.', route: '/members/app', at: t - 50 * MIN },
    { id: 'd1', kind: 'member_question', line: 'Sanjay sent your gym a question. Open Member messages to reply.', route: '/member-messages', at: t - 90 * MIN, handledAt: t - 60 * MIN, handledBy: 'Sunita Joshi' },
  );
  await page.reload(); await hideBars(page);
  const pic = film(page, 'bell');
  const m = main(page);
  const bell = button(page, /^Notifications/).first(); const panel = dialog(page, 'Notifications');
  await pic('number-on-the-bell', async () => { await go(page, '/'); await expect(bell).toHaveAttribute('aria-label', /waiting for you/, { timeout: 15_000 }); });
  await pic('list-open', async () => { await bell.tap(); await see(panel.getByTestId('bell-gym-alerts').locator('li').first()); });
  await pic('line-opens-its-page', async () => { await panel.locator('li').filter({ hasText: 'Neha' }).locator('button').first().tap(); await expect(m).toContainText('Is the gym open on 26 January?', { timeout: 15_000 }); });
  await pic('still-in-the-list', async () => { await bell.tap(); await see(panel); });
  await pic('news', () => at(panel.locator('li').filter({ hasText: 'Karan' })));
  await pic('x-button', () => at(button(panel, /^Remove from your list: Rohit/)));
  await pic('removed-with-undo', async () => { await button(panel, /^Remove from your list: Rohit/).tap(); });
  await pic('history', async () => { await button(panel, /^History/).tap(); await see(panel.getByTestId('bell-history-list')); }, { quiet: 11000 });
  await pic('turn-on-alerts', async () => { await bell.tap(); await page.waitForTimeout(400); await bell.tap(); await at(page.getByTestId('bell-alerts-card')); });
  pic.end();
});

test('assistant', async ({ page }) => {
  test.setTimeout(240_000);
  const { server, worker } = await gym(page, { members: true });
  server.appMembers = SEED.slice(0, 6).map(([name, phone], i) => ({ member_id: `app-${i}`, name, phone: `+91${phone}`, joined_at: '2026-12-20T10:00:00Z', last_seen: '2027-01-01T10:00:00Z', orders: 0, spent_p: 0 }));
  const everyone = { group: 'everyone', days: 0, plan: '', batch: '', trainer: '', names: [] };
  worker.answer = (text) => {
    if (/paise nahi/i.test(text)) return { actions: [{ tool: 'who_owes', input: { member: '' } }], note: '' };
    if (/gym band/i.test(text)) return { actions: [{ tool: 'draft_message', input: { audience: everyone, kind: 'closed', lang: 'en', title_en: 'Gym closed tomorrow', body_en: 'The gym is closed tomorrow, Sunday 3 Jan. See you on Monday at 6 am.', title_hi: '', body_hi: '', send_at: '', offer: '', day: '2027-01-03' } }], note: '' };
    if (/1000/.test(text)) return { actions: [{ tool: 'record_payment', input: { member: 'Neha Gupta', amount: 1000, method: 'cash', note: '' } }], note: '' };
    if (/diet/i.test(text)) return { actions: [{ tool: 'draft_diet_plan', input: { member: 'Pooja', goal: 'fat_loss', food: 'veg', notes: '' } }], note: '' };
    if (/workout/i.test(text)) return { actions: [{ tool: 'draft_workout_plan', input: { member: 'Karan Singh', goal: 'fat_loss', days_per_week: 3, level: 'beginner', notes: '' } }], note: '' };
    return { actions: [{ tool: 'cannot_do', input: { reason: 'I did not understand that.' } }], note: '' };
  };
  await page.reload(); await hideBars(page);
  const pic = film(page, 'assistant');
  const panel = page.getByRole('complementary', { name: 'AI Assistant' });
  const ask = async (words) => { await panel.getByLabel('Ask or give a task', { exact: true }).last().fill(words); await button(panel, 'Ask the AI Assistant').last().click(); await page.waitForTimeout(1500); };
  const last = panel.getByRole('article').last();
  await pic('button', async () => { await go(page, '/members'); await see(button(page, 'Open the AI Assistant')); });
  await pic('open', async () => { await button(page, 'Open the AI Assistant').tap(); await see(panel); });
  await pic('question-typed', () => panel.getByLabel('Ask or give a task', { exact: true }).last().fill('Kisne paise nahi diye?'));
  await pic('answer', async () => { await ask('Kisne paise nahi diye?'); await expect(last).toContainText('Amit Sharma'); });
  await pic('mic', async () => { await button(panel, 'Speak a request').click(); await page.waitForTimeout(1600); });
  await pic('message-card', async () => { await page.keyboard.press('Escape'); await page.waitForTimeout(500); await ask('Kal gym band hai, sabko bata do'); await expect(last).toContainText('Gym closed tomorrow'); await at(last, 'start'); });
  await pic('message-button', () => at(button(last, /^Send now to/)));
  await pic('payment-card', async () => { await ask('Neha ne 1000 diye cash mein'); await expect(last).toContainText('1,000'); });
  await pic('payment-saved', async () => { await button(last, /credit/).first().click(); await page.waitForTimeout(1500); });
  await pic('credits', async () => { await button(panel, /AI credits\. Open AI credits\./).first().click(); await see(dialog(page, 'AI credits')); });
  await pic('workout-plan-card', async () => { await button(dialog(page, 'AI credits'), 'Close').first().click(); await ask('Karan ke liye workout plan banao'); await see(button(last, 'Write the plan')); await at(last); });
  await pic('workout-plan-written', async () => { await button(last, 'Write the plan').click(); await see(dialog(page, 'Workout plan by the AI'), { timeout: 15_000 }); });
  await pic('workout-plan-saved', async () => { await button(dialog(page, 'Workout plan by the AI'), /^Save plan/).click(); await expect(panel).toContainText(/Workout plan saved/); await at(last, 'end'); });
  await pic('no-diet-plan-yet', async () => { await ask('Pooja ke liye diet plan banao'); await expect(last).toContainText('cannot write diet plans yet'); });
  pic.end();
});

test('paymettleup', async ({ page }) => {
  test.setTimeout(200_000);
  const { server } = await gym(page);
  server.payTo = { upiId: 'mettleup@demo', payeeName: 'MettleUp', accountName: 'MettleUp', accountNumber: '000000000000', ifsc: 'DEMO0000000', bankName: 'Demo Bank' };
  await page.reload(); await hideBars(page);
  const pic = film(page, 'paymettleup');
  const m = main(page);
  const cover = [page.getByTestId('pay-qr').locator('svg'), page.getByTestId('pay-bank').locator('> *'), m.getByText('mettleup@demo')];
  const open = async () => { await page.reload(); await hideBars(page); await go(page, '/settings/mettleup'); await page.waitForTimeout(600); };
  await pic('settings', async () => { await go(page, '/settings'); await at(button(m, 'Pay MettleUp')); });
  await pic('page', async () => { await button(m, 'Pay MettleUp').tap(); await see(page.getByTestId('pay-amount')); await page.evaluate(() => window.scrollTo(0, 0)); }, { cover });
  await pic('plan-picked', async () => { await button(m.getByRole('group', { name: 'Pay for' }), '1 year').tap(); await at(page.getByTestId('pay-amount')); }, { cover });
  await pic('pay-by-upi-or-bank', () => at(page.getByTestId('pay-qr')), { cover });
  await pic('reference-number', async () => { await m.getByLabel('Reference number (UTR)').fill('700100200300'); await at(m.getByLabel('Reference number (UTR)')); }, { cover });
  await pic('waiting', async () => { await button(m, 'Send for confirmation').tap(); await expect(page.getByTestId('pay-status').first()).toContainText('Waiting for confirmation'); await page.waitForTimeout(4500); await page.evaluate(() => window.scrollTo(0, 0)); }, { cover });
  await pic('confirmed', async () => { server.mettlePayments[0] = { ...server.mettlePayments[0], status: 'confirmed', decidedAt: '2027-01-02T06:00:00Z', paidUntil: '2028-04-02T18:29:59Z' }; await open(); await expect(page.getByTestId('pay-status').first()).toContainText('Confirmed'); }, { cover });
  await pic('not-confirmed', async () => { server.mettlePayments[0] = { ...server.mettlePayments[0], status: 'rejected', paidUntil: null, rejectReason: 'No payment with this reference arrived' }; await open(); await expect(page.getByTestId('pay-status').first()).toContainText('Not confirmed'); }, { cover });
  await pic('second-branch-half-price', async () => { server.mettlePayments.length = 0; server.halfPrice = true; server.gym.name = 'Iron Temple, Vaishali Nagar'; await open(); await at(page.getByTestId('pay-branch-line')); }, { cover });
  pic.end();
});

test('help', async ({ page }) => {
  test.setTimeout(150_000);
  const { help } = await gym(page);
  help.answer = 'Open the member, tap "Renew", pick the plan and the start day, then save. The receipt is made by itself.';
  const pic = film(page, 'help');
  const m = main(page);
  await pic('page', () => go(page, '/feedback'));
  await pic('question-typed', () => m.getByRole('textbox').first().fill('How do I renew a member early?'));
  await pic('answer', async () => { await button(m, /^(Send|Ask)/).first().tap(); await expect(m).toContainText('The receipt is made by itself.', { timeout: 15_000 }); await at(m.getByText(/The receipt is made by itself/)); });
  pic.end();
});

void addDeskPerson; void addPlan;

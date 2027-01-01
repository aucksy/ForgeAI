// F685: design pictures of the video button (real build, made-up gym, made-up links).
// A made-up gym on the pretend server. Nothing real: no gym, no number, no code, no bank detail. Never landed.
import { mkdirSync, writeFileSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';

import { expect, test } from '@playwright/test';
import * as XLSX from 'xlsx';

import {
  NOW, TODAY, addDeskPerson, addPlan, chooseFile, installAlertInbox, installHelpBox, installQuestions, installTalk, openApp, see, startOnlineGym, themeByEvents,
} from './support.mjs';
import { GYM_UUID, installAi, installWebPage, installWebPush, installWorker, pagesSwitch, payServer, photoBucket, pushBrowser } from './tutorial-parts.mjs';

const OUT = 'e2e/.results/design';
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


const V = (key, pages, hindi, line, hinglish, secs, owner = false) => ({ key, pages, owner, hindi, line, hinglish, secs, url: `https://youtu.be/MadeUp_${key}`.slice(0, 36) });
const VIDEOS = [
  V('today', ['/'], 'सुबह जिम खोलकर सबसे पहले क्या देखें? Today पेज', 'What to look at first in the morning', 'Subah sabse pehle kya dekhein', 113),
  V('addmember', ['/members'], 'नया मेंबर कैसे जोड़ें? डिस्काउंट, आधे पैसे, हर केस', 'Add a member, give a discount, or take only some of the money now', 'Naya member jodo, discount do, ya abhi thode paise lo', 153),
  V('dues', ['/members', '/members/:id', '/money'], 'बाकी पैसे कैसे लें, और प्लान कैसे रिन्यू करें?', 'Collect dues and renew a plan', 'Baaki fees lo aur plan renew karo', 123),
  V('fixmember', ['/members/:id', '/members'], 'प्लान रोकना, ग़लत रसीद, ग़लत प्लान ठीक करना', 'Freeze a plan, or cancel a wrong receipt or plan', 'Plan freeze karo, ya galat receipt ya plan cancel karo', 122, true),
];

test('video button: Today and Members, phone and computer, dark and light', async ({ page }) => {
  test.setTimeout(300_000);
  let hold = null;
  let asked = 0;
  await gym(page, { members: true, before: (p) => p.route('**/api/panel-videos', async (r) => {
    asked += 1;
    if (hold) await hold;
    await r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ videos: VIDEOS }) });
  }) });
  mkdirSync(OUT, { recursive: true });
  const notes = [];
  const btn = page.getByTestId('page-videos');
  const shot = async (name) => { await page.evaluate(() => document.fonts.ready.then(() => undefined)); await page.waitForTimeout(350); await page.screenshot({ path: `${OUT}/${name}.png`, caret: 'hide', animations: 'disabled' }); };
  const wide = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  const look = async ({ w, h, theme, lang = 'en', path }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.evaluate(([t, l, p]) => { localStorage.setItem('forgeai.theme.v1', t); localStorage.setItem('forgeai.lang.v1', l); window.location.hash = p; }, [theme, lang, path]);
    await page.reload();
    await hideBars(page);
    await see(page.getByRole('heading', { level: 1 }).first(), { timeout: 15_000 });
  };
  const top = () => page.getByRole('main').evaluate((m) => { const h = m.querySelector('header'); const n = h.nextElementSibling; return [Math.round(h.getBoundingClientRect().height * 10) / 10, n ? Math.round(n.getBoundingClientRect().top * 10) / 10 : null]; });

  for (const [size, w, h] of [['phone', 360, 800], ['computer', 1280, 800]]) for (const theme of ['dark', 'light']) for (const [name, path] of [['today', '/'], ['members', '/members']]) {
    await look({ w, h, theme, path });
    await see(btn);
    await shot(`${size}-${theme}-${name}`);
    const box = await btn.boundingBox();
    notes.push(`${size} ${theme} ${name}: button ${Math.round(box.width)}x${Math.round(box.height)}, sideways ${await wide()}`);
    await btn.click();
    await see(page.getByTestId('page-videos-list'));
    await see(page.getByTestId('page-videos-all'));
    await shot(`${size}-${theme}-${name}-list`);
    notes.push(`   rows ${await page.locator('[data-testid^="page-video-"]').count()}, sideways ${await wide()}`);
    await page.keyboard.press('Escape');
    await expect(btn).toBeFocused();
  }
  // Nothing moves when the answer comes late.
  for (const [size, w, h] of [['phone', 360, 800], ['computer', 1280, 800]]) for (const path of ['/', '/members']) {
    let free; hold = new Promise((r) => { free = r; });
    await look({ w, h, theme: 'dark', path });
    await page.waitForTimeout(700);
    await expect(btn).toHaveCount(0);
    const before = await top();
    if (path === '/' && size === 'phone') await shot('phone-dark-today-before');
    free(); hold = null;
    await see(btn);
    await page.waitForTimeout(300);
    notes.push(`moves ${size} ${path}: ${JSON.stringify(before)} -> ${JSON.stringify(await top())}`);
  }
  await look({ w: 320, h: 700, theme: 'dark', path: '/' });
  await see(btn); await shot('narrow-dark-today'); notes.push(`320 today: sideways ${await wide()}`);
  await look({ w: 360, h: 800, theme: 'dark', lang: 'hinglish', path: '/members' });
  await see(btn); await shot('phone-hinglish-members'); await btn.click(); await shot('phone-hinglish-members-list');
  await page.context().setOffline(true); await page.keyboard.press('Escape'); await btn.click(); await shot('phone-hinglish-offline-list'); await page.context().setOffline(false);
  await look({ w: 360, h: 800, theme: 'dark', path: '/plans' });
  await expect(btn).toHaveCount(0); await shot('phone-dark-plans-none');
  // One member's page: a long title with its own buttons, at a phone and at a small computer; the title bar before and after.
  for (const [w, h] of [[360, 800], [1000, 800], [1280, 800]]) {
    await look({ w, h, theme: 'light', path: '/members' });
    let free; hold = new Promise((r) => { free = r; });
    const id = await page.getByRole('main').getByRole('link', { name: /Ritu Agarwal/ }).first().getAttribute('href');
    await look({ w, h, theme: 'light', path: id.replace(/^#/, '') });
    await page.waitForTimeout(600);
    const before = await top(); free(); hold = null;
    await see(btn); await page.waitForTimeout(300);
    notes.push(`moves ${w} member: ${JSON.stringify(before)} -> ${JSON.stringify(await top())}, sideways ${await wide()}`);
    await shot(`member-${w}-light`);
  }
  await look({ w: 360, h: 800, theme: 'light', path: '/money/dues' });
  await see(btn); await shot('phone-light-money-dues');
  notes.push(`asked ${asked}`);
  writeFileSync(`${OUT}/notes.txt`, notes.join('\n'));
});

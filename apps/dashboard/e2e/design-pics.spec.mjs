// Pictures only, on try/f687-design, never landed (MAIN, 1 Jan 2027, 22:17).
// 1. F687: a ready message goes to a list in the MettleUp app first, WhatsApp second (openspec app-first-messages).
// 2. Each state of the page, for the new look of 2 January 2027.
// A made-up gym on the pretend server. Nobody here is real.
import { mkdirSync, writeFileSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { TODAY, see } from './support.mjs';
import { calmGym, day, every, person, show } from './today-calm.seed.mjs';

const OUT = 'e2e/.results/design';
test.describe.configure({ timeout: 300_000 });
test.use({ serviceWorkers: 'block', isMobile: false, hasTouch: true, deviceScaleFactor: 2 });

const GYM = { gym: 'Iron Temple Fitness', name: 'Vikram Rathore', phone: '98765 00101', pin: '271828' };
/** The busy made-up gym, with the members who have the MettleUp app (all but `without`). */
async function busyGym(page, without = [], gym = GYM.gym) {
  const server = await calmGym(page, 'busy', { number: false, gym: { ...GYM, gym } });
  const list = () => server.rows('member').filter((m) => !without.includes(m.id)).map((m) => ({
    member_id: `app-${m.id}`, roster_id: m.id, name: m.fullName, phone: m.phone, joined_at: '2026-12-01T10:00:00Z', last_seen: '2027-01-02T03:00:00Z', orders: 0, spent_p: 0,
  }));
  server.appMembers = list();
  return { server, refresh: () => { server.appMembers = list(); } };
}
const main = (page) => page.getByRole('main');
const button = (scope, name) => scope.getByRole('button', { name });
const at = (loc, block = 'center') => loc.first().evaluate((el, b) => el.scrollIntoView({ block: b }), block);
const PHONE = { width: 360, height: 800, theme: 'dark' };
const COMPUTER = { width: 1280, height: 900, theme: 'light' };

/** One set of pictures: its folder, and one picture for each step. A step that fails is noted, and the next ones still run. */
function film(page, folder) {
  const dir = `${OUT}/${folder}`;
  mkdirSync(dir, { recursive: true });
  page.setDefaultTimeout(9_000);
  const faults = [];
  let n = 0;
  const pic = async (name, step, { full = false } = {}) => {
    n += 1;
    let fault = '';
    try { if (step) await step(); } catch (e) { fault = String(e?.message ?? e).replace(/\x1b\[[0-9;]*m/g, '').split('\n').slice(0, 5).join(' | ').slice(0, 500); faults.push(`${folder} ${n} ${name}: ${fault}`); }
    await page.waitForTimeout(500);
    const file = `${dir}/${String(n).padStart(2, '0')}-${name}${fault ? '-FAULT' : ''}`;
    await page.screenshot({ path: `${file}.png`, caret: 'hide', fullPage: full, animations: 'disabled' });
    const rects = await page.evaluate(() => [...document.querySelectorAll('button,a,[role=button],[role=radio],[role=tab],input,select,textarea,label,h1,h2,h3,p,li,[data-testid]')].map((e) => {
      const r = e.getBoundingClientRect();
      if (!r.width || !r.height || r.bottom < 0 || r.top > innerHeight) return null;
      return { tag: e.tagName, id: e.getAttribute('data-testid') || undefined, t: (e.getAttribute('aria-label') || e.innerText || e.placeholder || '').trim().replace(/\s+/g, ' ').slice(0, 90), x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
    }).filter(Boolean));
    writeFileSync(`${file}.json`, JSON.stringify(rects));
  };
  pic.end = () => expect(faults, faults.join('\n')).toEqual([]);
  return pic;
}

// ---------------------------------------------------------------- F687

const inr = (n) => `₹${n.toLocaleString('en-IN')}`;
/** The words of the plan (design D6), as the server will write them. */
function words(kind, lang, name, due, end) {
  const n = name.split(' ')[0];
  const en = kind === 'fees'
    ? `Hi ${n}, ${inr(due)} of your fees is due. Please pay at the front desk. If you have already paid, thank you.`
    : `Hi ${n}, your plan ends on ${end}. Renew at the front desk to keep training without a break.`;
  const hi = kind === 'fees'
    ? `नमस्ते ${n} जी, आपकी ${inr(due)} फ़ीस बाक़ी है। कृपया डेस्क पर जमा करें। अगर जमा कर दी है, तो धन्यवाद।`
    : `नमस्ते ${n} जी, आपका प्लान ${end.replace('Jan', 'जनवरी')} को ख़त्म हो रहा है। बिना ब्रेक ट्रेनिंग जारी रखने के लिए डेस्क पर रिन्यू करें।`;
  return lang === 'hi' ? hi : lang === 'both' ? `${en}\n\n${hi}` : en;
}

/** id -> [name, rupees due, the state of the server]. Geeta, Yash, Rahul and Divya are in the busy gym already. */
const DUES = {
  geeta: ['Geeta Rawat', 1500, 'app'], yash: ['Yash Thakur', 2000, 'app'], rahul: ['Rahul Nanda', 3000, 'app'], divya: ['Divya Shetty', 1500, 'later'],
  nitin: ['Nitin Deshmukh', 1200, 'app'], rekha: ['Rekha Pillai', 2500, 'app'], omkar: ['Omkar Jadhav', 1000, 'no_app'], seema: ['Seema Bhatt', 4000, 'no_popup'],
  tarun: ['Tarun Bisht', 1800, 'not_seen'], leela: ['Leela Fernandes', 2200, 'app'], ajay: ['Ajay Chauhan', 900, 'auto'],
};

async function noticeGym(page, gym) {
  const { server, refresh } = await busyGym(page, ['omkar', 'imran'], gym);
  Object.entries(DUES).slice(4).forEach(([id, [name, due]], i) => person(server, 71 + i, { id, name, due, came: every(-60, -1, 2) }));
  refresh();
  const st = { left: 9, place: true, all: null, told: new Set(), sends: [] };
  const base = server.answer.bind(server);
  const look = (args) => args.p_people.map((id) => {
    const d = DUES[id];
    const ends = server.records.get(`membership:ms-${id}`)?.d.endsOn ?? TODAY;
    const endWords = `${Number(ends.slice(8))} Jan`;
    const state = st.told.has(`${args.p_kind}:${id}`) ? 'told' : st.only ? (id === 'geeta' ? 'app' : 'no_app') : st.many && id.startsWith('big-') && Number(id.slice(4)) % 3 === 0 ? 'no_app' : st.all ?? d?.[2] ?? (id === 'imran' ? 'no_app' : 'app');
    const name = server.records.get(`member:${id}`)?.d.fullName ?? '';
    return { id, state, ...(state === 'app' ? { body: words(args.p_kind, args.p_lang, name, d?.[1] ?? (id.startsWith('big-') ? 500 + 10 * Number(id.slice(4)) : 0), endWords) } : {}), ...(state === 'later' ? { payBy: day(10) } : {}) };
  });
  server.answer = (fn, args) => {
    if (fn === 'desk_notice_look') return { ok: true, left: st.left, place: st.place, people: look(args) };
    if (fn === 'desk_notice_send') {
      const to = look(args).filter((p) => p.state === 'app');
      to.forEach((p) => st.told.add(`${args.p_kind}:${p.id}`));
      st.sends.push(args);
      return { ok: true, messageId: 'n-1', sent: to.length, notSent: [], again: false };
    }
    return base(fn, args);
  };
  return { server, st };
}
const dues = (page) => button(main(page), /^(Has dues|Fees baaki)/).first().click();
const messageAll = (page) => button(main(page), /^(Message all|Sabhi \d+ ko message)/).first();
const box = (page) => page.getByRole('dialog').first();
const id = (page, name) => box(page).getByTestId(name);
const way = (page, name) => box(page).getByRole('group', { name: 'How to send it' }).getByRole('button', { name });
const open = async (page, { reload = false } = {}) => { if (reload) await page.reload(); await dues(page); await messageAll(page).click(); };
const member = async (page, who) => { await page.evaluate((p) => { window.location.hash = p; }, `/members/${who}`); await page.reload(); await see(main(page).getByTestId('member-message')); };
/** WhatsApp opens in a new tab: here it only counts. */
const noWhatsApp = (page) => page.addInitScript(() => document.addEventListener('click', (e) => { if (e.target.closest?.('a[target=_blank]')) e.preventDefault(); }, true));

test('f687 list, phone dark', async ({ page }) => {
  const { server, st } = await noticeGym(page);
  await noWhatsApp(page);
  await show(page, { ...PHONE, path: '/members' });
  const pic = film(page, 'list-dark');
  await pic('members-has-dues', async () => { await dues(page); await see(messageAll(page)); });
  let free;
  const held = new Promise((r) => { free = r; });
  await page.route(/desk_notice_look/, async (r) => { await held; await r.fallback(); });
  await pic('loading', async () => { await messageAll(page).click(); await see(id(page, 'notice-loading')); });
  free();
  await pic('ready', () => see(id(page, 'notice-send')));
  await pic('who-gets-it-open', async () => { await id(page, 'today-fold-notice-whatsapp-button').click(); await id(page, 'today-fold-notice-none-button').click(); await at(id(page, 'today-fold-notice-none'), 'end'); });
  await pic('no-answer', async () => {
    await open(page, { reload: true });
    await see(id(page, 'notice-send'));
    await page.route(/desk_notice_send/, (r) => r.abort());
    await id(page, 'notice-send').click();
    await see(id(page, 'notice-again'));
    await page.unroute(/desk_notice_send/);
  });
  await pic('sent', async () => { await id(page, 'notice-again').click(); await expect(id(page, 'notice-news')).toContainText('Sent to 6 members'); });
  await pic('one-by-one', async () => { await id(page, 'notice-whatsapp').click(); await see(page.getByTestId('queue-send')); });
  await pic('one-by-one-sent', async () => { await page.getByTestId('queue-send').click(); await see(page.getByTestId('queue-next')); });
  await pic('second-desk', async () => { await open(page, { reload: true }); await expect(id(page, 'notice-news')).toContainText('6 members already got it'); });
  st.told.clear();
  st.all = 'no_app';
  await pic('nobody-in-the-app', async () => { await open(page, { reload: true }); await see(id(page, 'notice-whatsapp')); });
  st.all = 'paid';
  await pic('nobody-needs-it', async () => { await open(page, { reload: true }); await see(id(page, 'notice-done')); });
  st.all = null;
  st.left = 0;
  await pic('limit', async () => { await open(page, { reload: true }); await expect(id(page, 'notice-news')).toContainText('10 messages'); });
  st.left = 9;
  await pic('no-look', async () => { await page.reload(); await dues(page); await page.route(/desk_notice_look/, (r) => r.abort()); await messageAll(page).click(); await see(id(page, 'notice-again')); await page.unroute(/desk_notice_look/); });
  void server;
  pic.end();
});

test('f687 one member, phone dark', async ({ page }) => {
  await noticeGym(page);
  await noWhatsApp(page);
  await show(page, { ...PHONE, path: '/members/geeta' });
  const pic = film(page, 'one-dark');
  await pic('member-page', () => see(main(page).getByTestId('member-message')));
  await pic('checked-in', async () => { await main(page).getByTestId('member-checkin').click(); await expect(main(page).getByTestId('member-checkin')).toContainText('Checked in today'); await page.waitForTimeout(2900); });
  await pic('page-end', async () => { await at(button(main(page), 'Archive member'), 'center'); });
  await pic('message-app', async () => { await at(main(page).getByTestId('member-message')); await main(page).getByTestId('member-message').click(); await see(id(page, 'notice-send-one')); });
  await pic('message-whatsapp', async () => { await way(page, 'WhatsApp').click(); await see(id(page, 'notice-whatsapp-one')); });
  await pic('message-both', async () => { await way(page, 'MettleUp app').click(); await id(page, 'chip-both').click(); await expect(box(page).getByLabel('In the app, with the amount (you can change it)')).toHaveValue(/नमस्ते/); });
  await pic('sent', async () => { await id(page, 'notice-send-one').click(); await see(id(page, 'notice-done')); });
  await pic('got-it-already', async () => { await member(page, 'geeta'); await main(page).getByTestId('member-message').click(); await expect(id(page, 'notice-reason')).toContainText('already got this message'); });
  await pic('not-in-the-app', async () => { await member(page, 'omkar'); await main(page).getByTestId('member-message').click(); await see(id(page, 'notice-reason')); });
  pic.end();
});

test('f687 phone light, Hinglish and Hindi', async ({ page }) => {
  const { st } = await noticeGym(page);
  await show(page, { ...PHONE, theme: 'light', path: '/members' });
  const pic = film(page, 'light');
  await pic('list-ready', async () => { await open(page); await see(id(page, 'notice-send')); });
  await pic('list-sent', async () => { await id(page, 'notice-send').click(); await expect(id(page, 'notice-news')).toContainText('Sent to 6'); });
  st.told.clear();
  await pic('member-page', () => member(page, 'yash'));
  await pic('one-member', async () => { await main(page).getByTestId('member-message').click(); await see(id(page, 'notice-send-one')); });
  await show(page, { ...PHONE, lang: 'hinglish', path: '/members' });
  await pic('hinglish-list', async () => { await open(page); await see(id(page, 'notice-send')); });
  await pic('hindi-words', async () => { await id(page, 'chip-hi').click(); await expect(id(page, 'notice-bubble')).toContainText('नमस्ते'); });
  await pic('hinglish-member', () => member(page, 'yash'));
  pic.end();
});

test('f687 edges: one, 300, a long gym name, no internet', async ({ page }) => {
  const { server, st } = await noticeGym(page, 'Shree Siddhivinayak Strength and Fitness Centre');
  const pic = film(page, 'edges');
  await show(page, { ...PHONE, path: '/members' });
  st.only = 1;
  await pic('one-in-the-app', async () => { await open(page); await see(id(page, 'notice-send')); });
  st.only = 0;
  await pic('offline', async () => { await open(page, { reload: true }); await see(id(page, 'notice-send')); server.disconnect(); await expect(id(page, 'notice-send')).toBeDisabled({ timeout: 60_000 }); });
  server.reconnect();
  const first = ['Aarav', 'Bhavna', 'Chirag', 'Deepika', 'Eshan', 'Falguni', 'Gopal', 'Hema', 'Ishaan', 'Jyoti'];
  const last = ['Agarwal', 'Bhatia', 'Chauhan', 'Desai', 'Fernandes', 'Gupta', 'Hegde', 'Iyer', 'Joshi', 'Kapoor'];
  for (let i = 0; i < 289; i += 1) person(server, 200 + i, { id: `big-${i}`, name: `${first[i % 10]} ${last[Math.floor(i / 10) % 10]}`, due: 500 + 10 * i, came: [-3] });
  st.many = true;
  await pic('three-hundred', async () => { await open(page, { reload: true }); await see(id(page, 'notice-send')); });
  await pic('three-hundred-open', async () => { await id(page, 'today-fold-notice-whatsapp-button').click(); await at(id(page, 'notice-all-whatsapp'), 'end'); });
  pic.end();
});

/** Present pages of the panel, to stand beside the new ones (Aakash, 2 January 2027: it must look like the rest of the panel). */
const PRESENT = [['today', '/'], ['money', '/money'], ['visits', '/attendance'], ['members', '/members']];
for (const [name, size] of [['dark', PHONE], ['light', { ...PHONE, theme: 'light' }], ['computer', COMPUTER]]) {
  test(`f687 present pages ${name}`, async ({ page }) => {
    await noticeGym(page);
    const pic = film(page, `present-${name}`);
    for (const [what, path] of PRESENT) await pic(what, async () => { await show(page, { ...size, path }); await page.waitForTimeout(1500); await page.evaluate(() => window.scrollTo(0, 0)); });
    await pic('today-rows', async () => { await show(page, { ...size, path: '/' }); await at(main(page).getByTestId('today-fold-dues'), 'center'); });
    await pic('renew-form', async () => { await member(page, 'geeta'); await button(main(page), 'Renew').first().click(); await see(page.getByRole('dialog')); await page.waitForTimeout(700); });
    pic.end();
  });
}

/** What the old pages could do, the new ones can do too, and the four buttons are equal. */
test('f687 nothing got lost', async ({ page }) => {
  await noticeGym(page);
  await noWhatsApp(page);
  await show(page, { ...PHONE, path: '/members/geeta' });
  const row = main(page).getByTestId('member-actions');
  const sizes = await row.evaluate((el) => [...el.children].map((c) => Math.round(c.getBoundingClientRect().width)));
  expect(sizes).toHaveLength(4);
  expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
  await expect(main(page).getByTestId('member-call')).toHaveAttribute('href', /^tel:\+91/);
  await expect(main(page).getByTestId('share-app-link')).toBeEnabled();
  await expect(main(page).getByTestId('member-archive')).toHaveText('Archive member');
  await main(page).getByTestId('member-card').click();
  await see(page.getByRole('dialog', { name: /card/i }));
  await page.keyboard.press('Escape');
  await main(page).getByTestId('member-photo').click();
  await see(page.getByRole('dialog', { name: 'Take photo' }));
  await show(page, { ...PHONE, path: '/members' });
  await open(page);
  await expect(id(page, 'notice-popup')).not.toContainText('₹');
  await expect(id(page, 'notice-preview')).toContainText('₹1,500');
  await id(page, 'today-fold-notice-app-button').click();
  await expect(id(page, 'notice-people-app').getByRole('listitem')).toHaveCount(6);
  await id(page, 'notice-whatsapp').click();
  await expect(page.getByTestId('queue-back')).toBeDisabled();
  await page.getByTestId('queue-send').click();
  await see(page.getByTestId('queue-again'));
  await page.getByTestId('queue-next').click();
  await page.getByTestId('queue-skip').click();
  await expect(page.getByRole('dialog')).toContainText('3 of 3');
  await page.getByTestId('queue-skip').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

for (const theme of ['light', 'dark']) {
  test(`f687 computer ${theme}`, async ({ page }) => {
    const { st } = await noticeGym(page);
    const pic = film(page, `computer-${theme}`);
    await show(page, { ...COMPUTER, theme, path: '/members' });
    await pic('members-has-dues', async () => { await dues(page); await see(messageAll(page)); });
    await pic('ready', async () => { await messageAll(page).click(); await see(id(page, 'notice-send')); });
    await pic('sent', async () => { await id(page, 'notice-send').click(); await expect(id(page, 'notice-news')).toContainText('Sent to 6'); });
    st.told.clear();
    await pic('member-page', () => member(page, 'geeta'));
    await pic('one-member', async () => { await main(page).getByTestId('member-message').click(); await see(page.getByRole('dialog')); await page.waitForTimeout(700); });
    pic.end();
  });
}

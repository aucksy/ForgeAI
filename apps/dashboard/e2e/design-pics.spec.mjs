// Pictures only, on try/f687-design, never landed (MAIN, 1 Jan 2027, 22:17).
// 1. F687: a ready message goes to a list in the MettleUp app first, WhatsApp second (openspec app-first-messages).
// 2. The pages of 4 tutorial films: Workout of the day, Entry machines, Challenges, Gym feed.
// A made-up gym on the pretend server. Nobody here is real.
import { mkdirSync, writeFileSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { NOW, TODAY, see, sheet } from './support.mjs';
import { challenge, challengeServer, wait, winner } from './challenge.seed.mjs';
import { feedServer } from './gym-feed.seed.mjs';
import { calmGym, day, every, person, put, show } from './today-calm.seed.mjs';

const OUT = 'e2e/.results/design';
test.describe.configure({ timeout: 300_000 });
test.use({ serviceWorkers: 'block', isMobile: false, hasTouch: true, deviceScaleFactor: 2 });

const GYM = { gym: 'Iron Temple Fitness', name: 'Vikram Rathore', phone: '98765 00101', pin: '271828' };
/** The busy made-up gym, with the members who have the MettleUp app (all but `without`). */
async function busyGym(page, without = []) {
  const server = await calmGym(page, 'busy', { number: false, gym: GYM });
  const list = () => server.rows('member').filter((m) => !without.includes(m.id)).map((m) => ({
    member_id: `app-${m.id}`, roster_id: m.id, name: m.fullName, phone: m.phone, joined_at: '2026-12-01T10:00:00Z', last_seen: '2027-01-02T03:00:00Z', orders: 0, spent_p: 0,
  }));
  server.appMembers = list();
  return { server, refresh: () => { server.appMembers = list(); } };
}
const main = (page) => page.getByRole('main');
const button = (scope, name) => scope.getByRole('button', { name });
const at = (loc, block = 'center') => loc.first().evaluate((el, b) => el.scrollIntoView({ block: b }), block);
const go = async (page, path) => {
  await page.evaluate((p) => { window.location.hash = p; window.scrollTo(0, 0); }, path);
  await page.waitForTimeout(900);
};
const FILM = { width: 1600, height: 775, theme: 'light' };
const PHONE = { width: 360, height: 800, theme: 'dark' };
const COMPUTER = { width: 1280, height: 900, theme: 'light' };
const hideBars = (page) => page.addStyleTag({ content: '::-webkit-scrollbar{width:0!important;height:0!important}*{scrollbar-width:none!important;caret-color:transparent!important}' });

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

async function noticeGym(page) {
  const { server, refresh } = await busyGym(page, ['omkar', 'imran']);
  Object.entries(DUES).slice(4).forEach(([id, [name, due]], i) => person(server, 71 + i, { id, name, due, came: every(-60, -1, 2) }));
  refresh();
  const st = { left: 9, place: true, all: null, told: new Set(), sends: [] };
  const base = server.answer.bind(server);
  const look = (args) => args.p_people.map((id) => {
    const d = DUES[id];
    const ends = server.records.get(`membership:ms-${id}`)?.d.endsOn ?? TODAY;
    const endWords = `${Number(ends.slice(8))} Jan`;
    const state = st.told.has(`${args.p_kind}:${id}`) ? 'told' : st.all ?? d?.[2] ?? (id === 'imran' ? 'no_app' : 'app');
    const name = server.records.get(`member:${id}`)?.d.fullName ?? '';
    return { id, state, ...(state === 'app' ? { body: words(args.p_kind, args.p_lang, name, d?.[1] ?? 0, endWords) } : {}), ...(state === 'later' ? { payBy: day(10) } : {}) };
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
const top = (page) => box(page).evaluate((d) => [d, ...d.querySelectorAll('*')].forEach((e) => { if (e.scrollTop) e.scrollTop = 0; }));
const end = (page, loc) => loc.first().evaluate((el) => el.scrollIntoView({ block: 'end' }));

test('f687 phone', async ({ page }) => {
  const { st } = await noticeGym(page);
  await show(page, { ...PHONE, path: '/members' });
  const pic = film(page, 'f687-phone');
  await pic('list-has-dues', async () => { await dues(page); await see(messageAll(page)); });
  await pic('page', async () => { await messageAll(page).click(); await see(box(page).getByTestId('notice-send')); await top(page); });
  await pic('page-buttons', () => end(page, box(page).getByTestId('notice-whatsapp')));
  await pic('see-who', async () => { await top(page); await box(page).getByTestId('notice-who').click(); await at(box(page).getByTestId('notice-who'), 'start'); });
  await pic('see-who-end', () => end(page, box(page).getByTestId('notice-people')));
  await pic('sent', async () => { await box(page).getByTestId('notice-send').click(); await see(box(page).getByTestId('notice-sent')); await see(box(page).getByTestId('notice-done')); await top(page); });
  await pic('then-whatsapp', async () => { await box(page).getByTestId('notice-whatsapp').click(); await see(page.getByRole('dialog').getByText(/^1 of 3/)); });
  await pic('second-desk', async () => { await page.reload(); await dues(page); await messageAll(page).click(); await expect(box(page).getByTestId('notice-lead')).toContainText('6 members already got it in the app today.'); });
  st.told.clear();
  st.all = 'no_app';
  await pic('nobody-in-the-app', async () => { await page.reload(); await dues(page); await messageAll(page).click(); await see(box(page).getByTestId('notice-whatsapp')); });
  st.all = null;
  st.left = 0;
  await pic('limit', async () => { await page.reload(); await dues(page); await messageAll(page).click(); await see(box(page).getByTestId('notice-limit')); });
  st.left = 9;
  await pic('no-answer', async () => {
    await page.reload();
    await dues(page);
    await page.route(/desk_notice_look/, (r) => r.abort());
    await messageAll(page).click();
    await see(box(page).getByTestId('notice-again'));
    await see(box(page).getByTestId('notice-whatsapp-all'));
  });
  pic.end();
});

test('f687 one member', async ({ page }) => {
  await noticeGym(page);
  await show(page, { ...PHONE, path: '/members/geeta' });
  const pic = film(page, 'f687-one');
  const open = async (id) => { await page.evaluate((p) => { window.location.hash = p; }, `/members/${id}`); await page.reload(); await main(page).getByRole('button', { name: 'Message', exact: true }).first().click({ timeout: 15_000 }); };
  await pic('member-page', () => see(main(page).getByRole('button', { name: 'Message', exact: true })));
  await pic('in-the-app', async () => { await open('geeta'); await see(page.getByTestId('notice-send-one')); await see(page.getByTestId('notice-whatsapp-one')); });
  await pic('sent', async () => { await page.getByTestId('notice-send-one').click(); await see(box(page).getByRole('status')); });
  await pic('both-languages', async () => { await open('yash'); await button(box(page), 'Both').click(); await expect(box(page).getByLabel('Message (you can change it)')).toHaveValue(/नमस्ते/); await page.waitForTimeout(400); });
  await pic('not-in-the-app', async () => { await open('omkar'); await see(page.getByTestId('notice-reason')); });
  pic.end();
});

test('f687 computer and hinglish', async ({ page }) => {
  const { st } = await noticeGym(page);
  const pic = film(page, 'f687-computer');
  await show(page, { ...COMPUTER, path: '/members' });
  await pic('list-has-dues', async () => { await dues(page); await see(messageAll(page)); });
  await pic('page', async () => { await messageAll(page).click(); await see(box(page).getByTestId('notice-send')); await top(page); });
  await pic('see-who', () => box(page).getByTestId('notice-who').click());
  await pic('sent', async () => { await box(page).getByTestId('notice-send').click(); await see(box(page).getByTestId('notice-sent')); await top(page); });
  await pic('ending-hindi-words', async () => {
    await page.reload();
    await button(main(page), /^Expiring/).first().click();
    await messageAll(page).click();
    await box(page).getByRole('radio', { name: 'हिन्दी' }).or(button(box(page), 'हिन्दी')).first().click();
    await expect(box(page).getByTestId('notice-bubble')).toContainText('नमस्ते');
  });
  // The step 'sent' above told 6 members: clear it, so this picture shows the page before the send.
  st.told.clear();
  await show(page, { ...PHONE, lang: 'hinglish', path: '/members' });
  await pic('hinglish-phone', async () => { await dues(page); await messageAll(page).click(); await see(box(page).getByTestId('notice-send')); await top(page); });
  await pic('hinglish-see-who', async () => { await box(page).getByTestId('notice-who').click(); await at(box(page).getByTestId('notice-who'), 'start'); });
  pic.end();
});

// ---------------------------------------------------------------- the 4 films

const ex = (name, catalogKey, primary, sets, repMin, repMax) => ({ name, catalogKey, logType: 'weight_reps', sets, repMin, repMax, primary: [primary], restSec: 90, note: null });
const PUSH = [ex('Barbell Bench Press', 'barbell_bench_press', 'chest', 3, 8, 10), ex('Lat Pulldown', 'lat_pulldown', 'lats', 3, 10, 12), ex('Leg Press', 'leg_press', 'quads', 3, 10, 12)];

test('film wod', async ({ page }) => {
  const { server } = await busyGym(page);
  const t = NOW.getTime() - 86_400_000;
  put(server, 'workout_plan', 'wp-1', {
    name: 'Beginner 3 days', note: 'Warm up for 10 minutes first.', assign: { memberIds: [], planIds: [] }, withdrawn: false, createdAt: t, updatedAt: t, createdByName: 'Vikram Rathore',
    routines: [{ name: 'Full body A', dayType: 'full', exercises: PUSH }, { name: 'Full body B', dayType: 'full', exercises: [...PUSH].reverse() }, { name: 'Full body C', dayType: 'full', exercises: PUSH }],
  });
  const wods = [];
  const base = server.answer.bind(server);
  server.answer = (fn, args) => {
    if (fn === 'owner_gym_wods') return { today: TODAY, wods };
    if (fn === 'owner_save_gym_wod') {
      const w = { ...args.p_wod, byName: 'Vikram Rathore', updatedAt: NOW.getTime() };
      const i = wods.findIndex((x) => x.day === w.day);
      if (i >= 0) wods.splice(i, 1, w); else wods.push(w);
      return w;
    }
    if (fn === 'owner_clear_gym_wod') {
      const i = wods.findIndex((x) => x.day === args.p_day);
      if (i >= 0) wods.splice(i, 1);
      return true;
    }
    return base(fn, args);
  };
  await show(page, { ...FILM, path: '/workouts' });
  await hideBars(page);
  const pic = film(page, 'wod');
  const form = sheet(page, 'Workout of the day');
  const today = () => button(main(page), /Set today.s workout/);
  await pic('page-empty', () => see(today()));
  await pic('form-empty', async () => { await today().click(); await see(form); });
  await pic('plan-picked', () => form.getByLabel('Start from one of your plans (optional)').selectOption({ index: 1 }));
  await pic('plan-exercises', () => at(form.getByText('Lat Pulldown').first()));
  await pic('own-empty', async () => { await button(form, 'Cancel').click(); await today().click(); await see(form); });
  await pic('own-name', () => form.getByLabel('Workout name').fill('Chest and back'));
  await pic('own-search', async () => { const s = form.getByPlaceholder(/^Search: bench/); await s.fill('bench'); await at(s, 'start'); });
  await pic('own-added', async () => { await button(form, /^\+ Barbell Bench Press/).first().click(); await form.getByPlaceholder(/^Search: bench/).fill('lat pull'); await button(form, /^\+ Lat Pulldown/).first().click(); await at(form.getByText('Barbell Bench Press').first()); });
  await pic('note', async () => { const n = form.getByLabel('Note for members (optional)'); await n.fill('Warm up for 10 minutes first.'); await at(n); });
  await pic('saved', async () => { await button(form, 'Save workout').click(); await expect(form).toHaveCount(0); await see(button(main(page), '+ Plan another day')); });
  await pic('another-day', async () => { await page.waitForTimeout(3_500); await button(main(page), '+ Plan another day').click(); await see(form); await form.getByLabel('Start from one of your plans (optional)').selectOption({ index: 2 }); await at(form.getByLabel('Day', { exact: true })); });
  await pic('two-days', async () => { await button(form, 'Save workout').click(); await expect(form).toHaveCount(0); await page.waitForTimeout(3_000); });
  await pic('change', async () => { await button(main(page), 'Change the workout for Today').click(); await see(form); });
  await pic('take-off', async () => { await button(form, 'Cancel').click(); await button(main(page), 'Take off the workout for Today').click(); await see(sheet(page, 'Take this workout off?')); });
  await pic('taken-off', () => button(sheet(page, 'Take this workout off?'), 'Take it off').click());
  pic.end();
});

test('film entry', async ({ page }) => {
  const { server } = await busyGym(page);
  server.entryServer = true;
  await show(page, { ...FILM, path: '/settings/entry' });
  await hideBars(page);
  const pic = film(page, 'entry');
  const m = main(page);
  const add = sheet(page, 'Add a machine');
  const front = m.getByTestId('entry-machine').filter({ hasText: 'Front door' });
  const again = async (path) => { await page.evaluate((p) => { window.location.hash = p; }, path); await page.reload(); await hideBars(page); };
  await pic('page-no-machine', () => see(m.getByTestId('entry-empty')));
  await pic('add-brands', async () => { await button(m, 'Add a machine').click(); await see(add); });
  await pic('add-steps', () => at(add.getByText('Step 1: find the serial number'), 'start'));
  await pic('add-serial', async () => { await add.getByLabel('Serial number').fill('CJDE231560123'); await add.getByLabel('Machine name').fill('Front door'); await at(add.getByLabel('Serial number')); });
  await pic('saved-not-connected', async () => { await button(add, 'Save machine').click(); await expect(add).toBeHidden(); await see(front); });
  await pic('online', async () => {
    await page.waitForTimeout(4_000);
    server.entryMachines[0].lastSeenAt = (await page.evaluate(() => Date.now())) + 5_000;
    await again('/settings/entry');
    await expect(front).toContainText('Online', { timeout: 15_000 });
  });
  await pic('member-number', async () => {
    await again('/members/reg-1');
    await expect(m.getByTestId('machine-number')).toContainText(/Machine number: \d+/, { timeout: 15_000 });
    await at(m.getByTestId('machine-number'));
  });
  await pic('member-change-number', async () => { await button(m.getByTestId('machine-number'), 'Change number').click(); await see(page.getByRole('dialog')); });
  await pic('refused', async () => {
    const no = server.entryNumbers.get('sunita') ?? '1030';
    Object.assign(server.entryMachines[0], { refusedToday: 1, lastRefused: { memberNo: no, at: NOW.getTime() - 9_900_000 }, lastSeenAt: (await page.evaluate(() => Date.now())) + 5_000 });
    await again('/settings/entry');
    await expect(front).toContainText('Refused today: 1', { timeout: 15_000 });
  });
  await pic('offline', async () => {
    Object.assign(server.entryMachines[0], { lastSeenAt: NOW.getTime() - 13 * 3_600_000 });
    await again('/settings/entry');
    await expect(front).toContainText('Offline', { timeout: 15_000 });
  });
  pic.end();
});

test('film challenges', async ({ page }) => {
  const { server } = await busyGym(page);
  const st = challengeServer(server);
  const base = server.answer.bind(server);
  const TOP = ['Aditi Rao', 'Karan Malhotra', 'Sneha Kulkarni', 'Vikram Shah', 'Priya Menon', 'Rohit Bansal', 'Ananya Das', 'Farhan Ali'];
  server.answer = (fn, args) => (fn === 'owner_board'
    ? { canEdit: true, members: 24, workouts: { top: TOP.map((name, i) => ({ rank: i + 1, memberId: `app-reg-${i + 1}`, name, phone: null, value: 21 - 2 * i, hidden: false })) }, kg: { top: TOP.map((name, i) => ({ rank: i + 1, memberId: `app-reg-${i + 1}`, name, phone: null, value: 48_200 - 3_450 * i, hidden: false })) }, hiddenMembers: [] }
    : base(fn, args));
  await show(page, { ...FILM, path: '/challenges' });
  await hideBars(page);
  const pic = film(page, 'challenges');
  const m = main(page);
  const habit = m.getByTestId('ready-workout-habit');
  const again = async () => { await page.reload(); await hideBars(page); await see(page.getByRole('heading', { level: 1 }).first(), { timeout: 15_000 }); };
  const form = page.getByRole('dialog').first();
  await pic('page-ready-cards', () => see(habit));
  await pic('ready-change', async () => { await button(habit, 'Change: Workout habit').click(); await see(form); });
  await pic('new-empty', async () => { await again(); await button(m, 'New challenge').first().click(); await see(form); });
  await pic('new-what-counts', () => button(form, 'Visits').click());
  await pic('new-filled', async () => {
    await button(form, 'Workouts').click();
    await form.getByLabel('Name').fill('January challenge');
    await form.getByLabel(/^Goal/).fill('12');
    await form.getByLabel('How many days').fill('30');
    await form.getByLabel('Free days for each member who reaches the goal').fill('7');
    await at(form.getByLabel('Name'));
  });
  await pic('new-filled-end', () => at(form.getByLabel('Free days for each member who reaches the goal')));
  await pic('ready-on', async () => { await again(); await button(habit, 'Turn on: Workout habit').click(); await expect(habit).toContainText('This challenge is on.', { timeout: 15_000 }); });
  st.list.splice(0, st.list.length, challenge('c-run', 'January challenge', -8, 22, { entrants: 14, hitters: [] }));
  await pic('running', async () => { await again(); await at(m.getByTestId('challenge-replace')); });
  await pic('replace-form', async () => { await m.getByTestId('challenge-replace').click(); await see(form); });
  await pic('cancel-question', async () => { await again(); await button(m, 'Cancel challenge').first().click(); await see(form); });
  st.list.splice(0, st.list.length, challenge('c-dec', 'December challenge', -33, -3, {
    entrants: 11,
    hitters: [
      winner('reg-1', 'Aditi Rao', wait), winner('reg-2', 'Karan Malhotra', wait), winner('reg-3', 'Sneha Kulkarni', wait),
      winner('reg-5', 'Priya Menon', { state: 'by_hand', reason: 'no_plan', days: 7, newEnd: null, can: 'no_plan', waits: false }),
    ],
  }));
  await pic('check-winners', async () => { await again(); await see(m.getByTestId('check-winners')); await page.evaluate(() => window.scrollTo(0, 0)); });
  await pic('winner-given', async () => { await button(m, 'Give 7 free days: Aditi Rao').click(); await page.waitForTimeout(1_200); });
  page.on('dialog', (d) => void d.accept());
  await pic('winner-skip', async () => { await page.waitForTimeout(5_500); await m.getByTestId('prize-skip').first().click(); await page.waitForTimeout(900); });
  await pic('mark-as-given', async () => { await page.keyboard.press('Escape'); await page.waitForTimeout(5_500); await at(m.getByTestId('prize-mark-given')); });
  await pic('marked-as-given', async () => { await m.getByTestId('prize-mark-given').click(); await page.waitForTimeout(900); });
  st.list.splice(0, st.list.length);
  await pic('leaderboard', async () => { await again(); await at(m.getByText(/^Leaderboard/).first(), 'start'); });
  await pic('leaderboard-hide', () => at(button(m, /^Hide Aditi Rao|Aditi Rao/).first()));
  pic.end();
});

test('film gymfeed', async ({ page }) => {
  const { server } = await busyGym(page);
  feedServer(server, { posts: 0, reports: 'none', sharing: 0 });
  await show(page, { ...FILM, path: '/feed' });
  await hideBars(page);
  const pic = film(page, 'gymfeed');
  const m = main(page);
  const part = (id) => m.getByTestId(id);
  const again = async () => { await page.reload(); await hideBars(page); await see(part('feed-sharing'), { timeout: 15_000 }); };
  const dialog = page.getByRole('dialog').first();
  await pic('no-posts', async () => { await see(part('feed-copy')); await at(part('feed-copy')); });
  const st = feedServer(server, { reports: 'none' });
  const reported = feedServer({ answer: () => null, anyone: () => ({ role: 'owner', name: '' }) }).reports;
  await pic('list', async () => { await again(); await see(part('feed-posts')); await page.evaluate(() => window.scrollTo(0, 0)); });
  await pic('three-dots', async () => { await part('post-menu').first().click(); await see(page.getByTestId('menu-remove')); });
  await pic('remove-question', async () => { await page.getByTestId('menu-remove').click(); await see(page.getByTestId('feed-yes')); });
  await pic('removed', async () => { await page.getByTestId('feed-yes').click(); await expect(dialog).toHaveCount(0); });
  await pic('removed-list', async () => { await page.waitForTimeout(5_500); await at(part('feed-removed')); });
  await pic('put-back', async () => { await part('post-back').first().click(); await page.waitForTimeout(700); });
  st.reports = [reported[0]];
  await pic('report', async () => { await again(); await see(part('feed-reports')); });
  await pic('report-kept', () => part('report-keep').first().click());
  await pic('stop-question', async () => { await again(); await part('post-menu').first().click(); await page.getByTestId('menu-stop').click(); await dialog.getByRole('textbox').fill('Rude words, two times'); });
  await pic('stopped-members', async () => { await page.getByTestId('feed-yes').click(); await expect(dialog).toHaveCount(0); await page.waitForTimeout(5_500); await at(part('feed-stopped')); });
  await pic('turn-off-question', async () => { await page.evaluate(() => window.scrollTo(0, 0)); await part('feed-switch').click(); await see(page.getByTestId('feed-yes')); });
  pic.end();
});

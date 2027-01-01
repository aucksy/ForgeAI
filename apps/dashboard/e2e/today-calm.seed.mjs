// F658 (R-1415, openspec calm-today): the made-up gyms behind the pictures and the tests of the Today page. Nobody here
// is real. Saturday 17 Oct 2026, 10:00. The gym's server is the fake one (support.mjs).
import { NOW, Refusal, TODAY, addPlan, openApp, plusDays, see, startOnlineGym } from './support.mjs';

const HOUR = 3_600_000;
export const day = (n) => plusDays(TODAY, n);
/** The days from `from` to `to` (both days ago as minus numbers), counted back from `to` in steps. */
export const every = (from, to, step) => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => to - i * step);

export function put(server, k, id, d) {
  server.version += 1;
  server.records.set(`${k}:${id}`, { k, id, x: false, ver: server.version, d: { gymId: server.gym.gymId, ...d, id } });
}

const mobile = (n) => `+9198290${String(20000 + n)}`;

/** One member with one plan. `came`: days ago as minus numbers. `due`: rupees not paid. */
export function person(server, n, { id, name, starts = -90, ends = 200, came = [], due = 0, dueOn = null, birthday = false, paidToday = 0 }) {
  const at = NOW.getTime() - 40 * HOUR;
  put(server, 'member', id, {
    fullName: name, phone: mobile(n), email: null, gender: null, dateOfBirth: birthday ? `1996-${TODAY.slice(5)}` : null, address: null, emergencyName: null, emergencyPhone: null,
    joinedOn: day(starts), photoUri: null, notes: null, batch: null, archived: false, appUserId: `app-${id}`, createdAt: at, updatedAt: at,
  });
  const plan = server.rows('plan')[0];
  put(server, 'membership', `ms-${id}`, {
    memberId: id, planId: plan.id, planName: plan.name, priceP: 600_000, joiningFeeP: 0, listPriceP: 600_000, startsOn: day(starts), endsOn: day(ends), cancelled: false, notes: null, soldBy: null,
    ...(dueOn ? { dueOn } : {}), createdAt: Date.parse(`${day(starts)}T10:00:00+05:30`), updatedAt: at,
  });
  const pay = (key, amount, on) => put(server, 'payment', `pay-${id}-${key}`, {
    memberId: id, membershipId: `ms-${id}`, amountP: amount * 100, method: 'upi', paidOn: on, receiptNo: `2026-27/${String(1000 + n * 2 + (key === 'b' ? 1 : 0))}`, reference: null, note: null,
    voided: false, voidReason: null, collectedBy: null, createdAt: Date.parse(`${on}T09:30:00+05:30`),
  });
  if (6000 - due - paidToday > 0) pay('a', 6000 - due - paidToday, day(starts));
  if (paidToday > 0) pay('b', paidToday, TODAY);
  for (const v of came) {
    put(server, 'visit', `${id}:${day(v)}`, { memberId: id, visitedOn: day(v), checkedInAt: Date.parse(`${day(v)}T07:${String(10 + (n % 45)).padStart(2, '0')}:00+05:30`), source: 'desk' });
  }
}

const REGULARS = [
  'Aditi Rao', 'Karan Malhotra', 'Sneha Kulkarni', 'Vikram Shah', 'Priya Menon', 'Rohit Bansal', 'Ananya Das', 'Farhan Ali', 'Ritika Jain', 'Manish Gupta',
  'Tara Pillai', 'Deepak Yadav', 'Ishita Bose', 'Nikhil Joshi', 'Simran Kaur', 'Amit Saxena', 'Lakshmi Iyer', 'Harsh Vora', 'Zoya Khan', 'Gaurav Tiwari',
];
const LESS_OFTEN = ['Neeraj Chopra Jr', 'Alka Mathur', 'Suresh Babu', 'Jaya Reddy', 'Varun Sethi'];

/** Everybody comes as usual and has paid: nothing waits. */
function regulars(server) {
  REGULARS.forEach((name, i) => person(server, i + 1, { id: `reg-${i + 1}`, name, starts: -120, ends: 100 + i, came: every(-80, i % 3 === 0 ? 0 : -1, 1 + (i % 3)) }));
  LESS_OFTEN.forEach((name, i) => person(server, i + 41, { id: `less-${i + 1}`, name, starts: -120, ends: 130 + i, came: every(-80, -2 - i, 6 + (i % 2)) }));
}

/** The members who stopped coming, each by their own habit. */
function stopped(server) {
  person(server, 51, { id: 'meera', name: 'Meera Nair', came: every(-80, -8, 2) });
  person(server, 52, { id: 'arjun', name: 'Arjun Reddy', came: every(-80, -7, 1) });
  person(server, 53, { id: 'sahil', name: 'Sahil Kapoor', came: every(-80, -12, 2) });
  person(server, 54, { id: 'pooja', name: 'Pooja Verma', came: every(-80, -19, 7) });
  person(server, 55, { id: 'kavita', name: 'Kavita Singh', came: every(-80, -37, 3) });
  person(server, 56, { id: 'nisha', name: 'Nisha Gill', starts: -20, came: [-16] });
  person(server, 57, { id: 'dev', name: 'Dev Mehta', starts: -12, came: [] });
}

function moneyAndPlans(server) {
  person(server, 61, { id: 'ravi', name: 'Ravi Kumar', starts: -89, ends: 0, came: every(-60, -1, 2) });
  person(server, 62, { id: 'asha', name: 'Asha Verma', starts: -87, ends: 2, came: every(-60, -1, 2) });
  person(server, 63, { id: 'imran', name: 'Imran Sheikh', starts: -84, ends: 5, came: every(-60, -2, 3) });
  person(server, 64, { id: 'sunita', name: 'Sunita Patil', starts: -93, ends: -3, came: every(-60, 0, 3) });
  person(server, 65, { id: 'mohit', name: 'Mohit Arora', starts: -96, ends: -6, came: every(-60, -7, 2) });
  person(server, 66, { id: 'geeta', name: 'Geeta Rawat', due: 1500, dueOn: TODAY, came: every(-60, -1, 2) });
  person(server, 67, { id: 'yash', name: 'Yash Thakur', due: 2000, dueOn: TODAY, came: every(-60, -2, 2) });
  person(server, 68, { id: 'rahul', name: 'Rahul Nanda', due: 3000, came: every(-60, 0, 2) });
  person(server, 69, { id: 'divya', name: 'Divya Shetty', starts: 0, paidToday: 4500, due: 1500, dueOn: day(10), came: [0] });
  person(server, 70, { id: 'bina', name: 'Bina George', birthday: true, came: every(-60, -1, 2) });
}

function enquiries(server) {
  const t = NOW.getTime();
  const plan = server.rows('plan')[0];
  put(server, 'enquiry', 'enq-1', { name: 'Tarun Sood', phone: mobile(81), interest: '3 months, evening batch', followUpOn: TODAY, status: 'open', memberId: null, source: null, createdAt: t - 50 * HOUR, updatedAt: t - 50 * HOUR });
  put(server, 'enquiry', 'enq-2', { name: 'Mitali Sen', phone: mobile(82), interest: 'Yearly plan', followUpOn: day(-1), status: 'open', memberId: null, source: null, createdAt: t - 70 * HOUR, updatedAt: t - 70 * HOUR });
  put(server, 'enquiry', 'join-neha', {
    name: 'Neha Singh', phone: mobile(83), interest: 'Joined online', followUpOn: TODAY, status: 'open', memberId: null, source: null, createdAt: t - HOUR / 3, updatedAt: t - HOUR / 3,
    selfJoin: {
      v: 1, name: 'Neha Singh', gender: 'female', planId: plan.id, planName: plan.name, durationUnit: 'month', durationCount: 3, priceP: 600_000, joiningFeeP: 0, totalP: 600_000, startsOn: TODAY,
      pay: 'desk', paid: false, phoneChecked: true, lang: 'en', consents: { adultAt: t - HOUR / 3, healthAt: t - HOUR / 3, wording: '2026-11-14' }, at: t - HOUR / 3,
    },
  });
  put(server, 'enquiry', 'ask-om', {
    name: 'Om Prakash', phone: mobile(84), interest: 'Says they are a member. Their number is not on your list.', followUpOn: TODAY, status: 'open', memberId: null, source: null, createdAt: t - HOUR, updatedAt: t - HOUR,
    deskAsk: { at: t - HOUR, appMember: 'app-om', name: 'Om Prakash', oldRecord: null },
  });
}

/** The lists the page asks the server for: members' plan requests, numbers to confirm, and the AI wallet. */
function lists(server, { busy, number }) {
  const base = server.answer.bind(server);
  const asked = NOW.getTime() - HOUR;
  const request = (id, rosterId, memberName, o) => ({ id, kind: 'renew', from: null, to: null, planId: server.rows('plan')[0].id, planName: server.rows('plan')[0].name, status: 'pending', createdAt: asked, decidedAt: null, rosterId, memberName, decidedBy: null, membershipId: null, startsOn: null, endsOn: null, ...o });
  const requests = busy ? [request('req-1', 'reg-5', 'Priya Menon', { kind: 'freeze', from: day(3), to: day(9), planId: null, planName: null }), request('req-2', 'asha', 'Asha Verma', {})] : [];
  const links = busy && number ? [{ id: 'link-1', rosterId: 'reg-9', phone: mobile(9), status: 'pending', memberName: 'Ritika Jain', appName: 'Ritika', createdAt: asked, decidedAt: null, decidedBy: null }] : [];
  const decide = (list, id, more) => {
    const r = list.find((x) => x.id === id);
    if (!r) throw new Refusal('GONE');
    return Object.assign(r, { decidedAt: NOW.getTime() + 60_000, decidedBy: 'Ramesh Sharma' }, more);
  };
  server.answer = (fn, args) => {
    if (fn === 'owner_plan_requests') return requests.map((r) => ({ ...r }));
    if (fn === 'owner_decide_plan_request') {
      const sold = server.records.get(`membership:${args.p_membership}`)?.d;
      return { ...decide(requests, args.p_request, { status: args.p_decision, membershipId: args.p_membership ?? null, startsOn: sold?.startsOn ?? null, endsOn: sold?.endsOn ?? null }) };
    }
    // A gym with no messages and no questions: the real server says 0, not nothing.
    if (fn === 'owner_talk_count') return { ok: true, waiting: 0 };
    if (fn === 'owner_question_count') return { ok: true, open: 0 };
    if (fn === 'owner_phone_links') return links.map((r) => ({ ...r }));
    if (fn === 'owner_decide_phone_link') {
      decide(links, args.p_link, { status: args.p_decision });
      return { ok: true };
    }
    if (fn !== 'owner_ai_wallet') return base(fn, args);
    server.anyone(args.p_key);
    return { ok: true, balance: 84, free_left: 34, monthly_free: 100, plan: 'pro', billing: 'yearly', trial: false, month: '2026-10', low_at: 5, packs: [{ credits: 50, inr: 149 }], recent: [] };
  };
}

/** The page in this size and look, loaded new. */
export async function show(page, { width, height, theme, lang = 'en', path = '/' }) {
  await page.setViewportSize({ width, height });
  await page.evaluate(([t, l, h]) => {
    localStorage.setItem('forgeai.theme.v1', t);
    localStorage.setItem('forgeai.lang.v1', l);
    window.location.hash = h;
  }, [theme, lang, path]);
  await page.reload();
  await see(page.getByRole('heading', { level: 1 }).first(), { timeout: 15_000 });
}

/** Nobody waits today: Neha asked for a day in 20 days, so her request comes back then. */
function laterJoin(server) {
  enquiries(server);
  for (const id of ['enq-1', 'enq-2', 'ask-om']) server.records.delete(`enquiry:${id}`);
  const neha = server.records.get('enquiry:join-neha').d;
  put(server, 'enquiry', 'join-neha', { ...neha, followUpOn: day(20) });
}

/** kind: 'busy' | 'quiet' | 'ending' (a quiet day, and one plan ends in 5 days) | 'later' | 'new' | 'no-visits' | 'began' (check-ins since 6 days) | 'few' (2 of 14 are checked in). `number`: a number typed at the poster waits too. Gives back the fake server. */
export async function calmGym(page, kind, { number = true, gym } = {}) {
  await page.setViewportSize({ width: 390, height: 844 });
  const server = await openApp(page);
  await startOnlineGym(page, gym);
  if (kind === 'new') return server;
  await addPlan(page, { name: '3 Months', price: '6000', months: '3' });
  for (let i = 0; i < 60 && server.rows('plan').length === 0; i += 1) await page.waitForTimeout(250);
  lists(server, { busy: kind === 'busy', number });
  if (kind === 'no-visits') {
    REGULARS.slice(0, 12).forEach((name, i) => person(server, i + 1, { id: `reg-${i + 1}`, name, starts: -60, ends: 60 + i }));
    return server;
  }
  if (kind === 'began') {
    // The register began 6 days ago; 12 members came, and 2 of last year did not come yet.
    REGULARS.slice(0, 14).forEach((name, i) => person(server, i + 1, { id: `reg-${i + 1}`, name, starts: -120, ends: 60 + i, came: i < 12 ? every(-6, -1, 1 + (i % 2)) : [] }));
    return server;
  }
  if (kind === 'few') {
    // 14 members, and only 2 of them are checked in.
    REGULARS.slice(0, 14).forEach((name, i) => person(server, i + 1, { id: `reg-${i + 1}`, name, starts: -120, ends: 60 + i, came: i < 2 ? every(-80, -1, 2) : [] }));
    return server;
  }
  regulars(server);
  if (kind === 'ending') person(server, 61, { id: 'imran', name: 'Imran Sheikh', starts: -85, ends: 5, came: every(-80, -1, 2) });
  if (kind === 'later') laterJoin(server);
  if (kind === 'busy') {
    stopped(server);
    moneyAndPlans(server);
    enquiries(server);
  }
  return server;
}

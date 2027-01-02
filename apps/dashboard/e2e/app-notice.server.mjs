// F687 (R-1438, openspec app-first-messages, task 4.1): a pretend gym server that knows ready messages in the MettleUp app
// (supabase 0242: desk_notice_look, desk_notice_send, desk_notice_marks). It answers only what 0242 answers and refuses what
// 0242 refuses. It does NOT know the phone's own reminder of today: the panel must leave those people out by itself.
// Everybody here is made up. The plain server of support.mjs stays without these calls: that is the server of before.
import { NOW, Refusal, TODAY } from './support.mjs';
import { calmGym, day, person } from './today-calm.seed.mjs';

const TITLES = {
  fees: ['Your gym fee is due', 'आपकी जिम फ़ीस बाक़ी है'],
  ending: ['Time to renew your gym plan', 'जिम प्लान रिन्यू करने का समय'],
  ended: ['Your plan has ended', 'आपका प्लान ख़त्म हो गया है'],
  birthday: ['Happy birthday!', 'जन्मदिन की शुभकामनाएँ!'],
  welcome: ['Welcome to the gym!', 'जिम में आपका स्वागत है!'],
  away: ['We miss you at the gym', 'जिम में आपकी कमी महसूस हो रही है'],
  anniversary: ['Thank you for training with us', 'हमारे साथ ट्रेनिंग के लिए शुक्रिया'],
};
const MONTHS = [['Jan', 'जनवरी'], ['Feb', 'फ़रवरी'], ['Mar', 'मार्च'], ['Apr', 'अप्रैल'], ['May', 'मई'], ['Jun', 'जून'], ['Jul', 'जुलाई'], ['Aug', 'अगस्त'], ['Sep', 'सितंबर'], ['Oct', 'अक्टूबर'], ['Nov', 'नवंबर'], ['Dec', 'दिसंबर']];
const inr = (p) => `₹${(p / 100).toLocaleString('en-IN')}`;
const dayWords = (d, hi) => `${Number(d.slice(8))} ${MONTHS[Number(d.slice(5, 7)) - 1][hi ? 1 : 0]}`;

/** The words of design D6 for one person in one language. */
function wordsOf(kind, hi, f, today) {
  const n = f.name.split(' ')[0];
  const ends = f.lastDay === today ? (hi ? 'आज' : 'today') : hi ? `${dayWords(f.lastDay, true)} को` : `on ${dayWords(f.lastDay, false)}`;
  const by = f.laterDay ?? today;
  switch (kind) {
    case 'fees':
      if (f.dueP > 0) return hi ? `नमस्ते ${n} जी, आपकी ${inr(f.dueP)} फ़ीस बाक़ी है। कृपया डेस्क पर जमा करें। अगर जमा कर दी है, तो धन्यवाद।` : `Hi ${n}, ${inr(f.dueP)} of your fees is due. Please pay at the front desk. If you have already paid, thank you.`;
      return hi ? `नमस्ते ${n} जी, कृपया अपनी ${inr(f.laterP)} फ़ीस ${dayWords(by, true)} तक जमा करें।` : `Hi ${n}, please pay ${inr(f.laterP)} of your fees by ${dayWords(by, false)}.`;
    case 'ending':
      return hi ? `नमस्ते ${n} जी, आपका प्लान ${ends} ख़त्म हो रहा है। बिना ब्रेक ट्रेनिंग जारी रखने के लिए डेस्क पर रिन्यू करें।` : `Hi ${n}, your plan ends ${ends}. Renew at the front desk to keep training without a break.`;
    case 'ended':
      return hi ? `नमस्ते ${n} जी, आपका प्लान ${dayWords(f.lastDay, true)} को ख़त्म हो गया। जिम में आपकी कमी महसूस हो रही है। कभी भी रिन्यू करके वापस आइए।` : `Hi ${n}, your plan ended on ${dayWords(f.lastDay, false)}. We miss you at the gym. Renew and come back any day.`;
    case 'birthday':
      return hi ? `जन्मदिन की बहुत-बहुत शुभकामनाएँ, ${n} जी! आपका साल शानदार रहे।` : `Happy birthday, ${n}! Wishing you a great year and great workouts.`;
    case 'welcome':
      return hi ? `नमस्ते ${n} जी, Shakti Gym में आपका स्वागत है! जिम में मिलते हैं।` : `Hi ${n}, welcome to Shakti Gym! See you at the gym.`;
    case 'away':
      return hi ? `नमस्ते ${n} जी, आप कुछ दिनों से जिम नहीं आए। सब ठीक है? जल्द मिलते हैं।` : `Hi ${n}, we haven’t seen you at the gym for some time. All well? See you soon.`;
    default:
      return hi ? `नमस्ते ${n} जी, हमारे साथ ट्रेनिंग के लिए शुक्रिया!` : `Hi ${n}, thank you for training with us!`;
  }
}

/** What the gym's records say about each member: the sum that is due, an agreed later day, and the last day of the plan. */
function factsOf(server, today) {
  const paid = new Map();
  for (const p of server.rows('payment')) if (!p.voided) paid.set(p.membershipId, (paid.get(p.membershipId) ?? 0) + p.amountP);
  const facts = new Map(server.rows('member').map((m) => [m.id, { name: m.fullName, archived: m.archived, born: m.dateOfBirth, dueP: 0, laterP: 0, laterDay: null, lastDay: null }]));
  for (const s of server.rows('membership')) {
    const f = facts.get(s.memberId);
    if (!f || s.cancelled) continue;
    if (!f.lastDay || s.endsOn > f.lastDay) f.lastDay = s.endsOn;
    const open = s.priceP + s.joiningFeeP - (paid.get(s.id) ?? 0);
    if (open <= 0) continue;
    if (s.dueOn && s.dueOn > today) {
      f.laterP += open;
      if (!f.laterDay || s.dueOn < f.laterDay) f.laterDay = s.dueOn;
    } else f.dueP += open;
  }
  return facts;
}

/**
 * Teach this pretend server the three calls. What a test may change while it runs (`st`):
 *  reach   member id -> 'no_app' | 'no_popup' | 'not_seen'; everybody else has the app with pop-ups
 *  got     member id -> how many messages of the gym reached this person today before this test
 *  before  how many of these messages the gym sent today before this test (the safety stop is 300)
 *  today   the server's own India day
 *  trainers  staff ids with a line in gym_trainers
 * What a test reads: `looks` and `calls` (the arguments of every look and send), `sends` (the messages that really exist).
 */
export function installNotices(server) {
  const st = { reach: {}, got: {}, before: 0, today: TODAY, trainers: new Set(), looks: [], calls: [], sends: [] };
  const answers = new Map();
  const base = server.answer.bind(server);
  const live = () => st.sends.filter((s) => !s.row.withdrawn);

  const stateOf = (f, id, kind, one) => {
    if (!f) return { state: 'gone' };
    if (kind === 'fees') {
      if (f.dueP <= 0 && !f.laterDay) return { state: 'paid' };
      if (f.dueP <= 0 && !one) return { state: 'later', payBy: f.laterDay };
    }
    if (kind === 'ending' || kind === 'ended') {
      if (f.lastDay && f.lastDay > (kind === 'ending' ? day(15) : st.today)) return { state: 'renewed' };
      if (!f.lastDay || (kind === 'ending' ? f.lastDay < st.today : f.lastDay === st.today)) return { state: 'not_now' };
    }
    if (kind === 'birthday' && f.born?.slice(5) !== st.today.slice(5)) return { state: 'not_now' };
    if (live().some((s) => s.kind === kind && s.people.includes(id))) return { state: 'told' };
    if (f.archived) return { state: 'archived' };
    return { state: st.reach[id] ?? 'app' };
  };

  const who = (args) => {
    const me = server.anyone(args.p_key);
    if (st.trainers.has(me.staffId)) throw new Refusal('NOT_ALLOWED');
    const ids = args.p_people;
    if (!TITLES[args.p_kind] || !['en', 'hi', 'both'].includes(args.p_lang) || !Array.isArray(ids) || ids.length < 1 || ids.length > 1_000) throw new Refusal('INVALID');
    const facts = factsOf(server, st.today);
    const people = ids.map((id) => {
      const f = facts.get(id);
      const s = stateOf(f, id, args.p_kind, ids.length === 1);
      if (s.state !== 'app') return { id, body: null, payBy: null, got: null, ...s };
      const en = wordsOf(args.p_kind, false, f, st.today);
      const hi = wordsOf(args.p_kind, true, f, st.today);
      return { id, state: 'app', body: args.p_lang === 'hi' ? hi : args.p_lang === 'both' ? `${en}\n\n${hi}` : en, payBy: null, got: (st.got[id] ?? 0) + live().filter((x) => x.people.includes(id)).length };
    });
    return { me, people, title: TITLES[args.p_kind][args.p_lang === 'hi' ? 1 : 0] };
  };
  const full = () => st.before + st.sends.length >= 300;

  server.answer = (fn, args) => {
    if (fn === 'desk_notice_look') {
      st.looks.push(args);
      const { people, title } = who(args);
      return { ok: true, title, full: full(), people };
    }
    if (fn === 'desk_notice_send') {
      st.calls.push(args);
      const first = answers.get(args.p_once);
      if (first) return { ...first, again: true };
      const { me, people, title } = who(args);
      if (args.p_text !== null && (people.length !== 1 || args.p_text.trim() === '' || [...args.p_text].length > 400)) throw new Refusal('INVALID');
      if (full()) throw new Refusal('TOO_MANY');
      const to = people.filter((p) => p.state === 'app');
      let messageId = null;
      if (to.length > 0) {
        messageId = `notice-${st.sends.length + 1}`;
        const row = {
          id: messageId, kind: ['fees', 'ending', 'ended'].includes(args.p_kind) ? 'reminder' : 'announcement', title, body: 'Ask at the front desk for the details.',
          createdAt: NOW.toISOString(), recipients: to.length, seen: 0, withdrawn: false, sendAt: null, toGroup: true, quiet: false, apart: 'notice', notice: args.p_kind, byName: me.name,
        };
        server.messages.unshift(row);
        st.sends.push({ kind: args.p_kind, people: to.map((p) => p.id), words: args.p_text ?? to[0].body, title, byName: me.name, at: NOW.getTime(), row });
      }
      const answer = { ok: true, messageId, sent: to.length, notSent: people.filter((p) => p.state !== 'app').map(({ id, state, payBy }) => ({ id, state, payBy })), again: false };
      answers.set(args.p_once, answer);
      return answer;
    }
    if (fn === 'desk_notice_marks') {
      const me = server.anyone(args.p_key);
      if (st.trainers.has(me.staffId)) throw new Refusal('NOT_ALLOWED');
      const newest = new Map();
      for (const s of live()) for (const id of s.people) newest.set(id, { memberId: id, kind: s.kind, at: s.at, byName: s.byName });
      return [...newest.values()];
    }
    return base(fn, args);
  };
  return st;
}

const REMINDERS = ['plan_ends_soon', 'plan_ends_today', 'plan_ended', 'fee_due', 'birthday', 'welcome', 'offer_reward', 'offer_ending', 'offer_near', 'pt_low', 'miss_you', 'anniversary'];
/** The gym's automatic reminders: only the ones named here are on. `{ fee_due: [3] }` = three days after the pay-by day. */
export function onlyReminders(server, on) {
  server.reminderServer = true;
  const settings = Object.fromEntries(REMINDERS.map((k) => [k, k in on ? { on: true, ...(Array.isArray(on[k]) ? { days: on[k] } : {}) } : { on: false }]));
  server.autoReminders = { settings, updatedAt: NOW.toISOString(), updatedByName: 'Ramesh Sharma' };
}

/** Who uses the MettleUp app, as the gym's own list of app members has them: everybody but the ones with no app. */
export function readAppMembers(server, st) {
  server.appMembers = server.rows('member').filter((m) => st.reach[m.id] !== 'no_app').map((m) => ({
    member_id: `app-${m.id}`, roster_id: m.id, name: m.fullName, phone: m.phone, joined_at: '2026-10-01T10:00:00Z',
    last_seen: st.reach[m.id] === 'not_seen' ? '2026-10-01T10:00:00Z' : '2026-10-17T03:00:00Z', orders: 0, spent_p: 0,
  }));
}

export const NAMES = [
  'Geeta Rawat', 'Yash Thakur', 'Rahul Nanda', 'Nitin Deshmukh', 'Rekha Pillai', 'Leela Fernandes', 'Kunal Oberoi', 'Shalini Dutta', 'Prakash Naidu', 'Mina Parekh', 'Joseph Mathew', 'Hema Chauhan',
  'Omkar Jadhav', 'Seema Bhatt', 'Tarun Bisht', 'Falguni Trivedi', 'Ajay Solanki', 'Bhavna Lodha', 'Chetan Ahuja', 'Esha Grover', 'Girish Kamat', 'Indu Sabharwal', 'Kiran Wagh', 'Pallavi Hegde',
];

/** A made-up gym with these people on top of 12 members who owe nothing: [{ id, name, due, reach, got, ... as person() }]. */
export async function noticeGym(page, people, { reminders = { fee_due: [3] }, notices = true } = {}) {
  const server = await calmGym(page, 'no-visits');
  people.forEach((p, i) => person(server, 101 + i, { starts: -60, ends: 100, ...p }));
  onlyReminders(server, reminders);
  const st = notices ? installNotices(server) : { reach: {} };
  for (const p of people) {
    if (p.reach) st.reach[p.id] = p.reach;
    if (p.got) st.got[p.id] = p.got;
  }
  readAppMembers(server, st);
  return { server, st };
}

/** `app` people who get it in the app, `auto` with today's own reminder, `others` the app does not reach: all owe a fee. */
export function duesList({ app = 0, auto = 0, others = 0, got = {} }) {
  const reasons = ['no_app', 'no_popup', 'not_seen', 'no_app'];
  return Array.from({ length: app + auto + others }, (_, i) => ({
    id: `p${i + 1}`, name: NAMES[i] ?? `Member ${i + 1}`, due: 500 + 100 * (i % 30), got: got[`p${i + 1}`] ?? 0,
    ...(i >= app && i < app + auto ? { dueOn: day(-3) } : {}), ...(i >= app + auto ? { reach: reasons[(i - app - auto) % 4] } : {}),
  }));
}

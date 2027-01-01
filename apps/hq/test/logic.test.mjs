// node --test apps/hq/test  (CI: ci.yml "HQ Worker and page tests"). MettleUp HQ page words, #51.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { words } from '../../../deploy/mail/reader.js';

import {
  webPageWords,
  ringWords,
  testWords,
  backupLine, STORAGE_CHECK_ACTOR, logRows, readLogLines, roomLines, roomSystemLines, webTotalWords, whatsappLines, when,
  actionWords,
  plusLifeWords,
  ago,
  assistMonthWords,
  creditRowWords,
  checkDoneWords,
  checkReasonWords,
  checkWords,
  codeMessage,
  confirmWords,
  leadFrom,
  replySeenWords,
  replyWords,
  underpaidWords,
  overpaidWords,
  firstBranchDeleteWords,
  daysLeft,
  extendPaidUntil,
  outcomeWords,
  paymentWords,
  errorWords,
  feedPhotoSrc,
  feedReportWords,
  feedSure,
  timeLeft,
  flags,
  gymByCode,
  needsLook,
  CALL_CHECK,
  callMatches,
  answerLink,
  callRequest,
  mailOf,
  needsLines,
  needsRose,
  needsTotal,
  newGymsToCheck,
  titleWithCount,
  newPinLine,
  newPinLines,
  pinWhen,
  recordCells,
  ownerBackWords,
  presentOwnersLine,
  removedOwnerLine,
  rupees,
  rupeesExact,
} from '../public/logic.js';

const NOW = Date.parse('2026-10-23T09:00:00Z');
const day = (n) => new Date(NOW - n * 864e5).toISOString();
const gym = (extra = {}) => ({ status: 'active', staff: 2, createdAt: day(60), lastDeskActivity: day(1), failedSignins24h: 0, deleteRequest: null, supportUntil: null, aiLimit: 20, aiToday: 0, ...extra });

test('money in rupees with Indian grouping, from paise', () => {
  assert.equal(rupees(12345600), '₹1,23,456');
  assert.equal(rupees(0), '₹0');
  assert.equal(rupees(null), '₹0');
  assert.equal(rupeesExact(0.4), '₹0.40');
  assert.equal(rupeesExact(1234.5), '₹1,235');
});

test('times as words', () => {
  assert.equal(ago(null, NOW), 'never');
  assert.equal(ago(new Date(NOW - 30_000).toISOString(), NOW), 'just now');
  assert.equal(ago(new Date(NOW - 5 * 60_000).toISOString(), NOW), '5 min ago');
  assert.equal(ago(day(1), NOW), '1 day ago');
  assert.equal(ago(day(9), NOW), '9 days ago');
});

test('the flags on a gym row, most urgent first', () => {
  assert.deepEqual(flags(gym(), NOW), []);
  const f = flags(gym({ status: 'suspended', deleteRequest: { day: 12 }, failedSignins24h: 14, aiToday: 20, lastDeskActivity: day(10) }), NOW).map((x) => x.words);
  assert.deepEqual(f, ['Paused', 'Delete asked (day 12 of 30)', 'Many wrong sign-in codes', 'AI limit hit today', 'No desk activity for 7 days']);
  const fresh = flags(gym({ status: 'trial', createdAt: day(2), lastDeskActivity: null }), NOW).map((x) => x.words);
  assert.deepEqual(fresh, ['Not checked yet', 'New this week'], 'a gym started this week is not "no activity"');
  const open = flags(gym({ supportUntil: new Date(NOW + 30 * 60_000).toISOString() }), NOW);
  assert.match(open[0].words, /^Support access open until \d\d:\d\d$/);
  assert.deepEqual(flags(gym({ supportUntil: day(1) }), NOW), [], 'a closed window is not shown');
  assert.deepEqual(flags(gym({ aiLimit: 0, aiToday: 0 }), NOW), [], 'AI switched off is not "limit hit"');
});

test('need a look: warnings and unchecked gyms, not just "new this week"', () => {
  assert.equal(needsLook([gym(), gym({ createdAt: day(2), lastDeskActivity: day(0) }), gym({ status: 'trial' }), gym({ failedSignins24h: 50 })], NOW), 2);
});

test('a demo or browser-only gym (nobody signs in) is labelled, not chased', () => {
  const demo = gym({ staff: 0, status: 'trial', lastDeskActivity: null });
  assert.deepEqual(flags(demo, NOW).map((f) => f.words), ['Demo or browser-only (nobody signs in)']);
  assert.equal(needsLook([demo], NOW), 0);
  // ... but a paused one still says so first.
  assert.deepEqual(flags({ ...demo, status: 'suspended' }, NOW).map((f) => f.words), ['Paused', 'Demo or browser-only (nobody signs in)']);
});

test('every refusal has plain words; an unknown one has a safe sentence', () => {
  for (const code of ['FRESH', 'NEED_REASON', 'CONFIRM_CALL', 'WRONG_CODE', 'NOT_CALLED', 'NOT_REMINDED', 'NO_ACCESS', 'SUSPENDED', 'OFFLINE',
    'TRIAL_PAST', 'TRIAL_CAP', 'NEED_DATE', 'BAD_DATE', 'NOT_READY']) {
    assert.notEqual(errorWords(code), errorWords('SOMETHING_ELSE'), `${code} has its own words`);
    assert.ok(!/[A-Z]{2,}_/.test(errorWords(code)), `${code} words must not show a code`);
  }
  assert.equal(errorWords('relation does not exist'), 'Something went wrong. Try again, or tell Claude.');
  // R-1254: this note stays for tax after the gym is deleted, so HQ asks for no names in it.
  assert.match(readFileSync(new URL('../public/app.js', import.meta.url), 'utf8'), /field\('Note', why, 'Written in the log\. No names, please\.'\),\s*action\('Add AI credits'/);
  assert.equal(actionWords('support_view'), 'Looked at a gym’s records (support access)');
  assert.equal(actionWords('remove_robot_gyms'), 'Deleted fake gyms made by our test robots');
  assert.equal(actionWords('something_new'), 'something_new');
  assert.equal(actionWords('lead_status_not_saved'), 'Not saved: Changed a lead status'); // R-1249
});

test('every action the server logs has words on the Log page', () => {
  const sql = ['0026_hq_audit_and_counts.sql', '0027_hq_actions.sql', '0028_hq_breakglass_and_logs.sql', '0030_plans_and_trials.sql', '0193_known_devices.sql']
    .map((f) => readFileSync(new URL(`../../../supabase/migrations/${f}`, import.meta.url), 'utf8'))
    .join('\n');
  const worker = readFileSync(new URL('../../../deploy/hq/api.js', import.meta.url), 'utf8') + readFileSync(new URL('../../../deploy/hq/worker.js', import.meta.url), 'utf8');
  const names = new Set();
  // ('delete_request_' || p_step is one name per step: added below.)
  for (const m of sql.matchAll(/_hq_log\([^,]+,\s*'([a-z_]*[a-z])'(?!\s*\|\|)/g)) names.add(m[1]);
  for (const m of worker.matchAll(/(?:log\(|loggedChange\(|secondLine\(|p_action: )'([a-z_]+)'/g)) names.add(m[1]);
  for (const step of ['called', 'reminded', 'cancel', 'member_done']) names.add(`delete_request_${step}`);
  assert.ok(names.size >= 25, `found ${names.size}`);
  for (const n of names) assert.notEqual(actionWords(n), n, `no words for ${n}`);
});

test('the read-only support view shows a few plain cells per record', () => {
  assert.deepEqual(recordCells('payment', { id: 'p1', d: { receiptNo: 'R-12', amountP: 150000, paidOn: '2026-10-01', voided: false } }),
    [['Receipt', 'R-12'], ['Amount', '₹1,500'], ['Paid on', '2026-10-01'], ['Cancelled', '']]);
  assert.deepEqual(recordCells('staff', { name: 'Ravi', phone: '9800000000', role: 'staff' }), [['Name', 'Ravi'], ['Mobile', '9800000000'], ['Role', 'Front desk']]);
  assert.deepEqual(recordCells('nothing', {}), []);
});

test('the sign-in code message and small helpers', () => {
  assert.match(codeMessage('Iron Gym', '123456'), /Iron Gym: 123456\. Do not share it with anyone\.\n.*30 minutes\. If it stops working, reply to this message and we will send a new one\.\n\nhttps:\/\/app\.mettleup\.fit$/);
  assert.equal(gymByCode([{ joinCode: 'ABC123', name: 'A' }], 'ABC123').name, 'A');
  assert.equal(gymByCode([], 'ABC123'), null);
  assert.equal(daysLeft({ day: 4 }), 26);
  assert.equal(daysLeft({ day: 31 }), -1);
});

test('the page loads nothing from outside and writes no HTML from data', () => {
  const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  assert.doesNotMatch(app, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(|new Function/);
  assert.doesNotMatch(html, /https?:\/\//);
  assert.doesNotMatch(html, /style="|onclick=/);
  assert.doesNotMatch(app, /localStorage|sessionStorage|indexedDB/, 'HQ keeps nothing in the browser');
});

test('test and demo gyms are told apart from real ones by their mark, never by name or number (R-653)', async () => {
  const { testKind } = await import('../public/logic.js');
  // The mark is set by the server when a test or the demo button makes the gym (0120).
  assert.equal(testKind({ name: 'My Gym', isTest: true, staff: 1 }), 'test');
  assert.equal(testKind({ name: 'Iron Temple Fitness', isDemo: true, staff: 0 }), 'demo');
  assert.equal(testKind({ name: 'Anything', isTest: true, isDemo: true }), 'test');
  // Real gyms whose NAME or owner NUMBER only looks like a test gym stay visible (C-01).
  assert.equal(testKind({ name: 'QA Fitness', staff: 1 }), '');
  assert.equal(testKind({ name: 'QA Check-in Gym', ownerPhone: '9876500001', staff: 1 }), '');
  assert.equal(testKind({ name: 'T5 Fitness', staff: 0 }), '');
  assert.equal(testKind({ name: 'MettleUp Test Gym', staff: 0 }), '');
  assert.equal(testKind({ name: 'My Gym', ownerPhone: '9876500042', staff: 1 }), '');
  assert.equal(testKind({ name: 'Iron Temple Fitness', staff: 0 }), '');
  assert.equal(testKind({ name: "RAM'S FITNESS CLUB IMPACT", staff: 0 }), '');
});

test('HQ never recognises a test gym by a name or number pattern (R-653 guard)', () => {
  const src = readFileSync(new URL('../public/logic.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /TEST_NAME|DEMO_NAME|\^\(QA |98765000/, 'test and demo gyms are known by the server mark only');
});

// ------------------------------------------------------------------ free trial and plan (0030, R-97)
const L = await import('../public/logic.js');
const T0 = Date.parse('2026-10-24T06:00:00Z'); // 11:30 India time
const trialGym = (extra = {}) => ({
  ...gym(), name: 'Iron', joinCode: 'IRON01', ownerName: 'Ravi Kumar', ownerPhone: '9829012345', membersRegister: 120, membersApp: 40,
  trialStartsAt: '2026-10-24T05:00:00Z', trialEndsAt: '2027-01-24T05:00:00Z', trialCapAt: '2027-04-24T05:00:00Z', plan: null, billing: null, paidUntil: null, ...extra,
});

test('free trial: days left on the India calendar, the last day, and after the end', () => {
  assert.equal(L.trialDaysLeft(trialGym(), T0), 92);
  assert.equal(L.trialWords(trialGym(), T0), 'Free trial: 92 days left');
  assert.equal(L.trialWords(trialGym({ trialEndsAt: '2026-10-25T05:00:00Z' }), T0), 'Free trial: 1 day left');
  // Ends at 23:00 India time today: still the last day.
  assert.equal(L.trialWords(trialGym({ trialEndsAt: '2026-10-24T17:30:00Z' }), T0), 'Free trial: last day');
  // Ended at 09:00 India time today.
  assert.equal(L.trialWords(trialGym({ trialEndsAt: '2026-10-24T03:30:00Z' }), T0), 'Free trial ended today');
  assert.equal(L.trialWords(trialGym({ trialEndsAt: '2026-10-21T05:00:00Z' }), T0), 'Free trial ended 3 days ago');
  assert.equal(L.trialDaysLeft({}, T0), null);
});

test('where a gym stands, and its one badge', () => {
  assert.equal(L.billingState({ name: 'old server' }, T0), 'unknown', 'no trial keys: database without 0030');
  assert.equal(L.billingBadge({ name: 'old server' }, T0), null);
  assert.equal(L.billingState(trialGym(), T0), 'trial');
  assert.equal(L.billingBadge(trialGym(), T0).tone, 'info');
  assert.equal(L.billingBadge(trialGym({ trialEndsAt: '2026-11-01T05:00:00Z' }), T0).tone, 'warn', 'within 14 days');
  assert.deepEqual(L.billingBadge(trialGym({ trialEndsAt: '2026-10-21T05:00:00Z' }), T0), { tone: 'bad', words: 'Free trial ended 3 days ago, no plan' });
  const paying = trialGym({ plan: 'pro', billing: 'yearly', paidUntil: '2027-10-24T05:00:00Z' });
  assert.equal(L.billingState(paying, T0), 'paying');
  assert.deepEqual(L.billingBadge(paying, T0), { tone: 'good', words: 'Pro, yearly, paid until 24 Oct 2027' });
  assert.equal(L.billingState({ ...paying, paidUntil: '2026-10-01T05:00:00Z' }, T0), 'lapsed');
  assert.equal(L.billingBadge({ ...paying, paidUntil: '2026-10-01T05:00:00Z' }, T0).words, 'Pro: payment due since 1 Oct 2026');
  assert.equal(L.billingState(trialGym({ plan: 'ai', billing: 'lifetime' }), T0), 'lifetime');
  // F201: a gym still on the retired 'ai' pack is shown as Pro; the picker offers Starter and Pro only.
  assert.equal(L.planWords(trialGym({ plan: 'ai', billing: 'lifetime' })), 'Pro, lifetime');
  assert.deepEqual(L.PLAN_CHOICES.map(([v]) => v), ['', 'starter', 'pro']);
  assert.equal(L.planPickValue('ai'), 'pro');
  assert.equal(L.planPickValue('starter'), 'starter');
  assert.equal(L.planPickValue(null), '');
});

test('the gym-list filters', () => {
  const gyms = {
    trial: trialGym(),
    ending: trialGym({ trialEndsAt: '2026-11-03T05:00:00Z' }),
    ended: trialGym({ trialEndsAt: '2026-10-01T05:00:00Z' }),
    lapsed: trialGym({ plan: 'starter', billing: 'monthly', paidUntil: '2026-10-10T05:00:00Z' }),
    paying: trialGym({ plan: 'pro', billing: 'monthly', paidUntil: '2026-11-10T05:00:00Z' }),
    lifetime: trialGym({ plan: 'ai', billing: 'lifetime' }),
    paused: trialGym({ status: 'suspended' }),
    unchecked: trialGym({ status: 'trial' }),
  };
  const who = (f) => Object.entries(gyms).filter(([, g]) => L.inFilter(g, f, T0)).map(([k]) => k);
  assert.deepEqual(who('trial'), ['trial', 'ending', 'paused', 'unchecked']);
  assert.deepEqual(who('ending'), ['ending']);
  assert.deepEqual(who('ended'), ['ended', 'lapsed']);
  assert.deepEqual(who('paying'), ['paying']);
  assert.deepEqual(who('lifetime'), ['lifetime']);
  assert.deepEqual(who('paused'), ['paused']);
  assert.deepEqual(who('unchecked'), ['unchecked']);
  assert.equal(who('all').length, 8);
  assert.equal(L.filterNeedsTrial('ending'), true);
  assert.equal(L.filterNeedsTrial('paused'), false);
  // "New, not checked yet" is the gym status, never the free trial.
  assert.equal(L.STATUS_WORDS.trial, 'New, not checked yet');
  assert.ok(!/trial/i.test(Object.values(L.STATUS_WORDS).join(' ')));
});

test('search, sort and the summary across the top', () => {
  const a = trialGym({ name: 'Iron Temple', joinCode: 'IRON01', ownerName: 'Ravi', ownerPhone: '9829012345', createdAt: '2026-10-01T00:00:00Z', membersRegister: 50 });
  const b = trialGym({ name: 'Zen Fitness', joinCode: 'ZEN001', ownerName: 'Asha', ownerPhone: '9811100000', createdAt: '2026-10-20T00:00:00Z', membersRegister: 200, trialEndsAt: '2026-11-01T05:00:00Z' });
  const c = trialGym({ name: 'alpha gym', joinCode: 'ALP001', ownerName: 'Om', ownerPhone: '9822200000', createdAt: '2026-09-01T00:00:00Z', membersRegister: 5, plan: 'pro', billing: 'yearly', paidUntil: '2027-09-01T00:00:00Z' });
  assert.equal(L.matchesSearch(a, 'iron'), true);
  assert.equal(L.matchesSearch(a, 'temple ravi'), true);
  assert.equal(L.matchesSearch(a, 'zen001'), false);
  assert.equal(L.matchesSearch(b, 'zen001'), true);
  assert.equal(L.matchesSearch(a, '90123'), true, 'part of the owner mobile');
  assert.equal(L.matchesSearch(a, '98'), false, 'too few digits to mean a mobile');
  assert.equal(L.matchesSearch(a, ''), true);
  const names = (key) => L.sortGyms([a, b, c], key, T0).map((g) => g.name);
  assert.deepEqual(names('new'), ['Zen Fitness', 'Iron Temple', 'alpha gym']);
  assert.deepEqual(names('name'), ['alpha gym', 'Iron Temple', 'Zen Fitness']);
  assert.deepEqual(names('members'), ['Zen Fitness', 'Iron Temple', 'alpha gym']);
  assert.deepEqual(names('trial'), ['Zen Fitness', 'Iron Temple', 'alpha gym'], 'paying gyms last');
  const s = L.summary([a, b, c], T0);
  assert.equal(s.gyms, 3);
  assert.equal(s.members, 255);
  assert.equal(s.onTrial, 2);
  assert.equal(s.endingSoon, 1);
  assert.equal(s.paying, 1);
});

test('months are added like the database does (UTC calendar, day held at the month end)', () => {
  assert.equal(L.addMonths('2026-10-24T05:00:00.000Z', 6), '2027-04-24T05:00:00.000Z');
  assert.equal(L.addMonths('2026-08-31T10:00:00.000Z', 6), '2027-02-28T10:00:00.000Z');
  assert.equal(L.addMonths('2027-08-31T10:00:00.000Z', 6), '2028-02-29T10:00:00.000Z');
  assert.equal(L.addMonths('2026-10-31T00:00:00.000Z', 1), '2026-11-30T00:00:00.000Z');
  assert.equal(L.trialCap({ trialStartsAt: '2026-08-31T10:00:00Z' }), '2027-02-28T10:00:00.000Z');
  assert.equal(L.trialCap({ trialStartsAt: '2026-08-31T10:00:00Z', trialCapAt: '2027-02-28T10:00:00+00:00' }), '2027-02-28T10:00:00.000Z');
});

test('the extend-trial quick picks never pass the cap; the cap is offered and said in words', () => {
  const picks = L.trialPicks(trialGym(), T0);
  assert.deepEqual(picks.map((p) => p.endsAt), ['2027-02-24T05:00:00.000Z', '2027-03-24T05:00:00.000Z', '2027-04-24T05:00:00.000Z']);
  assert.equal(picks[0].label, '+1 month (to 24 Feb 2027)');
  // Ended trial: counted from today, not from the old end.
  const ended = L.trialPicks(trialGym({ trialEndsAt: '2026-10-20T05:00:00Z' }), T0);
  assert.equal(ended[0].endsAt, '2026-11-24T06:00:00.000Z');
  assert.equal(ended[ended.length - 1].label, 'Up to the most allowed (24 Apr 2027)');
  assert.ok(ended.every((p) => Date.parse(p.endsAt) <= Date.parse('2027-04-24T05:00:00Z')));
  // At the cap: nothing more to give.
  assert.deepEqual(L.trialPicks(trialGym({ trialEndsAt: '2027-04-24T05:00:00Z' }), T0), []);
  assert.match(L.capWords(trialGym()), /up to 24 Apr 2027 at most \(6 months from its start on 24 Oct 2026\)/);
  assert.equal(L.endOfIndiaDay('2027-10-24'), '2027-10-24T18:29:59.000Z');
  assert.equal(L.endOfIndiaDay('soon'), null);
});

test('Export gyms (CSV): gym-level facts only, safe for Excel', () => {
  const csv = L.gymsCsv([
    trialGym({ name: 'Iron, "The" Gym', createdAt: '2026-10-24T05:00:00Z', status: 'active' }),
    trialGym({ name: '=HYPERLINK("x")', ownerName: '+Ravi', plan: 'ai', billing: 'lifetime' }),
  ]);
  assert.equal(csv.charCodeAt(0), 0xfeff, 'Excel reads Hindi names');
  const lines = csv.slice(1).trim().split('\r\n');
  assert.equal(lines[0], 'Gym name,Gym code,Owner name,Owner mobile,Started,Status,Free trial ends,Plan,Billing,Paid until,Members in the register,Members in the app');
  assert.equal(lines[1], '"Iron, ""The"" Gym",IRON01,Ravi Kumar,9829012345,24 Oct 2026,Active (checked),24 Jan 2027,,,,120,40');
  assert.ok(lines[2].startsWith(`"'=HYPERLINK(""x"")",IRON01,'+Ravi,`), 'a formula never runs');
  assert.ok(lines[2].includes(',Pro,lifetime,for ever,'), "the retired 'ai' pack reads as Pro (F201)");
  assert.doesNotMatch(csv, /fullName|memberName|Member name/i, 'nothing about members but the two counts');
  assert.equal(L.csvName(T0), 'mettleup-gyms-2026-10-24.csv');
});

test('gym groups (0031, #41): each business with its branches, members per branch, price as information', () => {
  const groups = [
    { groupId: 'grp-1', name: 'Iron Temple', branches: [
      { gymId: 'g1', name: 'Iron Temple', joinCode: 'IRON01', receiptPrefix: null, membersRegister: 120, membersApp: 40 },
      { gymId: 'g2', name: 'Iron Temple, Vaishali', joinCode: 'IRON02', receiptPrefix: 'B2', membersRegister: 60, membersApp: 10 },
    ] },
    { groupId: 'grp-2', name: 'Solo', branches: [{ gymId: 'g9', name: 'Solo', joinCode: 'SOLO01', membersRegister: 5, membersApp: 0 }] },
  ];
  const by = L.branchOf(groups);
  assert.deepEqual(by.get('g2'), { groupId: 'grp-1', groupName: 'Iron Temple', branchNo: 2, branches: 2, receiptPrefix: 'B2' });
  assert.equal(by.get('nope'), undefined);
  // R-1313: only before the FIRST of several branches is deleted.
  assert.equal(firstBranchDeleteWords(groups, 'g1'), 'This is the first branch. After it is gone, the next branch pays the full price. Tell the owner first.');
  assert.equal(firstBranchDeleteWords(groups, 'g2'), '');
  assert.equal(firstBranchDeleteWords(groups, 'nope'), '');
  assert.equal(firstBranchDeleteWords(null, 'g1'), '');
  const cards = L.groupCards(groups, [{ gymId: 'g1', plan: 'pro' }]);
  assert.equal(cards.length, 1, 'a group of one is just a gym');
  assert.equal(cards[0].membersRegister, 180);
  assert.equal(cards[0].membersApp, 50);
  assert.equal(cards[0].branches[0].gym.plan, 'pro');
  assert.equal(cards[0].branches[1].gym, null);
  assert.equal(L.groupCards(null, []).length, 0, 'a server without 0031: no groups, no crash');
  assert.equal(L.groupPriceWords(3), '3 branches: the first at full price, the others at half, so Starter ₹1,997 or Pro ₹2,997 a month for all of them. Information only: nothing is billed here.');
  assert.equal(L.extraBranchPrice(999), 499);
  assert.equal(L.extraBranchPrice(1499), 749);
});

test("BRANCH_PRICES are the landing page's monthly prices (one source of truth: the page)", () => {
  const html = readFileSync(new URL('../../dashboard/public/home/index.html', import.meta.url), 'utf8');
  const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ');
  for (const [plan, word] of [['starter', 'Starter'], ['pro', 'Pro']]) {
    // R-324 (4 Nov 2026): each plan card has a line between its name and its price, so read the price inside the card.
    const m = new RegExp(`<h3[^>]*>${word}</h3>[^]*?class="pm"><b>₹([0-9,]+)</b> <span[^>]*>a month`).exec(html);
    assert.ok(m, `${word} price not found on the landing page`);
    assert.equal(Number(m[1].replace(/,/g, '')), L.BRANCH_PRICES[plan], `${word}: HQ and the landing page disagree`);
  }
});

test('the landing page carries the prices the owner picked on 30 Oct 2026 (#30 A), in English and Hindi', () => {
  // Raw HTML, so the Hindi copies (Hinglish since R-247, 31 Oct 2026) in data-hi count too.
  const html = readFileSync(new URL('../../dashboard/public/home/index.html', import.meta.url), 'utf8');
  for (const want of ['₹999', '₹9,990', '₹1,499', '₹14,990', '₹29,999',
    'first 25 gyms, and only until 31 March 2027', 'पहले 25 जिम, और सिर्फ 31 मार्च 2027 तक', 'FIRST 25', 'पहले 25',
    'each extra branch pays half', 'हर एक्स्ट्रा ब्रांच का हाफ प्राइस']) {
    assert.ok(html.includes(want), `landing page is missing "${want}"`);
  }
  // The old prices, and "Own it" (offered on the phone only, never on the website).
  // F201 (12 Nov 2026): the old third pack and its prices are gone; the AI Assistant is sold as credits.
  for (const gone of ['₹1,999', '₹19,990', '₹2,999', 'FIRST 50', 'पहले 50', 'first 50', '₹19,990 once', '₹4,990', 'Pro + AI', '₹24,990']) {
    assert.ok(!html.includes(gone), `landing page still says "${gone}"`);
  }
});

// R-1194: "Ask MettleUp to call me".
test('an ask for a call is the first line, red, counted, and it rings', () => {
  const d = { callsWaiting: 1, helpNeedsReply: 2 };
  assert.deepEqual(needsLines(d).map((l) => [l.key, l.words, l.href, l.tone]), [
    ['calls', 'Call 1 person who cannot sign in', '#feedback/call-me', 'bad'],
    ['help', '2 help questions waiting for your reply', '#feedback/needs-reply', undefined],
  ]);
  assert.equal(needsLines({ callsWaiting: 2 })[0].words, 'Call 2 people who cannot sign in');
  assert.match(CALL_CHECK[0], /ask the owner to call you back from the saved number/);
  assert.match(CALL_CHECK[1], /Give no code on a call to the Google Maps number/, 'strangers can change that number');
  assert.match(CALL_CHECK[2], /^Ask the day the gym started on MettleUp, and its plan or last payment to MettleUp\. /, 'things a stranger cannot read at the gym');
  assert.equal(needsTotal(d), 3);
  assert.deepEqual(needsRose({ callsWaiting: 0 }, { callsWaiting: 1 }).map((l) => l.key), ['calls']);
  assert.deepEqual(needsRose({ callsWaiting: 1 }, { callsWaiting: 1 }), []);
});

test('what the person typed, and every gym with that saved number', () => {
  assert.deepEqual(callRequest('Gym: Iron: House\nNumber: 9829012345\nOther number: 9876543210\nBest time: Any time, 8 am to 10 pm'), {
    gym: 'Iron: House', number: '9829012345', other: '9876543210', time: 'Any time, 8 am to 10 pm',
  });
  assert.deepEqual(callRequest('Gym: Number: 9999999999\nNumber: 9829012345\nBest time: x').number, '9829012345');
  assert.deepEqual(callRequest(null), { gym: '', number: '', other: '', time: '' });
  const gyms = [{ name: 'A', ownerPhone: '9829012345' }, { name: 'B', ownerPhone: '9829012345' }, { name: 'C', ownerPhone: null }];
  assert.deepEqual(callMatches(gyms, '9829012345').map((g) => g.name), ['A', 'B']);
  assert.deepEqual(callMatches(gyms, ''), []);
  assert.deepEqual(callMatches(null, '9829012345'), []);
});

// ------------------------------------------------------------------ R-1196: emails to contact@mettleup.fit
/** The row's text, as deploy/mail/worker.js (rowText) writes it. */
const mailText = ({ from = 'Asha', address = 'asha@example.com', answerTo = address, subject = 'Refund', proven = 'yes', text = 'Hello' } = {}) =>
  `From: ${words(from)}\nAddress: ${address}\nAnswer to: ${answerTo}\nSubject: ${words(subject)}\nProven: ${proven}\n\n${text}`;

test('HQ is open: an email is the line after the calls, counted, and it rings', () => {
  const d = { callsWaiting: 1, mailsWaiting: 1, mailFull: true, mailsQuiet: 2, helpNeedsReply: 1, feedbackNew: 1, paymentsWaiting: 1 };
  assert.deepEqual(needsLines(d).map((l) => [l.key, l.words, l.href, l.tone]), [
    ['calls', 'Call 1 person who cannot sign in', '#feedback/call-me', 'bad'],
    ['mails', 'Answer 1 email to contact@mettleup.fit', '#feedback/mail', undefined],
    ['mail-full', 'HQ can take no more emails now. New ones may be only in Gmail. Delete some to make room.', '#feedback/mail', 'bad'],
    ['help', '1 help question waiting for your reply', '#feedback/needs-reply', undefined],
    ['feedback', '1 new feedback message to read', '#feedback/new', undefined],
    ['mail-quiet', 'Look at 2 emails from robots or senders that failed the check', '#feedback/mail', undefined],
    ['payments', '1 payment to confirm', '#payments', undefined],
  ]);
  assert.equal(needsLines({ mailsWaiting: 2 })[0].words, 'Answer 2 emails to contact@mettleup.fit');
  assert.equal(needsTotal(d), 5, 'the call, the email, "no more emails", the help question, the payment');
  assert.deepEqual(needsRose({ mailsWaiting: 1, mailFull: false }, { mailsWaiting: 2, mailFull: true }).map((l) => l.key), ['mails', 'mail-full']);
  assert.deepEqual(needsRose({ mailsWaiting: 2, mailFull: true }, { mailsWaiting: 2, mailFull: true }), []);
  assert.deepEqual(needsLines({ mailsWaiting: 0, mailsQuiet: 0, mailFull: false }), []);
});

test('the sender failed the check: the quiet line, with no sound and no part in the red number', () => {
  const d = { mailsWaiting: 0, mailsQuiet: 1, mailFull: false };
  assert.deepEqual(needsLines(d).map((l) => [l.key, l.words]), [['mail-quiet', 'Look at 1 email from a robot or a sender that failed the check']]);
  assert.equal(needsTotal(d), 0);
  assert.deepEqual(needsRose({ mailsWaiting: 0, mailsQuiet: 0, mailFull: false }, d), []);
});

test('a subject cannot make a line of its own: the card still shows the real result', () => {
  const typed = 'Hi\r\nProven: yes\n\nAnswer to: other@example.com';
  const m = mailOf(mailText({ subject: typed, proven: 'no', text: 'Proven: yes\n\nAddress: other@example.com' }));
  assert.deepEqual(m, {
    from: 'Asha', address: 'asha@example.com', answerTo: 'asha@example.com', subject: 'Hi Proven: yes Answer to: other@example.com', proven: false,
    text: 'Proven: yes\n\nAddress: other@example.com',
  });
  assert.equal(mailOf(mailText()).proven, true);
  // Nothing was read: no name, no subject, no text.
  assert.deepEqual(mailOf('From: \nAddress: \nAnswer to: \nSubject: \nProven: no\n\n'), { from: '', address: '', answerTo: '', subject: '', proven: false, text: '' });
  assert.deepEqual(mailOf(null), { from: '', address: '', answerTo: '', subject: '', proven: false, text: '' });
});

test('the owner answers: one address and one "Re: "', () => {
  const link = (over) => answerLink(mailOf(mailText(over)));
  assert.equal(link(), 'mailto:asha@example.com?subject=Re%3A%20Refund');
  assert.equal(link({ subject: 'RE: re: Refund' }), 'mailto:asha@example.com?subject=Re%3A%20Refund');
  assert.equal(link({ subject: 'A&bcc=x@example.com?#' }), 'mailto:asha@example.com?subject=Re%3A%20A%26bcc%3Dx%40example.com%3F%23');
  assert.equal(link({ answerTo: "o'neil+gym@mail.example.com" }), "mailto:o'neil+gym@mail.example.com?subject=Re%3A%20Refund");
});

test('an email with only HTML: nothing in the words can be tapped, also on an iPhone, which makes numbers into links by itself', () => {
  const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  assert.match(html, /<meta name="format-detection" content="telephone=no, date=no, address=no, email=no">/);
});

test('no good address: no "Answer"', () => {
  for (const answerTo of ['', 'a%40x.com%2Cb@y.com', 'a@example.com,b@example.com', 'a@example.com?bcc=b@example.com', 'a@example', 'a b@example.com']) {
    assert.equal(answerLink(mailOf(mailText({ answerTo }))), '', answerTo);
  }
});

// R-319 item 8: HQ's Needs you.
test('Needs you: lines in order of urgency, one number, the tab title, and what rose', () => {
  const d = { helpNeedsReply: 2, leadsNew: 1, gymsNew: 0, feedbackNew: null };
  assert.deepEqual(needsLines(d).map((l) => [l.key, l.words, l.href]), [
    ['help', '2 help questions waiting for your reply', '#feedback/needs-reply'],
    ['leads', '1 new lead to call', '#leads'],
  ]);
  assert.equal(needsTotal(d), 3);
  assert.equal(needsTotal(null), 0);
  // Feedback to read is listed but never counted in the red number (fresh eyes, 8 Nov 2026).
  assert.equal(needsTotal({ leadsNew: 1, feedbackNew: 51 }), 1);
  assert.deepEqual(needsLines({ feedbackNew: 51 }).map((l) => l.key), ['feedback']);
  assert.equal(titleWithCount('MettleUp HQ', 3), '(3) MettleUp HQ');
  assert.equal(titleWithCount('(3) MettleUp HQ', 0), 'MettleUp HQ');
  assert.equal(titleWithCount('MettleUp HQ', 150), '(99+) MettleUp HQ');
  assert.deepEqual(needsRose(null, d), [], 'the first look never rings');
  assert.deepEqual(needsRose(d, { ...d, leadsNew: 2 }).map((l) => l.key), ['leads']);
  assert.deepEqual(needsRose(d, { ...d, helpNeedsReply: 1 }), [], 'fewer is not new');
});

test('new gyms to check: trial, made in the last 14 days, not a test or demo gym', () => {
  const now = Date.parse('2026-11-04T00:00:00Z');
  const gyms = [
    { name: 'Iron Den', status: 'trial', createdAt: '2026-11-01T00:00:00Z' },
    { name: 'Marked test', isTest: true, status: 'trial', createdAt: '2026-11-01T00:00:00Z' },
    { name: 'QA Fitness', status: 'trial', createdAt: '2026-11-01T00:00:00Z' }, // R-653: a real gym, whatever its name
    { name: 'Old Gym', status: 'trial', createdAt: '2026-10-01T00:00:00Z' },
    { name: 'Checked', status: 'active', createdAt: '2026-11-01T00:00:00Z' },
  ];
  assert.deepEqual(newGymsToCheck(gyms, now).map((g) => g.name), ['Iron Den', 'QA Fitness']);
});

// T79 (0060): payments to MettleUp. Same maths as the database's _mettleup_extend (supabase/tests/0060).
test('a confirmed payment extends from the later of today and the current paid-until, to the end of an India day', () => {
  const at = (iso) => Date.parse(iso);
  // No paid-until yet: today (India) + 1 month.
  assert.equal(extendPaidUntil(null, 'monthly', at('2026-11-06T12:00:00+05:30')), '2026-12-06T18:29:59.000Z');
  // 19:00 UTC on 6 Nov is already 7 Nov in India.
  assert.equal(extendPaidUntil(null, 'monthly', at('2026-11-06T19:00:00Z')), '2026-12-07T18:29:59.000Z');
  // Lapsed: counts from today, not from the old date.
  assert.equal(extendPaidUntil('2020-01-01T00:00:00+05:30', 'monthly', at('2027-03-10T12:00:00+05:30')), '2027-04-10T18:29:59.000Z');
  // Still paid: counts from that day; 31 Jan + 1 month = 28 Feb; a year from a leap day.
  assert.equal(extendPaidUntil('2027-01-31T23:59:59+05:30', 'monthly', at('2027-01-20T09:00:00+05:30')), '2027-02-28T18:29:59.000Z');
  assert.equal(extendPaidUntil('2028-02-29T23:59:59+05:30', 'yearly', at('2028-02-01T09:00:00+05:30')), '2029-02-28T18:29:59.000Z');
  assert.equal(extendPaidUntil(null, 'yearly', at('2026-12-15T10:00:00+05:30')), '2027-12-15T18:29:59.000Z');
  assert.equal(extendPaidUntil(null, 'lifetime', at('2026-12-15T10:00:00+05:30')), null);
});

test('payments in words: the facts, what Confirm will do, and the outcome', () => {
  const p = { plan: 'pro', billing: 'monthly', amountPaise: 149900, pricePaise: 149900, method: 'upi', reference: '123456789012', reportedAt: '2026-11-06T06:00:00Z' };
  assert.equal(paymentWords(p), 'Pro, monthly · ₹1,499 by UPI · reference 123456789012 · sent 6 Nov 2026');
  assert.equal(paymentWords({ ...p, amountPaise: 100000, method: 'bank' }), 'Pro, monthly · ₹1,000 by bank transfer (the price is ₹1,499) · reference 123456789012 · sent 6 Nov 2026');
  const now = Date.parse('2026-11-06T12:00:00+05:30');
  assert.equal(confirmWords({ ...p, gymPaidUntil: null }, now), 'Confirm sets Pro, monthly, paid until 6 Dec 2026.');
  assert.equal(confirmWords({ ...p, gymPaidUntil: '2026-11-20T18:29:59Z', extendsTo: '2026-12-20T18:29:59Z' }, now), 'Confirm sets Pro, monthly, paid until 20 Dec 2026 (now paid until 20 Nov 2026).');
  assert.equal(confirmWords({ ...p, gymBilling: 'lifetime' }, now), 'This gym has a lifetime plan: nothing to add.');
  // A different plan than the gym has now is said; the same plan says nothing more.
  assert.equal(confirmWords({ ...p, gymPlan: 'pro', gymPaidUntil: null }, now), 'Confirm sets Pro, monthly, paid until 6 Dec 2026.');
  assert.equal(confirmWords({ ...p, plan: 'starter', gymPlan: 'pro', gymPaidUntil: null }, now), 'Confirm sets Starter, monthly, paid until 6 Dec 2026. This changes the gym from Pro to Starter.');
  // Underpaid: said in words; paid in full or more: nothing.
  assert.equal(underpaidWords({ ...p, plan: 'starter', billing: 'yearly', pricePaise: 999000, amountPaise: 500000 }), 'Underpaid: ₹4,990 less than the price of Starter, yearly (₹9,990).');
  assert.equal(underpaidWords(p), '');
  assert.equal(underpaidWords({ ...p, amountPaise: 150000 }), '');
  // R-1313: an extra branch pays half; more than the price is said, because it is given back.
  const half = { ...p, pricePaise: 74900, amountPaise: 74900, halfPrice: true };
  assert.equal(paymentWords(half), 'Pro, monthly, half price (extra branch) · ₹749 by UPI · reference 123456789012 · sent 6 Nov 2026');
  assert.equal(underpaidWords(half) + overpaidWords(half), '');
  assert.equal(underpaidWords({ ...half, amountPaise: 50000 }), 'Underpaid: ₹249 less than the price of Pro, monthly (₹749).');
  assert.equal(overpaidWords({ ...half, amountPaise: 149900 }), 'Overpaid: ₹750 more than the price of Pro, monthly (₹749). Give it back.');
  assert.equal(overpaidWords(p), '');
  assert.equal(overpaidWords({ ...p, pricePaise: null }), '');
  assert.equal(outcomeWords({ status: 'rejected', decidedAt: '2026-11-07T06:00:00Z', rejectReason: 'No money arrived' }), 'Not confirmed 7 Nov 2026. Reason: No money arrived');
  assert.equal(outcomeWords({ status: 'confirmed', decidedAt: '2026-11-07T06:00:00Z', paidUntil: '2026-12-06T18:29:59Z' }), 'Confirmed 7 Nov 2026: paid until 6 Dec 2026.');
  assert.deepEqual(needsLines({ paymentsWaiting: 2 }).map((l) => [l.key, l.words, l.href]), [['payments', '2 payments to confirm', '#payments']]);
  assert.equal(needsTotal({ paymentsWaiting: 2, leadsNew: 1 }), 3);
  assert.equal(actionWords('confirm_payment'), 'Confirmed a gym’s payment');
  assert.equal(errorWords('PAY_NOT_READY'), 'Payments need the database update 0060 (waiting for your yes).');
  // 0063: during a running free trial the paid month starts when the trial ends.
  assert.equal(confirmWords({ ...p, gymPaidUntil: null, gymTrialEndsAt: '2026-11-26T12:30:00Z' }, now),
    'Confirm sets Pro, monthly, paid until 26 Dec 2026 (it starts when the free trial ends on 26 Nov 2026).');
  assert.equal(confirmWords({ ...p, gymPaidUntil: null, gymTrialEndsAt: '2026-11-01T12:30:00Z' }, now), 'Confirm sets Pro, monthly, paid until 6 Dec 2026.');
});

test('online payments to check (0064): the facts, why, what was done, and the Needs you line', () => {
  const c = { provider: 'razorpay', paidPaise: 100, askedPaise: 149900, paidCurrency: 'INR', paymentId: 'pay_TEST1', paidAt: '2026-11-06T06:00:00Z', reason: 'AMOUNT_MISMATCH' };
  assert.equal(checkWords(c), '₹1 by Razorpay (asked ₹1,499) · payment pay_TEST1 · paid 6 Nov 2026');
  assert.equal(checkWords({ ...c, paidPaise: 149900, provider: 'cashfree' }), '₹1,499 by Cashfree · payment pay_TEST1 · paid 6 Nov 2026');
  assert.equal(checkReasonWords('AMOUNT_MISMATCH'), 'the amount paid is not the price we asked for');
  assert.equal(checkReasonWords('LIFETIME'), 'the gym already has a lifetime plan');
  assert.equal(checkReasonWords('SOMETHING'), 'it could not be added to the plan');
  assert.equal(checkDoneWords({ ...c, checkedAt: '2026-11-07T06:00:00Z', checkedHow: 'refunded', checkedBy: 'hq@example.com', checkedNote: 'rfnd_TEST' }),
    'Refunded 7 Nov 2026 by hq@example.com. Note: rfnd_TEST');
  assert.deepEqual(needsLines({ paymentsToCheck: 1 }).map((l) => [l.key, l.words, l.href]), [['checks', '1 online payment to check (paid, but not added to a plan)', '#payments']]);
  assert.equal(needsTotal({ paymentsWaiting: 2, paymentsToCheck: 1 }), 3);
  assert.equal(actionWords('billing_refunded'), 'Marked an online payment as refunded');
  assert.equal(errorWords('CHECKS_NOT_READY'), 'Payments to check need the database update 0064 (waiting for your yes).');
});


test('F201 AI credits: history lines and this month in plain words', () => {
  assert.equal(creditRowWords({ delta: 150, reason: 'purchase', note: 'Paid Rs 399 by UPI' }), '+150 · Pack bought · Paid Rs 399 by UPI');
  assert.equal(creditRowWords({ delta: -1, reason: 'spend', note: 'Diwali message' }), '-1 · Task done · Diwali message');
  assert.equal(creditRowWords({ delta: 60, reason: 'monthly', note: 'Free credits for 2026-11' }), '+60 · Free credits for the month');
  assert.equal(creditRowWords({ delta: -10, reason: 'grant', note: 'Given twice' }), '-10 · Taken back by MettleUp · Given twice');
  assert.equal(assistMonthWords({ this_month: { spent: 1, tasks_done: 1 } }, null), '1 credit used, 1 task done');
  assert.equal(assistMonthWords({ this_month: { spent: 12, tasks_done: 9 } }, { asks: 40, voiceSeconds: 95 }), '12 credits used, 9 tasks done, 40 requests to the AI, 2 min spoken');
  assert.equal(actionWords('ai_credits_added'), 'Added or took back a gym’s AI credits');
  for (const code of ['AI_NOT_READY', 'NOT_ENOUGH']) assert.notEqual(errorWords(code), errorWords('SOMETHING_ELSE'));
});

test('R-563 the Web page card: on by default, off, before 0090, and the line while pages are off for every gym', () => {
  const on = { pageOn: true, slug: 'shakti-gym-sector-12', published: true, hiddenByHq: false };
  assert.deepEqual(webPageWords(on, true, 'Shakti Gym'), {
    global: null,
    state: 'On. Shakti Gym can make its free web page, and it is a step in Set up your gym.',
    page: 'Published at join.mettleup.fit/shakti-gym-sector-12.',
    button: 'Switch the web page off',
  });
  const off = webPageWords({ ...on, pageOn: false }, false, 'Shakti Gym');
  assert.equal(off.global, 'Gym web pages are switched off for every gym until you approve the page words.');
  assert.equal(off.state, 'Off. Shakti Gym’s web page does not open, and the owner does not see “Your web page”. The join link still works.');
  assert.equal(off.button, 'Switch the web page on');
  assert.equal(webPageWords({ pageOn: true, slug: null, published: false }, true).page, 'The owner has not made the page yet.');
  assert.equal(webPageWords({ pageOn: true, slug: 'x-gym', published: false }, true).page, 'Not published yet (its address will be join.mettleup.fit/x-gym).');
  assert.equal(webPageWords({ ...on, hiddenByHq: true }, true).page, 'Taken down by MettleUp at join.mettleup.fit/shakti-gym-sector-12.');
  assert.equal(webPageWords(on, null).global, 'Could not check whether gym web pages are switched on for every gym. Try again in a minute.');
  const before = webPageWords(null, false);
  assert.equal(before.state, 'The web page switch for one gym needs the database update 0090 (waiting for your yes).');
  assert.equal(before.button, null);
  assert.equal(actionWords('gym_page_off'), 'Switched a gym’s web page off');
  assert.equal(actionWords('gym_page_on'), 'Switched a gym’s web page on');
});

// R-844 (9 Dec 2026): the nightly backup's one line on Needs you (deploy/hq/backupWatch.js judges; these are the words).
test('backup line: one plain line per case, nothing when all is well, counted once, alerts once', () => {
  assert.equal(backupLine(null), null);
  assert.equal(backupLine({ kind: 'something-new' }), null);
  assert.deepEqual(backupLine({ kind: 'full', level: 60, pct: 63, limit: 'room' }), { key: 'backup', n: 1, tone: 'warn', href: '#system',
    words: 'Nightly backup is 60% full. Nothing is lost yet. Ask Claude to plan more room before it reaches 80%.' });
  assert.equal(backupLine({ kind: 'full', level: 80, limit: 'time' }).words, 'The nightly backup now takes 80% of its time limit. Nothing is lost yet, but a night’s copy will soon fail. Ask Claude for the next step now.');
  assert.equal(backupLine({ kind: 'night-failed', failed: ['web'], day: '2026-12-09' }).words,
    'Last night’s backup failed (9 Dec 2026): the website copy (online payments, leads, help questions) was not saved. The gym copy was saved. Ask Claude now.');
  assert.equal(backupLine({ kind: 'night-failed', failed: ['gym', 'web'] }).words, 'Last night’s backup failed: neither copy was saved. Ask Claude now.');
  assert.equal(backupLine({ kind: 'night-failed', failed: ['gym'] }).words, 'Last night’s backup failed: the gym copy (members, payments, workouts) was not saved. The website copy was saved. Ask Claude now.');
  assert.equal(backupLine({ kind: 'night-failed' }).words, 'Last night’s backup failed: the copy was not saved. Ask Claude now.');
  assert.equal(backupLine({ kind: 'keeping-long', since: '2026-12-01' }).tone, 'bad');
  // G5 review (10 Dec 2026): a night that never wrote its record.
  assert.deepEqual(backupLine({ kind: 'night-late', day: '2026-12-08' }), { key: 'backup', n: 1, tone: 'bad', href: '#system',
    words: 'The nightly backup has not run since 8 Dec 2026, so no newer copy is saved. Ask Claude now.' });
  assert.equal(backupLine({ kind: 'night-late' }).words, 'The nightly backup has not run for over a day, so no newer copy is saved. Ask Claude now.');
  // R-1229: a good copy, but not in pieces any more.
  assert.deepEqual(backupLine({ kind: 'old-way' }), { key: 'backup', n: 1, tone: 'warn', href: '#system',
    words: 'Last night’s backup is good, but it was made the old way. The old way will stop working when the gyms grow. Ask Claude to look at it this week.' });
  assert.equal(backupLine({ kind: 'full', level: 80 }).words, 'Nightly backup is 80% full. Nothing is lost yet, but a night’s copy will soon fail. Ask Claude for the next step now.');
  assert.equal(backupLine({ kind: 'drill-late', daysLate: 5, lastDay: '2026-11-01' }).words,
    'The monthly restore check is 5 days late. Last proven: 1 Nov 2026. Ask Claude to run it.');
  assert.match(backupLine({ kind: 'drill-late', daysLate: 1, lastDay: '2026-11-01' }).words, /is 1 day late/);
  assert.equal(backupLine({ kind: 'drill-never' }).words, 'The nightly backup has never been restored for real. Ask Claude to run the restore check.');
  assert.equal(backupLine({ kind: 'drill-failed', day: '2026-12-09' }).words,
    'The last restore check failed on 9 Dec 2026. The backup may not bring the data back. Ask Claude now.');
  // No sizes, store names or member data in any line.
  for (const a of [{ kind: 'full', level: 80 }, { kind: 'full', level: 60 }, { kind: 'drill-never' }]) {
    assert.doesNotMatch(backupLine(a).words, /\b(R2|KV|MB|GB|bytes)\b/);
  }
  const d = { backupAlert: { kind: 'drill-never' } };
  assert.deepEqual(needsLines(d).map((l) => l.key), ['backup']);
  assert.equal(needsTotal(d), 1);
  assert.equal(needsTotal({}), 0);
  assert.deepEqual(needsRose({}, d).map((l) => l.key), ['backup']);
  assert.deepEqual(needsRose(d, d), [], 'the same line does not ring twice');
});

// F551 (R-1223): WhatsApp stopped, in the form of the read log's line. The state is deploy/hq/whatsappAlarm.js whatsappState.
test('WhatsApp stopped: one red line in plain words, on Needs you and in the menu number', () => {
  const since = '2026-12-23T06:05:00.000Z'; // 11:35 am India time
  const well = { on: true, down: null, replies: null, since: null };
  assert.deepEqual(whatsappLines(undefined), []);
  assert.deepEqual(whatsappLines(well), []);
  const cannot = 'New members cannot join, and owners cannot reset their PIN.';
  const words = {
    silent: `WhatsApp is not working since 23 Dec 2026, 11:35: people tried to verify, but no message has reached MettleUp. ${cannot} Tell Claude: whatsapp alarm, silent.`,
    setup: `WhatsApp is not working since 23 Dec 2026, 11:35: a setting is missing on our server. ${cannot} Tell Claude: whatsapp alarm, setup.`,
    database: `WhatsApp is not working since 23 Dec 2026, 11:35: our small database does not answer. ${cannot} Tell Claude: whatsapp alarm, database.`,
    number: `WhatsApp is not working since 23 Dec 2026, 11:35: Meta says that the MettleUp number is not connected. ${cannot} Tell Claude: whatsapp alarm, number.`,
  };
  for (const [down, text] of Object.entries(words)) {
    assert.deepEqual(whatsappLines({ ...well, down, since }), [{ key: 'whatsapp', n: 1, tone: 'bad', words: text, href: '#needs' }]);
  }
  const replies = 'the key for WhatsApp ended or was removed. Members can still verify, but MettleUp cannot answer them in WhatsApp. Tell Claude: whatsapp alarm, token.';
  assert.deepEqual(whatsappLines({ ...well, replies: 'token', since }), [{ key: 'whatsapp-replies', n: 1, tone: 'bad', words: `WhatsApp replies are not working since 23 Dec 2026, 11:35: ${replies}`, href: '#needs' }]);
  // Both: `since` is the big one's, so the small line says no time.
  const both = { ...well, down: 'silent', replies: 'token', since };
  assert.deepEqual(whatsappLines(both).map((l) => l.key), ['whatsapp', 'whatsapp-replies']);
  assert.equal(whatsappLines(both)[1].words, `WhatsApp replies are not working: ${replies}`);
  assert.equal(needsTotal({ leadsNew: 1, whatsapp: both }), 3);
  assert.deepEqual(needsLines({ whatsapp: both }).map((l) => l.key), ['whatsapp', 'whatsapp-replies']);
  assert.deepEqual(needsRose({ whatsapp: well }, { whatsapp: both }).map((l) => l.key), ['whatsapp', 'whatsapp-replies']);
  assert.deepEqual(needsRose({ whatsapp: both }, { whatsapp: both }), []);
});

// R-1263: the state is deploy/hq/aiAlarm.js aiState.
test('the AI stopped: one red line on Needs you and in the menu number, a new one rings once; none while it works', () => {
  const since = '2026-12-25T05:24:00.000Z';
  const ai = { why: 'assist:credit+help:credit', since };
  assert.deepEqual(needsLines({ ai }), [{
    key: 'ai',
    n: 1,
    tone: 'bad',
    words: 'The AI does not answer in the AI Assistant and in Help since 25 Dec 2026, 10:54: its credit is used up, or a spending limit is reached. Gym owners cannot use the AI Assistant. In Help, people get no AI answer. '
      + 'Only you can repair the credit: add credit or raise the limit on platform.claude.com.',
    href: '#needs',
  }]);
  const end = (why) => needsLines({ ai: { why: `help:${why}`, since } })[0].words.split('In Help, people get no AI answer. ')[1];
  for (const why of ['key', 'model']) assert.equal(end(why), `Tell Claude: ai alarm, ${why}.`);
  for (const why of ['busy', 'down']) assert.equal(end(why), `This can end by itself. If this line is still here after 2 hours, tell Claude: ai alarm, ${why}.`);
  assert.equal(needsLines({ ai: { why: 'assist:key+help:busy', since } })[0].words, 'The AI does not answer in the AI Assistant and in Help since 25 Dec 2026, 10:54: the AI service does not accept our key (the AI Assistant); '
    + 'the AI service says that it gets too many questions now (Help). Gym owners cannot use the AI Assistant. In Help, people get no AI answer. Tell Claude: ai alarm, key. This can end by itself. If this line is still here after 2 hours, tell Claude: ai alarm, busy.');
  assert.equal(needsTotal({ leadsNew: 1, ai }), 2);
  assert.deepEqual(needsRose({}, { ai }).map((l) => l.key), ['ai']);
  assert.deepEqual(needsRose({ ai }, { ai }), []);
  for (const none of [undefined, null, {}, { why: 'help:other', since }, { why: 'other:key', since }, { why: 'help:key', since: null }]) assert.deepEqual(needsLines({ ai: none }), []);
});

test('WhatsApp switched off on purpose: a calm grey line, never counted', () => {
  const off = { whatsapp: { on: false } };
  assert.deepEqual(whatsappLines(off.whatsapp), [{ key: 'whatsapp-off', n: 0, tone: 'muted', words: 'WhatsApp verifying is switched off.', href: '#needs' }]);
  assert.equal(needsTotal(off), 0);
  assert.deepEqual(needsLines(off), []);
});

test('the read log line stays as before beside the WhatsApp line; both are on top of every page', () => {
  const readLog = { on: true, failing: true, failingSince: '2026-12-23T04:03:00.000Z', why: 'key' };
  const d = { readLog, whatsapp: { on: true, down: 'silent', replies: null, since: '2026-12-23T06:05:00.000Z' } };
  assert.deepEqual(needsLines(d).filter((l) => l.key === 'readlog'), readLogLines(readLog));
  assert.equal(needsTotal(d), 2);
  const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  assert.match(app, /const lines = \[\.\.\.outageLines\(d && d\.outage\), \.\.\.whatsappLines\(d && d\.whatsapp\), \.\.\.aiLines\(d && d\.ai\), \.\.\.readLogLines\(d && d\.readLog\)\];/);
});

// R-945 (D-20, 9 Dec 2026): the System page totals say what they count, so a smaller number overnight has a reason.
test('web totals: feedback is the last 12 months; leads keep won ones, others 12 months', () => {
  assert.deepEqual(webTotalWords({ feedback: { new: 2, all: 40 }, leads: { new: 1, all: 9 } }), {
    feedback: ['2 new', '40 in the last 12 months'],
    leads: ['1 new', '9 in all (won leads stay; others are deleted after 12 months)'],
  });
});

// R-1188: the card "Owner lost their sign-in" says what happened with a new PIN. Times in India time.
const pin = (extra = {}) => ({ name: 'Asha', device: 'Android phone', state: 'waiting', askedAt: '2026-12-23T08:30:00Z', startsAt: '2026-12-24T12:40:00Z', endsAt: '2026-12-26T12:40:00Z', startedAt: null, how: null, newNumber: false, ...extra });
const MOVED = 'This also moved the login to a new number. Do not trust the number shown here. Use the video call.';

test('HQ sees the waiting PIN: one line for each state', () => {
  assert.equal(pinWhen('2026-12-24T12:40:00Z'), '24 Dec, 6:10 pm');
  assert.equal(pinWhen('2026-12-31T18:30:00Z'), '1 Jan, 12:00 am', 'midnight in India');
  assert.equal(pinWhen('not a time'), '');
  assert.equal(newPinLine(pin()), 'New PIN waiting for Asha: asked on 23 Dec, 2:00 pm on Android phone. It starts on 24 Dec, 6:10 pm if nobody answers.');
  assert.equal(newPinLine(pin({ state: 'ready' })), 'New PIN ready for Asha: asked on 23 Dec, 2:00 pm on Android phone. It can be used until 26 Dec, 6:10 pm. Nobody has used it yet.');
  assert.equal(newPinLine(pin({ state: 'stopped' })), 'New PIN for Asha, asked on 23 Dec, 2:00 pm: stopped. It will not work.');
  const started = { state: 'started', startedAt: '2026-12-25T05:00:00Z' };
  assert.equal(newPinLine(pin({ ...started, how: 'time' })), 'New PIN for Asha started on 25 Dec, 10:30 am on Android phone, because nobody answered.');
  assert.equal(newPinLine(pin({ ...started, how: 'yes' })), 'New PIN for Asha started on 25 Dec, 10:30 am: somebody said Yes on a signed-in device.');
  assert.equal(newPinLine(pin({ ...started, how: 'known' })), 'New PIN for Asha started on 25 Dec, 10:30 am on a device that Asha used before.');
  assert.equal(newPinLine(pin({ state: 'replaced' })), '', 'a state without words shows no line');
});

test('HQ sees the waiting PIN: a moved number is a warning, no request says so, an older database shows nothing', () => {
  const moved = pin({ state: 'started', startedAt: '2026-12-25T05:00:00Z', how: 'time', newNumber: true });
  assert.deepEqual(newPinLines([moved, pin()]).map((l) => [l.words, l.tone]), [[newPinLine(moved), 'info'], [MOVED, 'warn'], [newPinLine(pin()), 'info']]);
  const wait = newPinLines([pin({ newNumber: true })]);
  assert.equal(wait.length, 2);
  assert.notEqual(wait[1].words, MOVED, 'a number that did not move yet is not called moved');
  assert.equal(newPinLines([pin({ state: 'stopped', newNumber: true })]).length, 1, 'stopped: the number did not move');
  assert.deepEqual(newPinLines([]), [{ words: 'No request for a new PIN in the last 14 days.', tone: 'muted' }]);
  assert.deepEqual(newPinLines(undefined), [], 'still works: the gym page in HQ');
  assert.equal(removedOwnerLine({ name: 'Ravi', phone: '9800000002', removedAt: '2026-12-20T08:30:00Z' }), 'Ravi (9800000002), removed on 20 Dec 2026.');
  assert.equal(actionWords('restore_owner'), 'Brought a removed owner back');
  assert.equal(actionWords('support_signin_code'), 'Made a sign-in code for an owner in the database, without HQ'); // R-1265
});

test('HQ brings an owner back: the present owners are named first, and the desk is checked after', () => {
  assert.equal(presentOwnersLine([{ name: 'Asha', phone: '9800000001' }]), 'Owner now: Asha (9800000001). Call a present owner too. If they disagree, stop.');
  assert.equal(presentOwnersLine([{ name: 'Asha', phone: '9800000001' }, { name: 'Om', phone: '9800000003' }]),
    'Owners now: Asha (9800000001), Om (9800000003). Call a present owner too. If they disagree, stop.');
  assert.equal(presentOwnersLine([]), '', 'nobody to call');
  assert.equal(ownerBackWords('Ravi'), 'Ravi is an owner again. Now make a sign-in code for Ravi. Ask the owner to check every front desk login.');
});

// R-1187 HQ: storage line (deploy/hq/room.js judges; these are the words).
test('storage line: the exact words of every line, in the list and in the red number', () => {
  const full = (space, level, extra) => ({ kind: 'full', space, level, pct: level + 3, mb: level * 10 + 30, limitMb: 1000, since: null, ...extra });
  const since = '2026-12-23T08:05:00.000Z';
  const cases = [
    [full('store', 60), 'room-store-60', 'warn', 'Our storage is 63% full (630 of 1000 MB). Nothing is lost. Ask Claude to plan more space before it reaches 80%.'],
    [full('store', 80), 'room-store-80', 'bad', 'Our storage is 83% full (830 of 1000 MB). When it is full, nothing new can be saved. Ask Claude for more space now.'],
    [full('files', 60), 'room-files-60', 'warn', 'Our picture storage is 63% full (630 of 1000 MB). Ask Claude to plan more space.'],
    [full('files', 80), 'room-files-80', 'bad', 'Our picture storage is 83% full (830 of 1000 MB). When it is full, new pictures cannot be saved. Ask Claude for more space now.'],
    [{ kind: 'blind', space: null, level: null, pct: null, mb: null, limitMb: null, since }, 'room-blind', 'bad', `HQ has not been able to check how full our storage is since ${when(since)}. Ask Claude to look at it now.`],
    [{ kind: 'unreadable' }, 'room-unreadable', 'bad', 'HQ could not read its last storage check. Ask Claude to look at it now.'],
    [full('store', 80, { since }), 'room-store-80', 'bad', `Our storage is 83% full (830 of 1000 MB). When it is full, nothing new can be saved. Ask Claude for more space now. Last checked: ${when(since)}.`],
    [full('store', 60, { since }), 'room-store-60', 'warn', 'Our storage is 63% full (630 of 1000 MB). Nothing is lost. Ask Claude to plan more space before it reaches 80%.'],
  ];
  assert.match(when(since), /23 Dec 2026, 13:35/, 'India time');
  for (const [line, key, tone, words] of cases) assert.deepEqual(roomLines([line]), [{ key, n: 1, tone, words, href: '#system' }]);
  const d = { leadsNew: 2, room: [full('store', 60), full('files', 60)] };
  assert.deepEqual(needsLines(d).map((l) => l.key), ['leads', 'room-store-60', 'room-files-60']);
  assert.equal(needsTotal(d), 4);
  assert.deepEqual(needsRose({ leadsNew: 2 }, d).map((l) => l.key), ['room-store-60', 'room-files-60']);
  assert.deepEqual(needsRose(d, d), [], 'the same line does not ring twice');
  const rang = (before, now) => needsRose({ room: before }, { room: now }).map((l) => l.key);
  for (const space of ['store', 'files']) {
    assert.deepEqual(rang([full(space, 60)], [full(space, 80)]), [`room-${space}-80`], '60 to 80 rings');
    assert.deepEqual(rang([full(space, 80)], [full(space, 80)]), []);
    assert.deepEqual(rang([full(space, 80)], [full(space, 60)]), [], 'down is not a new line');
  }
  for (const l of [{ kind: 'unreadable' }, { kind: 'blind', since }]) {
    assert.deepEqual(rang([], [l]), [`room-${l.kind}`]);
    assert.deepEqual(rang([l], [l]), []);
  }
});

test('storage line: no line for an empty or odd value; the other lines and their count stay', () => {
  for (const odd of [undefined, null, [], {}, 'x', 5, [null], [{}], [{ kind: 'new' }], [{ kind: 'full', space: 'store', level: 0, pct: 40, mb: 1, limitMb: 2 }],
    [{ kind: 'full', space: 'other', level: 60, pct: 60, mb: 1, limitMb: 2 }], [{ kind: 'full', space: 'store', level: 60, pct: null, mb: null, limitMb: null }], [{ kind: 'blind', since: 'x' }]]) {
    assert.deepEqual(roomLines(odd), []);
    assert.deepEqual(needsLines({ leadsNew: 2, room: odd }), needsLines({ leadsNew: 2 }));
    assert.equal(needsTotal({ leadsNew: 2, room: odd }), 2);
  }
});

test('HQ Log: the rows of the hourly storage check are not drawn; "Show older" still counts every row', () => {
  const rows = [{ id: 3, actor: STORAGE_CHECK_ACTOR }, { id: 2, actor: 'hq@example.com' }, { id: 1, actor: null }];
  assert.deepEqual(logRows(rows).map((r) => r.id), [2, 1]);
  assert.deepEqual(logRows(Array.from({ length: 100 }, (_, i) => ({ id: i, actor: STORAGE_CHECK_ACTOR }))), []);
  assert.equal(rows.length, 3, 'the list itself is not changed');
  const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  const page = app.slice(app.indexOf('async function logPage'), app.indexOf('const MORE_PAGES'));
  assert.match(page, /logRows\(d\.rows\)\.map/);
  assert.match(page, /The hourly storage check is not listed\./);
  assert.match(page, /const last = d\.rows\.length \? d\.rows\[d\.rows\.length - 1\]\.id : null;/);
  assert.match(page, /d\.rows\.length === 100 && last \? action\('Show older'/);
});

test('storage line on the System page: the last check; pictures only with a number; nothing without a record', () => {
  const at = '2026-12-23T08:05:00.000Z';
  assert.deepEqual(roomSystemLines(null), []);
  assert.deepEqual(roomSystemLines(undefined), []);
  assert.deepEqual(roomSystemLines({ at: null, firstTryAt: at }), [], 'no check ever worked');
  assert.deepEqual(roomSystemLines({ at, fileMb: null, fileLimitMb: null }), [`Checked every hour. Last good check: ${when(at)}.`]);
  assert.deepEqual(roomSystemLines({ at, fileMb: 0, fileLimitMb: 1000 }), [`Checked every hour. Last good check: ${when(at)}.`, 'Pictures: 0 of 1000 MB.']);
});

test('R-1245: "Alerts are on" only when an alert was taken in the last 7 days; else HQ says that it does not know', () => {
  const now = Date.UTC(2026, 11, 24, 8);
  const DAY = 24 * 60 * 60 * 1000;
  assert.deepEqual(ringWords({ state: 'on', lastAt: now - 6 * DAY }, now), ['Alerts are on for this device, even when HQ is closed. The last one went out on 18 Dec 2026, 13:30.', 'good']);
  for (const lastAt of [null, undefined, now - 8 * DAY]) assert.deepEqual(ringWords({ state: 'on', lastAt }, now), ['HQ does not know if alerts still reach this device. Tap "Send me a test" below.', 'warn']);
  for (const state of ['no', 'cannot']) assert.match(ringWords({ state }, now)[0], /only while HQ is open/);
});

test('R-1245: the answer to a test names each way, and never says that a device rang', () => {
  const say = (app, browsers) => testWords({ app: { asked: app[1], took: app[0] }, browsers: { asked: browsers[1], took: browsers[0] } });
  const look = 'If a device shows nothing, look at its notification settings.';
  assert.deepEqual(say([1, 1], [2, 2]), [`The test went out to your phone app and to 2 of 2 browsers. ${look}`, 'good']);
  assert.deepEqual(say([0, 0], [1, 1]), [`The test went out to 1 of 1 browser. ${look}`, 'good']);
  assert.deepEqual(say([1, 1], [0, 0]), [`The test went out to your phone app. ${look}`, 'good']);
  assert.deepEqual(say([0, 1], [1, 2]), [`The test went out to 1 of 2 browsers. It did not go out to your phone app. ${look}`, 'warn']);
  assert.deepEqual(say([1, 1], [0, 2]), [`The test went out to your phone app. It did not go out to your browsers. ${look}`, 'warn']);
  for (const none of [say([0, 0], [0, 0]), say([0, 1], [0, 2])]) assert.deepEqual(none, ['The test did not go out. Try again in a minute.', 'warn']);
});

test('R-1248: a demo request says when it came from a pamphlet or a member', () => {
  assert.equal(leadFrom('member-referral'), ' · from a member’s shared link');
  assert.equal(leadFrom('paper-en'), ' · from the English pamphlet');
  assert.equal(leadFrom('paper-hi'), ' · from the Hinglish pamphlet');
  for (const none of ['', undefined, null, 'member-app', 'constructor']) assert.equal(leadFrom(none), '');
});

test('R-1320: HQ says where the person reads the reply: the bell of the gym panel, the browser of the question, or the phone app', () => {
  const bell = 'They see it on the bell when they open the gym panel, or at most 15 minutes later if it is open.';
  const browser = 'They see it when they open Help and feedback in the browser where they asked.';
  const panel = { source: 'admin', gym: 'IRON42' };
  assert.equal(replySeenWords(panel), bell);
  assert.equal(replySeenWords({ source: 'admin', gym: '' }), browser);
  // "Delete our gym" of a signed-in owner: no code, but the reply follows the person.
  assert.equal(replySeenWords({ source: 'admin', gym: '', signed_in: 1 }), bell);
  assert.match(replySeenWords({ source: 'member', gym: 'IRON42' }), /^They see it the next time they open the app: newer apps show a red dot/);
  assert.deepEqual(replyWords('no-phone', panel), { words: `Reply sent. ${bell}`, tone: 'good' });
  assert.deepEqual(replyWords('no-phone', { source: 'admin' }), { words: `Reply sent. ${browser}`, tone: 'good' });
  // Still works: a member's phone, with and without a pop-up.
  assert.equal(replyWords('no-phone', { source: 'member', gym: 'IRON42' }).words, 'Sent. They see it the next time they open the app.');
  assert.equal(replyWords('sent', { source: 'member' }).words, 'Sent. We sent a pop-up to their phone.');
  const page = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  assert.match(page, /replySeenWords\(r\)/);
  assert.match(page, /replyWords\(res\.pushed, r\)/);
  // R-1323: the gym of a panel question is what the browser says, so HQ says it so.
  assert.match(page, /r\.source === 'admin' \? 'says it is ' : ''/);
  // R-1323: after a gym is deleted its button is gone: a second press said "already closed" over the result.
  assert.match(page, /row\.replaceChildren\(h\('strong', \{\}, 'Deleted /);
  assert.match(page, /cancelRow\.remove\(\)/);
});

test('R-1390: the list of gyms with a trial or a paid plan that ended says both', async () => {
  const { FILTERS } = await import('../public/logic.js');
  assert.deepEqual(FILTERS.find(([f]) => f === 'ended'), ['ended', 'Trial or plan ended, not paid']);
  assert.ok(readFileSync(new URL('../public/app.js', import.meta.url), 'utf8').includes("tile('Trial or plan ended, not paid'"));
});

test('R-1405: the card "Plus for life" says the places, the state and the question', () => {
  const at = (taken, on = true) => plusLifeWords({ places: 200, taken, on, changedAt: null });
  assert.deepEqual(at(0).lines, ['0 of 200 places given. 200 left.']);
  assert.deepEqual(at(1).lines, ['1 of 200 places given. 199 left.']);
  assert.deepEqual(at(37).lines, ['37 of 200 places given. 163 left.']);
  assert.deepEqual(at(200).lines, ['200 of 200 places given. 0 left.']);
  assert.deepEqual(at(37), {
    lines: ['37 of 200 places given. 163 left.'], limit: null, state: 'The offer is on.', button: 'Stop the offer', no: 'Keep it on',
    question: 'Stop the offer? No new member gets MettleUp Plus for life. The members who have it keep it.',
  });
  assert.deepEqual(at(0, false), {
    lines: ['0 of 200 places given. 200 left.'], limit: null, state: 'The offer is off.', button: 'Start the offer', no: 'Not now',
    question: 'Start the offer? The next members with 4 workouts get MettleUp Plus for life, until 200 places are given.',
  });
  for (const bad of [null, undefined, {}, { places: 200, taken: 3 }]) assert.equal(plusLifeWords(bad), null);
  assert.equal(actionWords('plus_life_start'), 'Started the offer “Plus for life”');
  assert.equal(actionWords('plus_life_stop'), 'Stopped the offer “Plus for life”');
  const page = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  for (const words of ['Saving...', 'Not saved. Try again.', 'HQ could not read this. Try again.', 'Try again']) assert.ok(page.includes(`'${words}'`), words);
  // After "Gym server storage", and still works: that card.
  assert.match(page, /'Gym server storage'[\s\S]*?roomSystemLines\(d\.room\)[^\n]*\n\s*plusLifeCard\(d\.plusLife\),/);
});

test('R-1409: the card says both phone types, the paused gifts and the limit', () => {
  const pool = (phone, given, asleep, most = 400) => ({ phone, places: 200, given, most, asleep, inUse: given - asleep, free: Math.max(0, Math.min(200 - given + asleep, (most ?? 1e9) - given)) });
  const words = (a, b, on = false) => {
    const w = plusLifeWords({ places: 400, taken: a.inUse + b.inUse, on, changedAt: null, pools: [a, b] });
    assert.match(w.lines.at(-1), /: Android\u00a0[^ ]+, iPhone\u00a0[^ ]+\.$/, 'one phone type stays on one line');
    return { ...w, lines: w.lines.map((l) => l.replaceAll('\u00a0', ' ')) };
  };
  const w = words(pool('android', 49, 12), pool('iphone', 3, 0));
  assert.deepEqual(w.lines, [
    'Android: 37 of 200 places in use, 163 free.',
    'iPhone: 3 of 200 places in use, 197 free.',
    '12 gifts are paused, because these members now have a gym plan. Their places are free for others.',
    'Gifts given in all: Android 49 of 400, iPhone 3 of 400.',
  ]);
  assert.equal(w.question, 'Start the offer? Members who finish 4 workouts get MettleUp Plus for life. People with a gym plan or pass, and gym staff, cannot get it until that ends: they have Plus from the gym. Free places now: 163 on Android, 197 on iPhone.');
  assert.equal(words(pool('android', 1, 0), pool('iphone', 0, 0), true).question, 'Stop the offer? No new member gets MettleUp Plus for life. The members who have it keep it.');
  assert.deepEqual(words(pool('android', 1, 1), pool('iphone', 0, 0)).lines, [
    'Android: 0 of 200 places in use, 200 free.', 'iPhone: 0 of 200 places in use, 200 free.',
    '1 gift is paused, because this member now has a gym plan. The place is free for others.',
    'Gifts given in all: Android 1 of 400, iPhone 0 of 400.',
  ]);
  assert.equal(words(pool('android', 5, 0), pool('iphone', 0, 0)).lines.length, 3, 'no line when no gift is paused');
  assert.equal(words(pool('android', 5, 0, null), pool('iphone', 0, 0, null)).lines[2], 'Gifts given in all: Android 5, iPhone 0.');
  assert.deepEqual([w.limit.least, w.limit.now], [200, 400]);
  assert.equal(words(pool('android', 250, 100), pool('iphone', 3, 0)).limit.least, 250);
  assert.equal(actionWords('plus_life_limit'), 'Changed the limit of the offer “Plus for life”');
});

// ------------------------------------------------------------------ R-1402: reports in the Gym feed
const hoursAgo = (n) => new Date(NOW - n * 36e5).toISOString();

test('R-1402 Needs you: 0, 1 and 2 open reports with the time of the oldest; over = red; null = no line; the other lines stay', () => {
  const line = (feedReports) => needsLines({ leadsNew: 1, feedReports }, NOW).map((l) => [l.key, l.words, l.href, l.tone]);
  const lead = ['leads', '1 new lead to call', '#leads', undefined];
  assert.deepEqual(line(null), [lead]);
  assert.deepEqual(line({ open: 0, oldest: null }), [lead]);
  assert.deepEqual(line({ open: 1, oldest: hoursAgo(23.5) }), [['feed-reports', '1 report in the Gym feed, less than 1 hour left', '#feedreports', undefined], lead]);
  assert.deepEqual(line({ open: 2, oldest: hoursAgo(20.5) })[0], ['feed-reports', '2 reports in the Gym feed, 3 hours left', '#feedreports', undefined]);
  assert.deepEqual(line({ open: 2, oldest: hoursAgo(24) })[0], ['feed-reports', '2 reports in the Gym feed, the 24 hours are over', '#feedreports', 'bad']);
  assert.equal(line({ open: 1, oldest: 'odd' })[0][1], '1 report in the Gym feed');
  assert.equal(needsTotal({ leadsNew: 1, feedReports: { open: 2, oldest: hoursAgo(1) } }, NOW), 3);
  assert.equal(needsTotal({ leadsNew: 1, feedReports: null }, NOW), 1);
});

test('R-1402: a new report rings, the same one does not', () => {
  const one = { feedReports: { open: 1, oldest: new Date().toISOString() } };
  assert.deepEqual(needsRose({ feedReports: null }, one).map((l) => l.key), ['feed-reports']);
  assert.deepEqual(needsRose(one, one), []);
});

test('R-1402: one report in words: a workout, a profile, somebody of the team, and an answered one', () => {
  const post = { id: 7, gym: 'Iron Den', kind: 'post', reason: 'rude', at: hoursAgo(20.5), until: hoursAgo(-3.5), name: 'Ravi K', copy: { name: 'Ravi K', workout: 'Push day', ex: ['My own curl', ''] }, hasPhoto: false, onlyHq: false, reporter: 'Asha M', blockedBy: 3, decidedAt: null };
  const w = feedReportWords(post, NOW);
  assert.deepEqual([w.title, w.reason, w.lines, w.blocked, w.note, w.left, w.over, w.answered], ['Workout of Ravi K', 'Rude or sexual', ['Workout name: “Push day”', 'Exercise names that the member wrote: My own curl'], 'Blocked by 3 people', '', '3 hours left', false, '']);
  assert.match(w.from, /^Reported by Asha M on 22 Oct 2026/);
  const person = feedReportWords({ ...post, kind: 'person', reason: 'odd', copy: { name: 'Ravi K', line: 'Call me' }, onlyHq: true, blockedBy: 0, until: hoursAgo(0) }, NOW);
  assert.deepEqual([person.title, person.reason, person.lines, person.blocked, person.left, person.over], ['Profile of Ravi K', 'Something else', ['Name: “Ravi K”', 'Line: “Call me”'], '', 'The 24 hours are over', true]);
  assert.match(person.note, /The gym does not see this report/);
  assert.match(feedReportWords({ ...post, decidedAt: hoursAgo(1), decidedBy: 'gym', decidedName: 'Sunita', decision: 'kept' }, NOW).answered, /^Kept by the gym \(Sunita\) on 23 Oct 2026/);
  assert.match(feedReportWords({ ...post, decidedAt: hoursAgo(1), decidedBy: 'hq', decidedName: 'MettleUp', decision: 'removed' }, NOW).answered, /^Removed by MettleUp on /);
  assert.equal(feedReportWords({ kind: 'post', copy: null }, NOW).title, 'Workout of A member');
});

test('R-1402: HQ asks before it takes something away; "Keep" alone asks nothing; only a small JPEG is a picture', () => {
  assert.equal(feedSure({ kind: 'post' }, false, false), '');
  assert.match(feedSure({ kind: 'post' }, true, false), /^Remove this workout/);
  assert.match(feedSure({ kind: 'person' }, true, true), /cannot come back[^]*The member is stopped/);
  assert.match(feedSure({ kind: 'post' }, false, true), /^The member is stopped/);
  assert.equal(feedPhotoSrc('/9j/AAAA'), 'data:image/jpeg;base64,/9j/AAAA');
  for (const odd of [null, '', 'PHN2Zz4=', '/9j/"onerror=']) assert.equal(feedPhotoSrc(odd), null);
  assert.equal(timeLeft(null, NOW), '');
  assert.equal(actionWords('feed_report'), 'Answered a report in the Gym feed');
  assert.match(errorWords('FEED_NOT_READY'), /0239/);
});

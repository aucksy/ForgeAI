// F201: drafts and their checks (plan.ts), and doing a confirmed task with credits spent first and given
// back on failure, once only (execute.ts).
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Action, ToolInputs } from '../../../src/crm/assistant/catalogue';
import { cardsFor, chooseOnCard } from '../../../src/crm/assistant/conversation';
import { executeTask, resetExecuteMemory, saveTask, type AssistWriter, type ExecuteDeps } from '../../../src/crm/assistant/execute';
import { UNREAD_AMOUNT, UNREAD_AMOUNT_WORDS, checkDraft, messageReach, messageWords, pickedPlan, planAction, type AddMemberDraft, type Draft, type MessageDraftA, type PlanData, type RenewDraft } from '../../../src/crm/assistant/plan';
import { addDays } from '../../../src/crm/logic/dates';
import { unpaidForMembership } from '../../../src/crm/logic/membership';
import { formatINR } from '../../../src/crm/logic/money';
import type { PayRequest } from '../../../src/crm/pay/payApi';
import { whenWords, type SentMessage } from '../../../src/crm/shop/messages';
import { makeMember, makeMembership, makePayment, makePlan } from '../fixtures';
import { fixtureGym, NOW, planData, TODAY } from './gym';

const d = planData();

// The day of the made-up gym, for every read of the clock (only the date; the timers stay real).
beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW });
});
afterAll(() => {
  vi.useRealTimers();
});

function draftOf(action: Action, data: PlanData = d, chosen?: string): Draft {
  const r = planAction(action, data, `req-${action.tool}`, chosen);
  if (!r || r.kind !== 'draft') throw new Error(`no draft: ${JSON.stringify(r)}`);
  return r.draft;
}

const message = (over: Partial<ToolInputs['draft_message']> = {}): Action => ({
  tool: 'draft_message',
  input: {
    audience: { group: 'ending', days: 0, plan: '', batch: '', trainer: '', names: [] },
    kind: 'reminder',
    lang: 'en',
    title_en: 'Your plan ends soon',
    body_en: 'Renew this week and keep your streak going.',
    title_hi: '',
    body_hi: '',
    send_at: '',
    offer: '',
    ...over,
  },
});

const sentAt = (ms: number, kind: SentMessage['kind'] = 'announcement'): SentMessage => ({
  id: `s${ms}${kind}`, kind, title: 't', body: 'b', createdAt: ms, recipients: 5, seen: 0, withdrawn: false, sendAt: null, toGroup: false,
});

const fields = (dr: Draft, data: PlanData = d) => checkDraft(dr, data).problems.map((p) => p.field);

describe('drafts', () => {
  it('add_member: name, phone, plan by months, the money; the form and the sale rules check it', () => {
    const dr = draftOf({
      tool: 'add_member',
      input: { name: 'Ramesh Kumar', phone: '98290 11111', gender: 'male', plan: '', months: 3, start: '', amount_paid: 4500, method: 'upi', batch: 'morning 6-8', notes: '' },
    });
    expect(dr).toMatchObject({ tool: 'add_member', planId: 'plan_q', startsOn: TODAY, priceP: 450_000, collectNowP: 450_000, method: 'upi', credits: 1 });
    expect(dr.tool === 'add_member' && dr.form).toMatchObject({ fullName: 'Ramesh Kumar', dialCode: '+91', phone: '9829011111' });
    expect(fields(dr)).toEqual([]);
    // The mobile of a member already on the list is refused, like the form.
    const same = draftOf({ tool: 'add_member', input: { name: 'Another Pooja', phone: '+91 98000 00002', gender: '', plan: 'Monthly', months: 0, start: '', amount_paid: 0, method: 'none', batch: '', notes: '' } });
    expect(fields(same)).toEqual(['phone']);
    // More money than the plan costs is refused.
    const over = draftOf({ tool: 'add_member', input: { name: 'Ravi Jain', phone: '9829033333', gender: '', plan: 'Monthly', months: 0, start: '', amount_paid: 5000, method: 'cash', batch: '', notes: '' } });
    expect(fields(over)).toEqual(['collectNowP']);
  });

  it('renew: starts the day after the current plan ends; a member who is not there is offered as new', () => {
    const dr = draftOf({ tool: 'renew', input: { member: 'Preeti', plan: '', months: 0, amount_paid: 1200, method: 'cash' } });
    expect(dr).toMatchObject({ tool: 'renew', memberId: 'm_preeti', planId: 'plan_m', startsOn: '2026-11-16', priceP: 120_000 });
    expect(fields(dr)).toEqual([]);
    const ended = draftOf({ tool: 'renew', input: { member: 'Vikas', plan: 'Quarterly', months: 0, amount_paid: 0, method: 'none' } });
    expect(ended).toMatchObject({ planId: 'plan_q', startsOn: TODAY });
    expect(planAction({ tool: 'renew', input: { member: 'Rahul', plan: '', months: 0, amount_paid: 0, method: 'none' } }, d, 'r')?.kind).toBe('choose');
    expect(planAction({ tool: 'renew', input: { member: 'Ankit', plan: '', months: 0, amount_paid: 0, method: 'none' } }, d, 'r')).toMatchObject({
      kind: 'not_found',
      followUps: [{ request: 'Add Ankit as a new member' }],
    });
  });

  it('record_payment: against the open due; more than owed, ₹0, or nobody owing is refused', () => {
    const dr = draftOf({ tool: 'record_payment', input: { member: 'pooja', amount: 2000, method: 'upi', note: '' } });
    expect(dr).toMatchObject({ memberId: 'm_pooja', membershipId: 'ms_pooja', amountP: 200_000 });
    expect(fields(dr)).toEqual([]);
    expect(fields({ ...dr, amountP: 250_000 } as Draft)).toEqual(['amountP']);
    expect(fields({ ...dr, amountP: 0 } as Draft)).toEqual(['amountP']);
    expect(fields(draftOf({ tool: 'record_payment', input: { member: 'Preeti', amount: 500, method: 'cash', note: '' } }))).toEqual(['memberId']);
  });

  it('extend, enquiry, expense: days, names, dates checked', () => {
    const ext = draftOf({ tool: 'extend', input: { member: 'Pooja', days: 7, reason: 'travel' } });
    // R-1367: the card keeps the last day that it was made on, so the same days are never given twice.
    expect(ext).toMatchObject({ membershipId: 'ms_pooja', days: 7, seenEndsOn: d.snapshot.memberships.find((m) => m.id === 'ms_pooja')!.endsOn });
    expect(fields(ext)).toEqual([]);
    expect(fields({ ...ext, days: 0 } as Draft)).toEqual(['days']);
    expect(fields({ ...ext, days: 120 } as Draft)).toEqual(['days']);
    expect(fields(draftOf({ tool: 'extend', input: { member: 'Sanjay', days: 3, reason: 'ill' } }))).toEqual(['membershipId']);
    // R-1210: he has a page, and his card shows the button to it; the message is as before.
    expect(checkDraft(draftOf({ tool: 'extend', input: { member: 'Sanjay', days: 3, reason: 'ill' } }), d).problems).toEqual([
      { field: 'membershipId', message: { text: 'This member has no plan to extend.' }, memberPage: true },
    ]);

    const enq = draftOf({ tool: 'add_enquiry', input: { name: 'Kiran', phone: '9811122233', interest: '3 months', follow_up: '', notes: 'evening' } });
    expect(enq.tool === 'add_enquiry' && enq.form).toMatchObject({ name: 'Kiran', interest: '3 months · evening', followUpOn: '2026-11-13' });
    expect(fields(enq)).toEqual([]);

    const exp = draftOf({ tool: 'add_expense', input: { amount: 1500, category: 'repairs', date: '', method: 'upi', note: 'treadmill belt' } });
    expect(exp).toMatchObject({ spentOn: TODAY, amountP: 150_000, category: 'repairs', note: 'treadmill belt · UPI' });
    expect(fields(exp)).toEqual([]);
    expect(fields({ ...exp, spentOn: '2026-11-20' } as Draft)).toEqual(['spentOn']);
    expect(fields({ ...exp, amountP: 0 } as Draft)).toEqual(['amountP']);
  });

  it('R-471: workout and diet plans never become a draft from a ready-made plan (the AI writes it first: planWriter.test.ts)', () => {
    expect(planAction({ tool: 'draft_workout_plan', input: { member: 'Pooja', goal: 'muscle_gain', days_per_week: 4, level: 'intermediate', notes: '' } }, d, 'r-w')).toBeNull();
    expect(planAction({ tool: 'draft_diet_plan', input: { member: '', goal: 'fat_loss', food: 'veg', notes: '' } }, d, 'r-d')).toBeNull();
  });
});

// R-1201 (D4): price and joining fee come from the picked plan, by the rule of the Sell form.
describe('R-1207: which plan the money is for', () => {
  type Term = { id: string; name: string; from: string; to: string; priceP: number };
  const GOLD: Term = { id: 'ms_gold', name: 'Gold', from: '2026-10-01', to: '2026-10-31', priceP: 100_000 };
  const SILVER: Term = { id: 'ms_silver', name: 'Silver', from: '2026-11-01', to: '2026-11-30', priceP: 80_000 };
  const GOLD_ASKS = 'Dev Patel paid 1000 of what they owe for Gold from 1 Oct 2026';
  const SILVER_ASKS = 'Dev Patel paid 800 of what they owe for Silver from 1 Nov 2026';
  const NOTHING_OWED = 'Nothing is owed for this plan now. Open the member’s page to see what they still owe.';

  /** Dev Patel with these terms; `paid` = the ids that are paid in full. */
  const dev = (terms: Term[] = [GOLD, SILVER], paid: string[] = [], more: (s: ReturnType<typeof fixtureGym>) => void = () => {}): PlanData => {
    const s = fixtureGym();
    s.members.push(makeMember({ id: 'm_dev', fullName: 'Dev Patel', phone: '+919800000022' }));
    for (const x of terms) {
      s.memberships.push(makeMembership({ id: x.id, memberId: 'm_dev', planName: x.name, priceP: x.priceP, startsOn: x.from, endsOn: x.to }));
      if (paid.includes(x.id)) s.payments.push(makePayment({ id: `p_${x.id}`, memberId: 'm_dev', membershipId: x.id, amountP: x.priceP, paidOn: TODAY }));
    }
    more(s);
    return planData({ snapshot: s });
  };
  const pays = (amount: number): Action => ({ tool: 'record_payment', input: { member: 'Dev Patel', amount, method: 'cash', note: '' } });
  const drafted = (data: PlanData, amount: number, said?: string) => {
    const r = said === undefined ? planAction(pays(amount), data, 'r') : planAction(pays(amount), data, 'r', null, said);
    if (r?.kind !== 'draft' || r.draft.tool !== 'record_payment') throw new Error(`no payment draft: ${JSON.stringify(r)}`);
    return r.draft;
  };
  const planOf = (data: PlanData, amount: number, said?: string) => drafted(data, amount, said).membershipId;
  const troubles = (data: PlanData, amount: number, said: string) => checkDraft(drafted(data, amount, said), data).problems.map((p) => [p.field, p.message.text]);

  it('R-1207: a payment button pays its own plan', () => {
    const both = dev();
    expect(planOf(both, 800, SILVER_ASKS)).toBe('ms_silver');
    expect(troubles(both, 800, SILVER_ASKS)).toEqual([]);
    expect(planOf(both, 1000, GOLD_ASKS)).toBe('ms_gold');
    expect(troubles(both, 1000, GOLD_ASKS)).toEqual([]);

    // The plan of the button is paid by now: the card says so, and the money never goes to the other plan.
    const goldPaid = dev([GOLD, SILVER], ['ms_gold']);
    expect(planOf(goldPaid, 1000, GOLD_ASKS)).toBe('ms_gold');
    expect(troubles(goldPaid, 1000, GOLD_ASKS)).toEqual([['membershipId', NOTHING_OWED]]);
    const silverPaid = dev([GOLD, SILVER], ['ms_silver']);
    expect(planOf(silverPaid, 800, SILVER_ASKS)).toBe('ms_silver');
    expect(troubles(silverPaid, 800, SILVER_ASKS)).toEqual([['membershipId', NOTHING_OWED]]);

    // No request is known: the oldest unpaid plan.
    expect(planOf(both, 800)).toBe('ms_gold');
  });

  it('R-1207: a plan named in his own words', () => {
    const both = dev();
    expect(planOf(both, 800, 'dev paid 800 for silver')).toBe('ms_silver');
    expect(planOf(both, 800, 'Dev paid 800 for Silver.')).toBe('ms_silver');
    expect(planOf(both, 800, 'Dev paid 800')).toBe('ms_gold');
    expect(planOf(both, 800, 'Dev paid 800 for Gold and Silver')).toBe('ms_gold');
    expect(planOf(both, 800, 'Dev paid 800 for Silverline')).toBe('ms_gold'); // whole words only
    const plus: Term = { ...SILVER, id: 'ms_plus', name: 'Gold Plus' };
    expect(planOf(dev([GOLD, plus]), 800, 'dev paid 800 for gold plus')).toBe('ms_plus');
    const monthly = [{ ...GOLD, id: 'ms_oct', name: 'Monthly' }, { ...SILVER, id: 'ms_nov', name: 'Monthly' }];
    expect(planOf(dev(monthly), 800, 'dev paid 800 for monthly')).toBe('ms_oct');
  });

  it('R-1207: with two payments in one request, a named plan steers neither', () => {
    const data = dev([GOLD, SILVER], [], (s) => {
      s.members.push(makeMember({ id: 'm_rahul_2', fullName: 'Rohan Iyer', phone: '+919800000024' }));
      s.memberships.push(makeMembership({ id: 'ms_rohan', memberId: 'm_rahul_2', planName: 'Silver', priceP: 80_000, startsOn: '2026-11-01', endsOn: '2026-11-30' }));
    });
    const rohan: Action = { tool: 'record_payment', input: { member: 'Rohan Iyer', amount: 800, method: 'cash', note: '' } };
    let n = 0;
    const cards = cardsFor([rohan, pays(500)], data, () => `id${(n += 1)}`, 'Rohan paid 800 for Silver and Dev paid 500');
    const plans = cards.map((c) => (c.kind === 'draft' && c.result.kind === 'draft' && c.result.draft.tool === 'record_payment' ? c.result.draft.membershipId : c.kind));
    expect(plans).toEqual(['ms_rohan', 'ms_gold']);
  });

  it('R-1207: the card keeps the request, so the plan stays after "Which Dev Patel?"', () => {
    const data = dev([GOLD, SILVER], [], (s) => s.members.push(makeMember({ id: 'm_dev_2', fullName: 'Dev Patel', phone: '+919800000023' })));
    let n = 0;
    const [card] = cardsFor([pays(800)], data, () => `id${(n += 1)}`, SILVER_ASKS);
    if (card?.kind !== 'draft') throw new Error('no draft card');
    expect(card.said).toBe(SILVER_ASKS);
    expect(card.result.kind).toBe('choose');
    const picked = chooseOnCard(card, 'm_dev', data);
    expect(picked.kind === 'draft' && picked.result).toMatchObject({ kind: 'draft', draft: { memberId: 'm_dev', membershipId: 'ms_silver', amountP: 80_000 } });
  });
});

describe('another plan brings its own fee', () => {
  const s = fixtureGym();
  const gold = makePlan({ id: 'plan_gold', name: 'Gold', priceP: 200_000, joiningFeeP: 50_000, sortOrder: 4 });
  const silver = makePlan({ id: 'plan_silver', name: 'Silver', priceP: 150_000, joiningFeeP: 0, sortOrder: 5 });
  const off = makePlan({ id: 'plan_off', name: 'Old Gold', priceP: 90_000, joiningFeeP: 10_000, active: false, sortOrder: 6 });
  const data = planData({ snapshot: { ...s, plans: [...s.plans, gold, silver, off] } });
  const add = (plan: string) =>
    draftOf({ tool: 'add_member', input: { name: 'Ravi Jain', phone: '9829033333', gender: '', plan, months: 0, start: '', amount_paid: 1000, method: 'upi', batch: '', notes: '' } }, data) as AddMemberDraft;
  const renew = (member: string) => draftOf({ tool: 'renew', input: { member, plan: 'Silver', months: 0, amount_paid: 0, method: 'cash' } }, data) as RenewDraft;

  it('new member, another plan: Gold with a fee of ₹500, then Silver with none', () => {
    const dr = add('Gold');
    expect(dr).toMatchObject({ planId: 'plan_gold', priceP: 200_000, joiningFeeP: 50_000 });
    const next = pickedPlan(dr, 'plan_silver', data);
    // The day, the money received and the way of paying stay as he said them.
    expect(next).toEqual({ ...dr, planId: 'plan_silver', priceP: 150_000, joiningFeeP: 0 });
    expect(fields(next, data)).toEqual([]);
  });

  it('new member, a plan with a fee: Gold in place of Silver', () => {
    expect(pickedPlan(add('Silver'), 'plan_gold', data)).toMatchObject({ planId: 'plan_gold', priceP: 200_000, joiningFeeP: 50_000 });
  });

  it('a renewal: no joining fee is added', () => {
    const dr = renew('Preeti');
    expect(pickedPlan(dr, 'plan_gold', data)).toEqual({ ...dr, planId: 'plan_gold', priceP: 200_000, joiningFeeP: 0 });
  });

  it('no plan, or a plan that is not on sale: price and joining fee are 0', () => {
    for (const id of ['', 'plan_off', 'nonsense']) {
      expect(pickedPlan(add('Gold'), id, data), id).toMatchObject({ planId: null, priceP: 0, joiningFeeP: 0 });
    }
  });
});

// R-1201 (D5): a typed amount that cannot be read blocks the save, and the card says it one time.
describe('an amount that cannot be read', () => {
  const amountProblems = (dr: Draft) => checkDraft(dr, d).problems.filter((p) => p.field === 'collectNowP' || p.field === 'amountP');

  it('each of the four drafts with money: exactly one amount problem', () => {
    const add = draftOf({ tool: 'add_member', input: { name: 'Ravi Jain', phone: '9829033333', gender: '', plan: 'Monthly', months: 0, start: '', amount_paid: 500, method: 'cash', batch: '', notes: '' } });
    const renew = draftOf({ tool: 'renew', input: { member: 'Preeti', plan: '', months: 0, amount_paid: 1200, method: 'cash' } });
    const pay = draftOf({ tool: 'record_payment', input: { member: 'pooja', amount: 2000, method: 'upi', note: '' } });
    const spend = draftOf({ tool: 'add_expense', input: { amount: 1500, category: 'repairs', date: '', method: 'upi', note: '' } });
    const bad: [Draft, string][] = [
      [{ ...add, collectNowP: UNREAD_AMOUNT, amountText: '1500 cash' } as Draft, 'collectNowP'],
      [{ ...renew, collectNowP: UNREAD_AMOUNT, amountText: '1499.' } as Draft, 'collectNowP'],
      [{ ...pay, amountP: UNREAD_AMOUNT, amountText: '15,00' } as Draft, 'amountP'],
      [{ ...spend, amountP: UNREAD_AMOUNT, amountText: '500 500' } as Draft, 'amountP'],
    ];
    for (const [dr, field] of bad) {
      expect(amountProblems(dr), dr.tool).toEqual([{ field, message: { text: 'This amount cannot be read. Type it like 1500 or 1499.50.' } }]);
      expect(fields(dr), dr.tool).toEqual([field]);
    }
    expect(UNREAD_AMOUNT_WORDS).toBe('This amount cannot be read. Type it like 1500 or 1499.50.');
  });

  it('a new member with no plan: the amount is still named', () => {
    const add = draftOf({ tool: 'add_member', input: { name: 'Ravi Jain', phone: '9829033333', gender: '', plan: '', months: 0, start: '', amount_paid: 0, method: 'none', batch: '', notes: '' } });
    expect(fields(add)).toEqual([]);
    expect(fields({ ...add, collectNowP: UNREAD_AMOUNT } as Draft)).toEqual(['collectNowP']);
  });

  it('it is never saved: no credit is spent and nothing is written', async () => {
    const pay = { ...draftOf({ tool: 'record_payment', input: { member: 'pooja', amount: 2000, method: 'upi', note: '' } }), amountP: UNREAD_AMOUNT } as Draft;
    const { deps, calls } = fakeDeps();
    expect(await executeTask({ id: 't-unread', drafts: [pay] }, d, deps)).toMatchObject({ ok: false, reason: 'invalid' });
    expect(calls).toEqual([]);
  });
});

describe('message drafts and the server limits', () => {
  it('the words for the chosen language; "gym" follows the Messages page', () => {
    const i = (message({ title_hi: 'Plan khatam', body_hi: 'Is hafte renew karein' }).input as ToolInputs['draft_message']);
    expect(messageWords({ ...i, lang: 'hi' }, 'en')).toEqual({ title: 'Plan khatam', body: 'Is hafte renew karein' });
    expect(messageWords({ ...i, lang: 'both' }, 'en').body).toBe('Renew this week and keep your streak going.\n\nIs hafte renew karein');
    expect(messageWords({ ...i, lang: 'gym' }, 'hi').title).toBe('Plan khatam');
  });

  it('reaches app members by id and the rest on WhatsApp', () => {
    const dr = draftOf(message({ audience: { group: 'members', days: 0, plan: '', batch: '', trainer: '', names: ['Preeti', 'Pooja'] } })) as MessageDraftA;
    const reach = messageReach(dr, d)!;
    expect(reach.appIds).toEqual(['app_preeti']);
    expect(reach.whatsapp.map((v) => v.member.id)).toEqual(['m_pooja']);
    const all = messageReach(draftOf(message({ audience: { group: 'everyone', days: 0, plan: '', batch: '', trainer: '', names: [] } })) as MessageDraftA, d)!;
    expect(all.appIds).toBeNull();
    expect(all.whatsapp).toHaveLength(4);
  });

  it('title 60 and message 300 letters at most; a time in the past is refused', () => {
    const dr = draftOf(message()) as MessageDraftA;
    expect(fields(dr)).toEqual([]);
    expect(fields({ ...dr, title: 'x'.repeat(61) })).toEqual(['title']);
    expect(fields({ ...dr, body: 'x'.repeat(301) })).toEqual(['body']);
    expect(fields({ ...dr, sendAt: '2026-11-12T08:00' })).toEqual(['sendAt']);
    expect(fields({ ...dr, sendAt: '2026-11-13T08:00' })).toEqual([]);
  });

  it('10 a day; an offer or event 1 a day and 3 a week; quiet from the 3rd', () => {
    const dr = draftOf(message({ kind: 'offer' })) as MessageDraftA;
    const today = (n: number) => Array.from({ length: n }, (_, i) => sentAt(NOW - (i + 1) * 60_000));
    expect(fields(dr, { ...d, sent: today(10) })).toEqual(['kind']);
    expect(fields(dr, { ...d, sent: [sentAt(NOW - 60_000, 'offer')] })).toEqual(['kind']);
    const day = 86_400_000;
    expect(fields(dr, { ...d, sent: [1, 2, 3].map((n) => sentAt(NOW - n * day, 'event')) })).toEqual(['kind']);
    expect(fields(dr, { ...d, sent: [1, 2].map((n) => sentAt(NOW - n * day, 'event')) })).toEqual([]);
    const third = checkDraft({ ...dr, kind: 'reminder' }, { ...d, sent: today(2) });
    expect(third.problems).toEqual([]);
    expect(third.warnings[0].text).toMatch(/3rd message today/);
    // R-1199: "Gym closed" still rings, and the card says so.
    const closed = checkDraft({ ...dr, kind: 'closed', day: TODAY }, { ...d, sent: today(2) });
    expect(closed.warnings[0].text).toBe('This is your 3rd message today. A “Gym closed” message still shows a phone pop-up.');
  });

  it('R-1251: after 10 messages, an announcement to one app member has no problem and no warning; before 0198 it has', () => {
    const dr = draftOf(message({ kind: 'announcement', audience: { group: 'members', days: 0, plan: '', batch: '', trainer: '', names: ['Preeti'] } })) as MessageDraftA;
    expect(messageReach(dr, d)!.appIds).toEqual(['app_preeti']);
    const ten = Array.from({ length: 10 }, (_, i) => sentAt(NOW - (i + 1) * 60_000));
    const marked = checkDraft(dr, { ...d, sent: ten.map((m) => ({ ...m, apart: null })) });
    expect(marked.problems).toEqual([]);
    expect(marked.warnings).toEqual([]);
    expect(fields(dr, { ...d, sent: ten })).toEqual(['kind']);
  });

  it('a group with nobody in it is refused', () => {
    const dr = draftOf(message({ audience: { group: 'birthday_week', days: 0, plan: '', batch: '', trainer: '', names: [] } }), { ...d, today: '2026-06-01' });
    expect(fields(dr, { ...d, today: '2026-06-01' })).toContain('group');
  });
});

// ------------------------------------------------------------------ execute

function fakeDeps(over: Partial<ExecuteDeps> = {}) {
  const calls: string[] = [];
  const writer: AssistWriter = {
    createMember: vi.fn(async () => { calls.push('createMember'); return { id: 'm_new' }; }),
    sellMembership: vi.fn(async () => { calls.push('sellMembership'); return { membership: { id: 'ms_new' } }; }),
    recordPayment: vi.fn(async () => { calls.push('recordPayment'); return { id: 'pay_new' }; }),
    extendMembership: vi.fn(async () => { calls.push('extendMembership'); return { id: 'ms_x' }; }),
    createEnquiry: vi.fn(async () => { calls.push('createEnquiry'); return { id: 'e_new' }; }),
    addExpense: vi.fn(async () => { calls.push('addExpense'); return { id: 'x_new' }; }),
    saveWorkoutPlan: vi.fn(async () => { calls.push('saveWorkoutPlan'); return { id: 'wp_new' }; }),
  };
  const deps: ExecuteDeps = {
    writer,
    rpc: vi.fn(async (fn: string) => {
      calls.push(fn);
      return (fn === 'owner_ai_spend' ? { balance: 41 } : { ok: true }) as never;
    }) as unknown as ExecuteDeps['rpc'],
    sendMessage: vi.fn(async () => {
      calls.push('sendMessage');
      return sentAt(NOW, 'reminder');
    }),
    saveDiet: vi.fn(async () => { calls.push('saveDiet'); return { id: 'diet_new' }; }),
    queueWhatsApp: vi.fn(() => { calls.push('queueWhatsApp'); }),
    withNote: vi.fn((_note, run) => run()),
    // R-1199: the open "please pay" request is closed; nobody paid online a moment ago.
    beforeDeskMoney: vi.fn(async () => null),
    key: 'owner-key-123456789',
    taker: { id: 'u1', name: 'Owner' },
    ...over,
  };
  return { deps, calls, writer };
}

describe('doing a confirmed task', () => {
  beforeEach(() => {
    resetExecuteMemory();
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  it('spends the credits first, then saves through the panel\'s own methods', async () => {
    const { deps, calls, writer } = fakeDeps();
    const pay = draftOf({ tool: 'record_payment', input: { member: 'pooja', amount: 2000, method: 'upi', note: '' } });
    const r = await executeTask({ id: 't1', drafts: [pay] }, d, deps);
    expect(r).toMatchObject({ ok: true, credits: 1, balance: 41 });
    expect(calls).toEqual(['owner_ai_spend', 'recordPayment']);
    expect(deps.rpc).toHaveBeenCalledWith('owner_ai_spend', expect.objectContaining({ p_key: deps.key, p_task_id: 't1', p_credits: 1 }));
    expect(writer.recordPayment).toHaveBeenCalledWith(expect.objectContaining({ memberId: 'm_pooja', membershipId: 'ms_pooja', amountP: 200_000, method: 'upi', paidOn: TODAY, requestId: 'req-record_payment' }));
  });

  // R-1199: the request in the member's app is closed before the cash is saved, as Collect payment does.
  it('a payment closes the open request for that plan first, with the amount and what is due', async () => {
    const { deps, calls } = fakeDeps();
    (deps.beforeDeskMoney as ReturnType<typeof vi.fn>).mockImplementation(async () => { calls.push('beforeDeskMoney'); return null; });
    const pay = draftOf({ tool: 'record_payment', input: { member: 'pooja', amount: 1000, method: 'cash', note: '' } });
    const plan = d.snapshot.memberships.find((m) => m.id === 'ms_pooja')!;
    const dueP = unpaidForMembership(plan, d.snapshot.payments);
    expect(dueP).toBeGreaterThan(0);
    expect(await executeTask({ id: 't-ask-1', drafts: [pay] }, d, deps)).toMatchObject({ ok: true });
    expect(calls).toEqual(['owner_ai_spend', 'beforeDeskMoney', 'recordPayment']);
    expect(deps.beforeDeskMoney).toHaveBeenCalledWith('fee', 'ms_pooja', { amountP: 100_000, dueP });
  });

  it('she paid online a moment ago: nothing is saved, the owner is told, and the credits come back', async () => {
    const paid = { id: 'pr_1', status: 'paid', paidP: 150_000, amountP: 200_000, testMode: false } as unknown as PayRequest;
    const { deps, calls, writer } = fakeDeps({ beforeDeskMoney: vi.fn(async () => paid) });
    const pay = draftOf({ tool: 'record_payment', input: { member: 'pooja', amount: 1500, method: 'cash', note: '' } });
    const r = await executeTask({ id: 't-ask-2', drafts: [pay] }, d, deps);
    expect(r).toMatchObject({ ok: false, reason: 'failed', refunded: true });
    expect(r.steps[0]).toMatchObject({ tool: 'record_payment', ok: false });
    expect(r.steps[0].words.text).toBe(
      '{name} has just paid {amount} online, so this payment was not saved. The receipt for their online payment is made by itself in a few minutes.',
    );
    const pooja = d.allViews.find((v) => v.member.id === 'm_pooja')!.member.fullName;
    expect(r.steps[0].words.vars).toEqual({ name: pooja, amount: formatINR(150_000) });
    expect(writer.recordPayment).not.toHaveBeenCalled();
    expect(calls).toEqual(['owner_ai_spend', 'owner_ai_refund']);
  });

  it('a payment that saved is not asked about again when the task is done again', async () => {
    let online = false;
    const { deps, writer } = fakeDeps({
      rpc: vi.fn(async (fn: string) => {
        if (fn === 'owner_ai_refund' && !online) throw new Error('offline');
        return (fn === 'owner_ai_spend' ? { balance: 41 } : { ok: true }) as never;
      }) as unknown as ExecuteDeps['rpc'],
    });
    (writer.addExpense as ReturnType<typeof vi.fn>).mockImplementationOnce(async () => { throw new Error('offline'); });
    const pay = draftOf({ tool: 'record_payment', input: { member: 'pooja', amount: 500, method: 'cash', note: '' } });
    const expense = draftOf({ tool: 'add_expense', input: { amount: 1500, category: 'repairs', date: '', method: 'none', note: '' } });
    expect(await executeTask({ id: 't-ask-3', drafts: [pay, expense] }, d, deps)).toMatchObject({ ok: false, paid: true });
    online = true;
    expect(await executeTask({ id: 't-ask-3', drafts: [pay, expense] }, d, deps)).toMatchObject({ ok: true });
    expect(deps.beforeDeskMoney).toHaveBeenCalledTimes(1);
    expect(writer.recordPayment).toHaveBeenCalledTimes(1);
  });

  // R-687 G0 family (30 Nov 2026): Enquiries opens on "Follow up today". The Assistant's new enquiry is called back
  // tomorrow unless told a day, so "Enquiry saved" must open a list that shows it. Code review 2 (finding 3): a chip
  // goes stale (tomorrow the person is in "Follow up today"), so it opens All with the name searched.
  it('a saved enquiry opens Enquiries with that person searched', async () => {
    const { deps } = fakeDeps();
    const later = draftOf({ tool: 'add_enquiry', input: { name: 'Kiran', phone: '9811122233', interest: '', follow_up: '', notes: '' } });
    const r1 = await executeTask({ id: 't-enq-later', drafts: [later] }, d, deps);
    expect(r1.steps[0]).toMatchObject({ ok: true, path: '/enquiries/find/Kiran' });
    const today = draftOf({ tool: 'add_enquiry', input: { name: 'Amit', phone: '9811122244', interest: '', follow_up: TODAY, notes: '' } });
    const r2 = await executeTask({ id: 't-enq-today', drafts: [today] }, d, deps);
    expect(r2.steps[0]).toMatchObject({ ok: true, path: '/enquiries/find/Amit' });
  });

  it('a message: the app members by id, the rest to the WhatsApp queue', async () => {
    const { deps, calls } = fakeDeps();
    const dr = draftOf(message({ audience: { group: 'members', days: 0, plan: '', batch: '', trainer: '', names: ['Preeti', 'Pooja'] } }));
    const r = await executeTask({ id: 't-msg', drafts: [dr] }, d, deps);
    expect(r.ok).toBe(true);
    expect(calls).toEqual(['owner_ai_spend', 'sendMessage', 'queueWhatsApp']);
    expect(deps.sendMessage).toHaveBeenCalledWith(deps.key, { kind: 'reminder', title: 'Your plan ends soon', body: 'Renew this week and keep your streak going.' }, { to: ['app_preeti'], sendAt: null, once: expect.stringMatching(/^ai[0-9a-f]{16}-[0-9a-f]{8}$/) });
    // R-946: the once-only id is made from the draft's requestId and content: a retry of the same draft sends the same id.
    const firstOnce = (deps.sendMessage as unknown as { mock: { calls: unknown[][] } }).mock.calls[0][2] as { once: string };
    expect(firstOnce.once).toMatch(/^[A-Za-z0-9_-]{8,80}$/);
    expect((deps.queueWhatsApp as ReturnType<typeof vi.fn>).mock.calls[0][0].map((v: { member: { id: string } }) => v.member.id)).toEqual(['m_pooja']);
  });

  // R-1421 (0232): the server looks if the work is there, so the panel tells it where to look.
  it('the credit is taken with what the server needs to find the work', async () => {
    const { deps } = fakeDeps();
    const resultSent = (n: number): { drafts: Record<string, unknown>[] } =>
      ((deps.rpc as unknown as { mock: { calls: [string, { p_result: { drafts: Record<string, unknown>[] } }][] } }).mock.calls
        .filter(([fn]) => fn === 'owner_ai_spend')[n][1]).p_result;
    const msg = draftOf(message({ audience: { group: 'members', days: 0, plan: '', batch: '', trainer: '', names: ['Preeti'] } }));
    await executeTask({ id: 't-look-1', drafts: [msg] }, d, deps);
    const sent = (deps.sendMessage as unknown as { mock: { calls: unknown[][] } }).mock.calls[0][2] as { once: string };
    const first = resultSent(0).drafts[0];
    expect(first).toMatchObject({ tool: 'draft_message', requestId: msg.requestId });
    expect(sent.once.startsWith(`${String(first.once)}-`)).toBe(true);
    const ext = draftOf({ tool: 'extend', input: { member: 'Pooja', days: 7, reason: 'travel' } });
    await executeTask({ id: 't-look-2', drafts: [ext] }, d, deps);
    expect(resultSent(1).drafts[0]).toEqual({
      tool: 'extend', requestId: ext.requestId, membershipId: (ext as { membershipId?: string }).membershipId,
      endsOn: addDays((ext as { seenEndsOn: string }).seenEndsOn, 7),
    });
    expect((ext as { membershipId?: string }).membershipId).toBeTruthy();
  });

  it('the server found the work: the card says that it was saved, and nothing is asked again', async () => {
    const asked: string[] = [];
    const { deps, writer } = fakeDeps({
      rpc: vi.fn(async (fn: string) => {
        asked.push(fn);
        if (fn === 'owner_ai_refund') throw new Error('TASK_DONE');
        return { balance: 41 } as never;
      }) as unknown as ExecuteDeps['rpc'],
    });
    (writer.addExpense as ReturnType<typeof vi.fn>).mockImplementationOnce(async () => { throw new Error('offline'); });
    const expense = draftOf({ tool: 'add_expense', input: { amount: 1500, category: 'repairs', date: '', method: 'none', note: '' } });
    const r = await executeTask({ id: 't-look-3', drafts: [expense] }, d, deps);
    expect(r).toMatchObject({ ok: true, balance: 41 });
    expect(r.steps).toEqual([{ tool: 'add_expense', ok: true, words: { text: 'This was saved.' } }]);
    expect(await executeTask({ id: 't-look-3', drafts: [expense] }, d, deps)).toMatchObject({ ok: true });
    expect(writer.addExpense).toHaveBeenCalledTimes(1);
    expect(asked).toEqual(['owner_ai_spend', 'owner_ai_refund']);
  });

  it('a message whose answer was lost: asked once more with the same id, and the WhatsApp list still opens', async () => {
    const { deps, calls } = fakeDeps({
      rpc: vi.fn(async (fn: string) => {
        if (fn === 'owner_ai_refund') throw new Error('TASK_DONE');
        return { balance: 41 } as never;
      }) as unknown as ExecuteDeps['rpc'],
    });
    const send = deps.sendMessage as unknown as ReturnType<typeof vi.fn>;
    send.mockImplementationOnce(async () => { throw new Error('offline'); });
    const msg = draftOf(message({ audience: { group: 'members', days: 0, plan: '', batch: '', trainer: '', names: ['Preeti', 'Pooja'] } }));
    expect(await executeTask({ id: 't-look-4', drafts: [msg] }, d, deps)).toMatchObject({ ok: true });
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[1][2].once).toBe(send.mock.calls[0][2].once);
    expect(calls).toEqual(['sendMessage', 'queueWhatsApp']);
  });

  it('R-1253: a group message is sent with its members without the app; a message to everyone without them', async () => {
    const { deps } = fakeDeps();
    const id = sentAt(NOW, 'reminder').id;
    const withNote = deps.withNote as unknown as { mock: { calls: [{ members: string[] | null; sendAt: number | null }][] } };
    const group = draftOf(message({ audience: { group: 'members', days: 0, plan: '', batch: '', trainer: '', names: ['Preeti', 'Pooja'] } }));
    const r = await executeTask({ id: 't-keep', drafts: [group] }, d, deps);
    expect(r.steps[0]).toMatchObject({ messageId: id, withoutApp: ['m_pooja'] });
    expect(withNote.mock.calls[0][0]).toEqual({ title: 'Your plan ends soon', body: 'Renew this week and keep your streak going.', sendAt: null, members: ['m_pooja'] });
    const all = { ...(draftOf(message({ audience: { group: 'everyone', days: 0, plan: '', batch: '', trainer: '', names: [] } })) as MessageDraftA), requestId: 'r-keep-all', sendAt: '2026-11-13T08:00' };
    const e = await executeTask({ id: 't-keep-all', drafts: [all] }, d, deps);
    expect(withNote.mock.calls[1][0]).toMatchObject({ members: null, sendAt: Date.parse('2026-11-13T08:00:00+05:30') });
    expect(e.steps[0].withoutApp).toBeUndefined();
    // Everyone: any phone shows the button, so the card says nothing about this phone.
    expect(e.steps[0].words.text).toMatch(/under “Sent in the app”\.$/);
  });

  it('R-1253: a member without a full mobile number is not promised a WhatsApp button', async () => {
    const { deps } = fakeDeps();
    const noNumber = { ...d, views: d.views.map((v) => (v.member.id === 'm_pooja' ? { ...v, member: { ...v.member, phone: '98' } } : v)) };
    const dr = { ...(draftOf(message({ audience: { group: 'members', days: 0, plan: '', batch: '', trainer: '', names: ['Preeti', 'Pooja'] } })) as MessageDraftA), requestId: 'r-no-number', sendAt: '2026-11-13T08:00' };
    const r = await executeTask({ id: 't-no-number', drafts: [dr] }, noNumber, deps);
    expect(r.steps[0].words.text).toBe('Goes out {when} to {app} in the app.');
  });

  it('R-1235 D: a message for later says when it goes out, never "Sent"', async () => {
    const { deps } = fakeDeps();
    const audience = (names: string[]) => ({ group: 'members' as const, days: 0, plan: '', batch: '', trainer: '', names });
    const later = (id: string, names: string[]) => ({ ...(draftOf(message({ audience: audience(names) })) as MessageDraftA), requestId: id, sendAt: '2026-11-13T08:00' });
    const both = await executeTask({ id: 't-later', drafts: [later('r-later', ['Preeti', 'Pooja'])] }, d, deps);
    expect(both.steps[0].words.text).toBe('Goes out {when} to {app} in the app. 1 member without the app can get it on WhatsApp. Use the button below now, or that day in Messages & offers, under “Sent in the app”, on this phone or computer only.');
    expect(both.steps[0].words.vars).toMatchObject({ when: whenWords(Date.parse('2026-11-13T08:00:00+05:30')) });
    const three = await executeTask({ id: 't-later-3', drafts: [later('r-later-3', ['Preeti', 'Pooja', 'Vikas'])] }, d, deps);
    expect(three.steps[0].words.text).toBe('Goes out {when} to {app} in the app. {wa} members without the app can get it on WhatsApp. Use the button below now, or that day in Messages & offers, under “Sent in the app”, on this phone or computer only.');
    expect(three.steps[0].words.vars).toMatchObject({ wa: 2 });
    const one = await executeTask({ id: 't-later-1', drafts: [later('r-later-1', ['Preeti'])] }, d, deps);
    expect(one.steps[0].words.text).toBe('Goes out {when} to {app} in the app.');
    const now = await executeTask({ id: 't-now', drafts: [{ ...later('r-now', ['Preeti']), sendAt: '' }] }, d, deps);
    expect(now.steps[0].words.text).toBe('Sent to {app} in the app.');
  });

  it('gives the credits back when a step fails, and says it calmly (the error is logged)', async () => {
    const { deps, calls } = fakeDeps();
    (deps.writer.addExpense as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error('Failed to fetch'));
    const dr = draftOf({ tool: 'add_expense', input: { amount: 1500, category: 'repairs', date: '', method: 'none', note: '' } });
    const r = await executeTask({ id: 't2', drafts: [dr] }, d, deps);
    expect(r).toMatchObject({ ok: false, reason: 'failed', refunded: true, words: { text: 'This did not save. Check the internet and try again.' } });
    expect(calls).toEqual(['owner_ai_spend', 'owner_ai_refund']);
    expect(console.warn).toHaveBeenCalled();
  });

  // R-1235 E (F571): the internet drops while it saves, so the give-back fails too.
  it('the credits could not be given back: the same task again finishes the work and takes no new credit', async () => {
    let online = true;
    const asked: string[] = [];
    const { deps, writer } = fakeDeps({
      rpc: vi.fn(async (fn: string) => {
        asked.push(fn);
        if (!online) throw new Error('Failed to fetch');
        return { balance: 41 };
      }) as unknown as ExecuteDeps['rpc'],
    });
    (writer.addExpense as ReturnType<typeof vi.fn>).mockImplementationOnce(async () => {
      online = false;
      throw new Error('Failed to fetch');
    });
    const dr = draftOf({ tool: 'add_expense', input: { amount: 1500, category: 'repairs', date: '', method: 'none', note: '' } });
    expect(await executeTask({ id: 't-drop', drafts: [dr] }, d, deps)).toMatchObject({ ok: false, reason: 'failed', refunded: false, paid: true });
    online = true;
    expect(await executeTask({ id: 't-drop', drafts: [dr] }, d, deps)).toMatchObject({ ok: true });
    expect(asked).toEqual(['owner_ai_spend', 'owner_ai_refund']);
    expect(writer.addExpense).toHaveBeenCalledTimes(2);
  });

  it('the answer of the give-back was lost: when the next try fails too, the server says the credit is back', async () => {
    let n = 0;
    const { deps, writer } = fakeDeps({
      rpc: vi.fn(async (fn: string) => {
        if (fn === 'owner_ai_spend') return { balance: 41 };
        n += 1;
        throw new Error(n === 1 ? 'Failed to fetch' : 'ALREADY_REFUNDED');
      }) as unknown as ExecuteDeps['rpc'],
    });
    (writer.addExpense as ReturnType<typeof vi.fn>).mockRejectedValue(new Error('Failed to fetch'));
    const dr = draftOf({ tool: 'add_expense', input: { amount: 1500, category: 'repairs', date: '', method: 'none', note: '' } });
    expect(await executeTask({ id: 't-back', drafts: [dr] }, d, deps)).toMatchObject({ refunded: false, paid: true });
    expect(await executeTask({ id: 't-back', drafts: [dr] }, d, deps)).toMatchObject({ refunded: true, paid: false });
  });

  it('the spend got no answer but the server took the credit: the next try saves, and does not say "done already"', async () => {
    let n = 0;
    const { deps, writer } = fakeDeps({
      rpc: vi.fn(async () => {
        n += 1;
        throw new Error(n === 1 ? 'Failed to fetch' : 'ALREADY_SPENT');
      }) as unknown as ExecuteDeps['rpc'],
    });
    const dr = draftOf({ tool: 'add_expense', input: { amount: 1500, category: 'repairs', date: '', method: 'none', note: '' } });
    expect(await executeTask({ id: 't-lost', drafts: [dr] }, d, deps)).toMatchObject({ ok: false, reason: 'spend_failed' });
    expect(writer.addExpense).not.toHaveBeenCalled();
    expect(await executeTask({ id: 't-lost', drafts: [dr] }, d, deps)).toMatchObject({ ok: true });
    expect(writer.addExpense).toHaveBeenCalledTimes(1);
    // Another task that was really done before still says so.
    expect(await executeTask({ id: 't-other', drafts: [dr] }, d, deps)).toMatchObject({ ok: false, reason: 'already' });
  });

  it('no credits: nothing runs', async () => {
    const { deps, calls } = fakeDeps({
      rpc: vi.fn(async () => {
        throw new Error('NO_CREDITS');
      }) as unknown as ExecuteDeps['rpc'],
    });
    const dr = draftOf({ tool: 'extend', input: { member: 'Pooja', days: 7, reason: 'travel' } });
    const r = await executeTask({ id: 't3', drafts: [dr] }, d, deps);
    expect(r).toMatchObject({ ok: false, reason: 'no_credits', words: { text: 'You have no AI credits left. Ask MettleUp for credits to send this.' } });
    expect(calls).toEqual([]);
  });

  it('a draft with a problem: no credits spent, nothing saved', async () => {
    const { deps, calls } = fakeDeps();
    const dr = draftOf({ tool: 'add_expense', input: { amount: 0, category: 'rent', date: '', method: 'none', note: '' } });
    const r = await executeTask({ id: 't4', drafts: [dr] }, d, deps);
    expect(r).toMatchObject({ ok: false, reason: 'invalid' });
    expect(calls).toEqual([]);
  });

  it('the same task twice (a double tap) is done once', async () => {
    const { deps, calls } = fakeDeps();
    const dr = draftOf({ tool: 'add_enquiry', input: { name: 'Kiran', phone: '9811122233', interest: '', follow_up: '', notes: '' } });
    const [a, b] = await Promise.all([executeTask({ id: 't5', drafts: [dr] }, d, deps), executeTask({ id: 't5', drafts: [dr] }, d, deps)]);
    const c = await executeTask({ id: 't5', drafts: [dr] }, d, deps);
    expect(a).toBe(b);
    expect(c).toBe(a);
    expect(calls).toEqual(['owner_ai_spend', 'createEnquiry']);
  });

  it('a retry after a failure never saves a step twice (the member was added, the sale failed)', async () => {
    const { deps, calls, writer } = fakeDeps();
    (writer.sellMembership as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error('timed out'));
    const dr = draftOf({ tool: 'add_member', input: { name: 'Ramesh Kumar', phone: '9829011111', gender: '', plan: 'Monthly', months: 0, start: '', amount_paid: 0, method: 'none', batch: '', notes: '' } });
    expect((await executeTask({ id: 't6', drafts: [dr] }, d, deps)).ok).toBe(false);
    // The panel tries again as a new task (the server allows one spend a task); the same draft keeps its requestId.
    // By now the store holds the new member, with that mobile number: the retry must not refuse it.
    const after = planData();
    after.snapshot.members.push({ ...after.snapshot.members[0], id: 'm_new', fullName: 'Ramesh Kumar', phone: '+919829011111' });
    expect((await executeTask({ id: 't6b', drafts: [dr] }, after, deps)).ok).toBe(true);
    expect(writer.createMember).toHaveBeenCalledTimes(1);
    expect(writer.sellMembership).toHaveBeenCalledTimes(2);
    expect(writer.sellMembership).toHaveBeenLastCalledWith(expect.objectContaining({ memberId: 'm_new', planId: 'plan_m' }));
    expect(calls.filter((c) => c === 'owner_ai_refund')).toHaveLength(1);
  });

  it('saving the drafted task is free and never throws', async () => {
    const { deps } = fakeDeps();
    expect(await saveTask(deps, { id: 't7', request: 'Pooja ne 2000 diye', spoken: true, actions: [] })).toBe(true);
    expect(deps.rpc).toHaveBeenCalledWith('owner_ai_task_save', { p_key: deps.key, p_id: 't7', p_request: 'Pooja ne 2000 diye', p_spoken: true, p_actions: [] });
    const failing = fakeDeps({ rpc: vi.fn(async () => { throw new Error('offline'); }) as unknown as ExecuteDeps['rpc'] });
    expect(await saveTask(failing.deps, { id: 't8', request: 'x', spoken: false, actions: [] })).toBe(false);
  });
});

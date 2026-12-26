// F201: every "ask" tool answered locally on the fixture gym, with the panel's own numbers (answer.ts),
// and the small context that is the only gym data the AI ever sees (context.ts).
import { describe, expect, it } from 'vitest';

import { answerAsk, periodRange, ROWS_MAX, type AnswerCard, type AnswerResult } from '../../../src/crm/assistant/answer';
import { checkDraft } from '../../../src/crm/assistant/plan';
import { ASK_TOOLS } from '../../../src/crm/assistant/answer';
import { TOOL_KIND } from '../../../src/crm/assistant/catalogue';
import { addTurn, clearTurns, startedAlready, startedCards, updateCard, type Turn } from '../../../src/crm/assistant/conversation';
import { buildAssistContext } from '../../../src/crm/assistant/context';
import type { ToolInputs } from '../../../src/crm/assistant/catalogue';
import { VALID_GSTIN, makeMember, makeMembership, makePayment } from '../fixtures';
import { answerData, fixtureGym, planData, TODAY } from './gym';

const d = answerData();
const list = (over: Partial<ToolInputs['list_members']>): ToolInputs['list_members'] => ({ group: 'everyone', days: 0, plan: '', batch: '', trainer: '', gender: '', ...over });
const cardOf = (r: AnswerResult): AnswerCard => {
  if (r.kind !== 'card') throw new Error(`expected a card, got ${r.kind}`);
  return r.card;
};
const ids = (c: AnswerCard) => c.rows.map((r) => r.memberId).sort();

describe('the ask tools', () => {
  it('ASK_TOOLS are exactly the catalogue\'s "ask" tools', () => {
    expect([...ASK_TOOLS].sort()).toEqual(Object.entries(TOOL_KIND).filter(([, k]) => k === 'ask').map(([n]) => n).sort());
  });

  it('list_members: every group', () => {
    expect(ids(cardOf(answerAsk('list_members', list({ group: 'ending' }), d)))).toEqual(['m_preeti']);
    expect(cardOf(answerAsk('list_members', list({ group: 'ending' }), d)).seeAll).toEqual({ path: '/numbers/renewals' });
    expect(ids(cardOf(answerAsk('list_members', list({ group: 'away', days: 10 }), d)))).toEqual(['m_pooja']);
    expect(ids(cardOf(answerAsk('list_members', list({ group: 'ended' }), d)))).toEqual(['m_vikas']);
    expect(ids(cardOf(answerAsk('list_members', list({ group: 'birthday_today' }), d)))).toEqual(['m_preeti']);
    expect(ids(cardOf(answerAsk('list_members', list({ group: 'birthday_week' }), d)))).toEqual(['m_preeti', 'm_rahul_s']);
    expect(ids(cardOf(answerAsk('list_members', list({ group: 'new_joins' }), d)))).toEqual(['m_preeti', 'm_rahul_m', 'm_sanjay']);
    expect(ids(cardOf(answerAsk('list_members', list({ group: 'plan', plan: 'quarterly' }), d)))).toEqual(['m_pooja', 'm_rahul_s']);
    expect(ids(cardOf(answerAsk('list_members', list({ group: 'batch', batch: 'morning' }), d)))).toEqual(['m_preeti']);
    const pt = cardOf(answerAsk('list_members', list({ group: 'trainer', trainer: 'Rohit' }), d));
    expect(ids(pt)).toEqual(['m_rahul_s']);
    expect(pt.rows[0].detail).toEqual({ text: '{n} sessions left', vars: { n: 10 } });
    expect(ids(cardOf(answerAsk('list_members', list({ group: 'no_app' }), d)))).toEqual(['m_pooja', 'm_rahul_m', 'm_sanjay', 'm_vikas']);
    expect(ids(cardOf(answerAsk('list_members', list({ group: 'visited_today' }), d)))).toEqual(['m_preeti', 'm_rahul_s']);
    expect(ids(cardOf(answerAsk('list_members', list({ group: 'no_plan' }), d)))).toEqual(['m_sanjay']);
    expect(ids(cardOf(answerAsk('list_members', list({ group: 'active', gender: 'male' }), d)))).toEqual(['m_rahul_m', 'm_rahul_s']);
    // Archived members are never listed.
    expect(cardOf(answerAsk('list_members', list({ group: 'everyone' }), d)).total).toBe(6);
  });

  it('list_members: an unknown plan or batch says so; the app list offline says so', () => {
    expect(cardOf(answerAsk('list_members', list({ group: 'plan', plan: 'Gold' }), d)).headline).toEqual({ text: 'No plan called “{name}”.', vars: { name: 'Gold' } });
    expect(cardOf(answerAsk('list_members', list({ group: 'no_app' }), { ...d, appPhones: null })).number).toBeNull();
  });

  it('at most 8 rows, with the full count', () => {
    const many = fixtureGym();
    for (let i = 0; i < 12; i += 1) many.members.push(makeMember({ id: `x${i}`, fullName: `Extra Person${i}`, phone: `+91990000${String(i).padStart(4, '0')}` }));
    const c = cardOf(answerAsk('list_members', list({ group: 'everyone' }), answerData({ snapshot: many })));
    expect(c.rows).toHaveLength(ROWS_MAX);
    expect(c.total).toBe(18);
    expect(c.number).toBe('18');
  });

  it('who_owes: the Dues list, one member, two Rahuls, nobody, and desk staff', () => {
    const all = cardOf(answerAsk('who_owes', { member: '' }, d));
    expect(all.number).toBe('₹2,000');
    expect(ids(all)).toEqual(['m_pooja']);
    expect(all.seeAll).toEqual({ path: '/money/dues' });
    const pooja = cardOf(answerAsk('who_owes', { member: 'Puja' }, d));
    expect(pooja.number).toBe('₹2,000');
    expect(pooja.rows[0].label).toBe('Quarterly');
    expect(pooja.followUps[0]).toEqual({ label: { text: 'Record a payment' }, request: 'Pooja Verma paid 2000', start: { action: { tool: 'record_payment', input: { member: 'Pooja Verma', amount: 2000, method: 'none', note: '' } }, memberId: 'm_pooja', membershipId: 'ms_pooja' } });
    expect(cardOf(answerAsk('who_owes', { member: 'Preeti' }, d)).number).toBe('₹0');
    const two = answerAsk('who_owes', { member: 'Rahul' }, d);
    expect(two.kind).toBe('choose');
    expect(cardOf(answerAsk('who_owes', { member: 'Rahul' }, d, 'm_rahul_m')).number).toBe('₹0');
    expect(answerAsk('who_owes', { member: 'Ankit' }, d)).toMatchObject({ kind: 'not_found', typed: 'Ankit' });
    expect(cardOf(answerAsk('who_owes', { member: '' }, { ...d, seeTotals: false })).headline.text).toBe('Only the gym owner can see money totals.');
  });

  it('money_summary: total, by method, by plan, expenses, profit; voided receipts never count', () => {
    const base = { period: 'this_month' as const, from: '', to: '' };
    const total = cardOf(answerAsk('money_summary', { ...base, breakdown: 'total' }, d));
    expect(total.number).toBe('₹9,700');
    expect(total.rows.map((r) => r.key)).toEqual(['cash', 'upi', 'card']);
    const byPlan = cardOf(answerAsk('money_summary', { ...base, breakdown: 'by_plan' }, d));
    expect(byPlan.rows.map((r) => r.label)).toEqual(['PT 12 sessions', 'Quarterly', 'Monthly']);
    const spent = cardOf(answerAsk('money_summary', { ...base, breakdown: 'expenses' }, d));
    expect(spent.number).toBe('₹23,000');
    expect(spent.rows.map((r) => r.key)).toEqual(['rent', 'electricity']);
    const profit = cardOf(answerAsk('money_summary', { ...base, breakdown: 'profit' }, d));
    expect(profit.headline.text).toBe('Loss {when}');
    expect(profit.number).toBe('₹13,300');
    expect(cardOf(answerAsk('money_summary', { period: 'today', from: '', to: '', breakdown: 'total' }, d)).number).toBe('₹0');
    expect(cardOf(answerAsk('money_summary', { ...base, breakdown: 'total' }, { ...d, seeTotals: false })).number).toBeNull();
  });

  it('R-1207: the profit counts the shop, as the Expenses page does', () => {
    const at = (day: string) => Date.parse(`${day}T12:00:00+05:30`);
    const order = (status: 'ordered' | 'ready' | 'collected' | 'cancelled', totalP: number, day: string) => ({ status, totalP, createdAt: at(day), updatedAt: at(day) });
    const shopOrders = [order('collected', 300_000, '2026-11-04'), order('collected', 110_000, '2026-10-31'), order('ready', 120_000, '2026-11-05'), order('cancelled', 130_000, '2026-11-06')];
    const ask = (over: Partial<typeof d>, period: 'this_month' | 'custom' = 'this_month', from = '', to = '') =>
      cardOf(answerAsk('money_summary', { period, from, to, breakdown: 'profit' }, { ...d, ...over }));
    const row = (c: AnswerCard, key: string) => c.rows.find((r) => r.key === key);

    const month = ask({ shopOrders });
    expect(month.headline.text).toBe('Loss {when}');
    expect(month.number).toBe('₹10,300');
    expect(row(month, 'in')).toEqual({
      key: 'in',
      label: 'Collected',
      detail: { text: '{amount} (fees {fees} + shop {shop})', vars: { amount: '₹12,700', fees: '₹9,700', shop: '₹3,000' } },
    });
    expect(row(month, 'shop-note')).toBeUndefined();

    // Other days: 4 to 5 November hold the order (fees 1,200 + shop 3,000 - 3,000 spent); 5 November does not.
    const held = ask({ shopOrders }, 'custom', '2026-11-04', '2026-11-05');
    expect(held.headline.text).toBe('Profit {when}');
    expect(held.number).toBe('₹1,200');
    const without = ask({ shopOrders }, 'custom', '2026-11-05', '2026-11-05');
    expect(without.headline.text).toBe('Loss {when}');
    expect(without.number).toBe('₹1,800');
    expect(row(without, 'in')?.detail).toEqual({ text: '{amount}', vars: { amount: '₹1,200' } });

    // No shop: as before, and no word about one.
    expect(ask({}).number).toBe('₹13,300');
    expect(ask({}).rows.map((r) => r.key)).toEqual(['in', 'out']);

    // A sum that may miss orders says so; one line only.
    const NOT_LOADED = 'Shop orders are not loaded yet, so they are not counted.';
    const NEWEST = 'Only the newest 300 shop orders are counted.';
    const full = (oldest: string, n = 300) => [...Array.from({ length: n - 1 }, () => order('ordered', 100, '2026-11-10')), order('ordered', 100, oldest)];
    expect(row(ask({ shopOrdersKnown: false }), 'shop-note')).toEqual({ key: 'shop-note', label: 'Shop', detail: { text: NOT_LOADED } });
    expect(row(ask({ shopOrders: full('2026-11-02') }), 'shop-note')?.detail).toEqual({ text: NEWEST });
    expect(row(ask({ shopOrders: full('2026-11-01') }), 'shop-note')).toBeUndefined();
    expect(row(ask({ shopOrders: full('2026-10-20') }), 'shop-note')).toBeUndefined();
    expect(row(ask({ shopOrders: full('2026-11-02', 299) }), 'shop-note')).toBeUndefined();
    const both = ask({ shopOrders: full('2026-11-02'), shopOrdersKnown: false });
    expect(both.rows.filter((r) => r.key === 'shop-note').map((r) => r.detail?.text)).toEqual([NOT_LOADED]);
  });

  it('R-1207: the profit says that GST is in it, for its own days, and it stands last', () => {
    const snapshot = fixtureGym();
    // Only the receipt of 5 November (₹1,200) was made with a GST number.
    snapshot.payments = snapshot.payments.map((p) => ({ ...p, gstinAtSale: p.id === 'p6' ? VALID_GSTIN : null }));
    const withGst = answerData({ snapshot });
    const ask = (from: string, to: string, over: Partial<typeof d> = {}) =>
      cardOf(answerAsk('money_summary', { period: 'custom', from, to, breakdown: 'profit' }, { ...withGst, ...over }));
    const GST = { key: 'gst', label: 'GST', detail: { text: 'Includes the GST you collected' } };

    // After a loss too (₹1,200 in, ₹3,000 spent). The sum does not change.
    const loss = ask('2026-11-05', '2026-11-05');
    expect([loss.headline.text, loss.number]).toEqual(['Loss {when}', '₹1,800']);
    expect(loss.rows.at(-1)).toEqual(GST);
    expect(ask('2026-11-05', '2026-11-05', { shopOrdersKnown: false }).rows.map((r) => r.key)).toEqual(['in', 'out', 'shop-note', 'gst']);
    // Days without such a receipt, and a profit.
    const without = ask('2026-11-02', '2026-11-04');
    expect([without.headline.text, without.rows.map((r) => r.key)]).toEqual(['Profit {when}', ['in', 'out']]);
  });

  it('R-1207: fees are called fees, and the sums stay', () => {
    const base = { period: 'this_month' as const, from: '', to: '' };
    const total = cardOf(answerAsk('money_summary', { ...base, breakdown: 'total' }, d));
    expect([total.headline.text, total.number]).toEqual(['Fees collected {when}', '₹9,700']);
    expect(cardOf(answerAsk('money_summary', { ...base, breakdown: 'by_method' }, d)).headline.text).toBe('Fees collected {when}');
    const byPlan = cardOf(answerAsk('money_summary', { ...base, breakdown: 'by_plan' }, d));
    expect([byPlan.headline.text, byPlan.number]).toEqual(['Fees collected {when}, by plan', '₹9,700']);
    const week = cardOf(answerAsk('week_summary', { week: 'last_week' }, d));
    expect(week.rows.find((r) => r.key === 'collected')).toMatchObject({ label: 'Fees collected', detail: { vars: { amount: '₹3,700' } } });
  });

  it('attendance_summary: count, peak hours, inside now, who came', () => {
    expect(cardOf(answerAsk('attendance_summary', { period: 'this_week', from: '', to: '', focus: 'count' }, d)).number).toBe('3');
    expect(cardOf(answerAsk('attendance_summary', { period: 'last_week', from: '', to: '', focus: 'count' }, d)).number).toBe('3');
    expect(cardOf(answerAsk('attendance_summary', { period: 'today', from: '', to: '', focus: 'peak_hours' }, d)).number).toBe('7 am–8 am');
    const inside = cardOf(answerAsk('attendance_summary', { period: 'today', from: '', to: '', focus: 'inside_now' }, d));
    expect(ids(inside)).toEqual(['m_preeti']);
    const came = cardOf(answerAsk('attendance_summary', { period: 'last_week', from: '', to: '', focus: 'who_came' }, d));
    expect(came.number).toBe('2');
    expect(came.rows[0]).toMatchObject({ memberId: 'm_rahul_m', detail: { text: '{n} visits', vars: { n: 2 } } });
  });

  it('growth_summary: members with a plan, joins and endings', () => {
    const g = cardOf(answerAsk('growth_summary', { period: 'this_month', from: '', to: '' }, d));
    expect(g.number).toBe('4');
    expect(g.rows.find((r) => r.key === 'joined')?.detail?.vars).toEqual({ n: 2 });
    expect(g.rows.find((r) => r.key === 'change')?.detail?.vars).toEqual({ n: '+1' });
  });

  it('member_lookup: one member, with PT and dues; two Rahuls -> choose', () => {
    const pooja = cardOf(answerAsk('member_lookup', { member: 'pooja' }, d));
    expect(pooja.headline.vars).toEqual({ name: 'Pooja Verma' });
    expect(pooja.rows.find((r) => r.key === 'owes')?.detail?.vars).toEqual({ amount: '₹2,000' });
    expect(pooja.rows.find((r) => r.key === 'visit')?.detail).toEqual({ text: 'Last came {days} days ago', vars: { days: 18 } });
    expect(pooja.seeAll).toEqual({ path: '/members/m_pooja' });
    expect(answerAsk('member_lookup', { member: 'Rahul' }, d).kind).toBe('choose');
    const rahul = cardOf(answerAsk('member_lookup', { member: 'Rahul' }, d, 'm_rahul_s'));
    expect(rahul.rows.find((r) => r.key === 'pt')?.detail?.vars).toEqual({ n: 10 });
  });

  // R-1186: today is 12 Nov 2026. Arjun has only a plan that starts on 1 Dec; Dev owes on a started plan too.
  const bookedGym = () => {
    const s = fixtureGym();
    s.members.push(makeMember({ id: 'm_arjun', fullName: 'Arjun Nair', phone: '+919800000021' }), makeMember({ id: 'm_dev', fullName: 'Dev Patel', phone: '+919800000022' }));
    s.memberships.push(
      makeMembership({ id: 'ms_arjun', memberId: 'm_arjun', planName: 'Monthly', priceP: 150_000, startsOn: '2026-12-01', endsOn: '2026-12-30' }),
      makeMembership({ id: 'ms_dev', memberId: 'm_dev', planName: 'Monthly', priceP: 100_000, startsOn: '2026-11-01', endsOn: '2026-11-30' }),
      makeMembership({ id: 'ms_dev_next', memberId: 'm_dev', planName: 'Quarterly', priceP: 150_000, startsOn: '2026-12-10', endsOn: '2027-03-09' }),
    );
    return answerData({ snapshot: s });
  };

  it('R-1186: "who owes" leaves out a plan that has not started, in the list and for one member', () => {
    const b = bookedGym();
    const all = cardOf(answerAsk('who_owes', { member: '' }, b));
    expect(ids(all)).toEqual(['m_dev', 'm_pooja']);
    expect(all.number).toBe('₹3,000');
    const listed = cardOf(answerAsk('list_members', list({ group: 'owes' }), b));
    expect(ids(listed)).toEqual(['m_dev', 'm_pooja']);
    expect(listed.rows.find((r) => r.memberId === 'm_dev')?.detail?.vars).toMatchObject({ amount: '₹1,000' });
    const arjun = cardOf(answerAsk('who_owes', { member: 'Arjun' }, b));
    expect(arjun.headline.text).toBe('{name} owes nothing.');
    expect(arjun.rows).toMatchObject([{ label: 'Booked, not started', detail: { vars: { amount: '₹1,500' } } }]);
    const dev = cardOf(answerAsk('who_owes', { member: 'Dev' }, b));
    expect(dev.number).toBe('₹1,000');
    expect(dev.rows.map((r) => [r.label, r.detail?.vars?.amount])).toEqual([['Monthly', '₹1,000'], ['Booked, not started', '₹1,500']]);
    expect(dev.followUps[0]).toMatchObject({ request: 'Dev Patel paid 1000' });
  });

  it('R-1186: one member with booked money: "Owes" is what is due now, and the booked money has its own row', () => {
    const b = bookedGym();
    const row = (c: AnswerCard, key: string) => c.rows.find((r) => r.key === key);
    const arjun = cardOf(answerAsk('member_lookup', { member: 'Arjun' }, b));
    expect(row(arjun, 'owes')?.detail?.vars).toEqual({ amount: '₹0' });
    expect(row(arjun, 'booked')).toMatchObject({ label: 'Booked, not started', detail: { vars: { amount: '₹1,500' } } });
    expect(arjun.followUps).toContainEqual(expect.objectContaining({ request: 'Arjun Nair paid 1500' })); // a member may pay early
    // The desk reads "Owes" only when something is due now.
    expect(row(cardOf(answerAsk('member_lookup', { member: 'Arjun' }, { ...b, seeTotals: false })), 'owes')).toBeUndefined();
    expect(row(cardOf(answerAsk('member_lookup', { member: 'Pooja' }, b)), 'booked')).toBeUndefined();
    // "Record a payment" asks for the money that is due now; for a member with only a booked plan, for that plan.
    const asks = (who: string) => cardOf(answerAsk('member_lookup', { member: who }, b)).followUps.map((f) => ('request' in f ? f.request : null)).filter((r) => r?.includes(' paid '));
    expect(asks('Dev')).toEqual([expect.stringMatching(/ paid 1000$/)]);
    expect(asks('Arjun')).toEqual([expect.stringMatching(/ paid 1500$/)]);
  });

  it('R-1207: a member who owes on two plans gets one payment button for each', () => {
    const gymOf = (first: string, second: string) => {
      const s = fixtureGym();
      s.members.push(makeMember({ id: 'm_dev', fullName: 'Dev Patel', phone: '+919800000022' }));
      s.memberships.push(
        makeMembership({ id: 'ms_one', memberId: 'm_dev', planName: first, priceP: 100_000, startsOn: '2026-10-01', endsOn: '2026-10-31' }),
        makeMembership({ id: 'ms_two', memberId: 'm_dev', planName: second, priceP: 80_000, startsOn: '2026-11-01', endsOn: '2026-11-30' }),
      );
      return answerData({ snapshot: s });
    };
    const b = gymOf('Gold', 'Silver');
    const two = [
      { label: { text: 'Record a payment for {plan}', vars: { plan: 'Gold' } }, request: 'Dev Patel paid 1000 of what they owe for Gold from 1 Oct 2026', start: { action: { tool: 'record_payment', input: { member: 'Dev Patel', amount: 1000, method: 'none', note: '' } }, memberId: 'm_dev', membershipId: 'ms_one' } },
      { label: { text: 'Record a payment for {plan}', vars: { plan: 'Silver' } }, request: 'Dev Patel paid 800 of what they owe for Silver from 1 Nov 2026', start: { action: { tool: 'record_payment', input: { member: 'Dev Patel', amount: 800, method: 'none', note: '' } }, memberId: 'm_dev', membershipId: 'ms_two' } },
    ];
    const owes = cardOf(answerAsk('who_owes', { member: 'Dev' }, b));
    expect(owes.number).toBe('₹1,800');
    expect(owes.followUps).toEqual(two);
    expect(JSON.stringify(owes.followUps)).not.toContain('1800');
    const looked = cardOf(answerAsk('member_lookup', { member: 'Dev' }, b)).followUps;
    expect(looked.map((f) => f.label.text)).toEqual(['Renew {name}', 'Record a payment for {plan}', 'Record a payment for {plan}', 'Open their page']);
    expect(looked.slice(1, 3)).toEqual(two);

    // Two terms of one plan: the first day tells them apart.
    const same = cardOf(answerAsk('who_owes', { member: 'Dev' }, gymOf('Monthly', 'Monthly'))).followUps;
    expect(same.map((f) => f.label)).toEqual([
      { text: 'Record a payment for {plan} from {day}', vars: { plan: 'Monthly', day: '1 Oct 2026' } },
      { text: 'Record a payment for {plan} from {day}', vars: { plan: 'Monthly', day: '1 Nov 2026' } },
    ]);

    // One plan: the short words, and the paise stay.
    const s = fixtureGym();
    s.members.push(makeMember({ id: 'm_dev', fullName: 'Dev Patel', phone: '+919800000022' }));
    s.memberships.push(makeMembership({ id: 'ms_one', memberId: 'm_dev', planName: 'Gold', priceP: 100_050, startsOn: '2026-11-01', endsOn: '2026-11-30' }));
    expect(cardOf(answerAsk('who_owes', { member: 'Dev' }, answerData({ snapshot: s }))).followUps).toEqual([{ label: { text: 'Record a payment' }, request: 'Dev Patel paid 1000.5', start: { action: { tool: 'record_payment', input: { member: 'Dev Patel', amount: 1000.5, method: 'none', note: '' } }, memberId: 'm_dev', membershipId: 'ms_one' } }]);
  });

  it('R-1326: "Renew" and "Record a payment" make their card here, for that member and that plan, with no AI', () => {
    const s = fixtureGym();
    // Two people with one name: the button belongs to one of them.
    s.members.push(makeMember({ id: 'm_dev', fullName: 'Dev Patel', phone: '+919800000022' }), makeMember({ id: 'm_dev2', fullName: 'Dev Patel', phone: '+919800000023' }));
    s.memberships.push(
      makeMembership({ id: 'ms_one', memberId: 'm_dev2', planName: 'Gold', priceP: 100_000, startsOn: '2026-10-01', endsOn: '2026-10-31' }),
      makeMembership({ id: 'ms_two', memberId: 'm_dev2', planName: 'Silver', priceP: 80_000, startsOn: '2026-11-01', endsOn: '2026-11-30' }),
    );
    const b = planData({ snapshot: s });
    const buttons = cardOf(answerAsk('member_lookup', { member: 'Dev Patel' }, b, 'm_dev2')).followUps;
    let n = 0;
    const press = (i: number) => {
      const f = buttons[i];
      if (!('request' in f) || !f.start) throw new Error('no card of its own');
      const cards = startedCards(f.start, b, () => `id${(n += 1)}`, f.request);
      expect(cards).toHaveLength(1);
      const c = cards[0];
      if (c.kind !== 'draft' || c.result.kind !== 'draft') throw new Error(`no draft: ${c.kind}`);
      return c.result.draft;
    };
    expect(press(0)).toMatchObject({ tool: 'renew', memberId: 'm_dev2' });
    expect(press(1)).toMatchObject({ tool: 'record_payment', memberId: 'm_dev2', membershipId: 'ms_one', amountP: 100_000 });
    expect(press(2)).toMatchObject({ tool: 'record_payment', memberId: 'm_dev2', membershipId: 'ms_two', amountP: 80_000 });
  });

  it('R-1326: the only payment button stays with its plan when that plan is paid by now, and a booked plan is never paid instead', () => {
    const dev = cardOf(answerAsk('who_owes', { member: 'Dev' }, bookedGym())).followUps[0];
    if (!('request' in dev) || !dev.start) throw new Error('no card of its own');
    // The answer still stands on the page. The desk took the ₹1,000 a moment ago; the booked Quarterly is unpaid.
    const s = bookedGym().snapshot;
    s.payments.push(makePayment({ id: 'p_dev', memberId: 'm_dev', membershipId: 'ms_dev', amountP: 100_000 }));
    const now = planData({ snapshot: s });
    const [c] = startedCards(dev.start, now, () => 'x', dev.request);
    if (c.kind !== 'draft' || c.result.kind !== 'draft') throw new Error('no draft');
    expect(c.result.draft).toMatchObject({ tool: 'record_payment', memberId: 'm_dev', membershipId: 'ms_dev' });
    expect(checkDraft(c.result.draft, now).problems.map((p) => p.message.text)).toEqual([expect.stringMatching(/^Nothing is owed for this plan now/)]);
  });

  it('R-1326: a member archived after the answer gives no card, never the other person of that name', () => {
    const s = fixtureGym();
    s.members.push(makeMember({ id: 'm_dev', fullName: 'Dev Patel', phone: '+919800000022' }), makeMember({ id: 'm_dev2', fullName: 'Dev Patel', phone: '+919800000023' }));
    s.memberships.push(
      makeMembership({ id: 'ms_dev', memberId: 'm_dev', planName: 'Gold', priceP: 100_000, startsOn: '2026-11-01', endsOn: '2026-11-30' }),
      makeMembership({ id: 'ms_dev2', memberId: 'm_dev2', planName: 'Gold', priceP: 100_000, startsOn: '2026-11-01', endsOn: '2026-11-30' }),
    );
    const buttons = cardOf(answerAsk('member_lookup', { member: 'Dev Patel' }, answerData({ snapshot: s }), 'm_dev2')).followUps;
    s.members = s.members.map((m) => (m.id === 'm_dev2' ? { ...m, archived: true } : m));
    const now = planData({ snapshot: s });
    const own = buttons.filter((f) => 'request' in f && f.start);
    expect(own).toHaveLength(2);
    for (const f of own) if ('request' in f && f.start) expect(startedCards(f.start, now, () => 'x', f.request)).toEqual([]);
  });

  it('R-1326: a double tap makes one card; a new tap works after the card is done, for another member, and after other words', () => {
    const b = planData({ snapshot: bookedGym().snapshot });
    const ask = (who: string) => {
      const f = cardOf(answerAsk('who_owes', { member: who }, b)).followUps[0];
      if (!('request' in f) || !f.start) throw new Error('no card of its own');
      return { start: f.start, request: f.request };
    };
    const dev = ask('Dev');
    let n = 0;
    const turn = (id: string, w: typeof dev): Turn => ({ id, request: w.request, spoken: false, status: 'done', cards: startedCards(w.start, b, () => `i${(n += 1)}`, w.request), note: '', fail: null });
    clearTurns();
    expect(startedAlready('k', dev.start, dev.request)).toBe(false);
    const first = turn('t1', dev);
    addTurn('k', first);
    expect(startedAlready('k', dev.start, dev.request)).toBe(true);
    expect(startedAlready('k', { ...dev.start, memberId: 'm_other' }, dev.request)).toBe(false);
    expect(startedAlready('k', { ...dev.start, membershipId: 'ms_dev_next' }, dev.request)).toBe(false); // another plan with the same amount
    expect(startedAlready('other gym', dev.start, dev.request)).toBe(false);
    updateCard('t1', first.cards[0].id, (c) => (c.kind === 'draft' ? { ...c, status: 'done' } : c));
    expect(startedAlready('k', dev.start, dev.request)).toBe(false);
    addTurn('k', turn('t2', dev));
    addTurn('k', turn('t3', ask('Pooja')));
    expect(startedAlready('k', dev.start, dev.request)).toBe(false); // its card is not in view any more: the tap makes a new one
    clearTurns();
  });

  it('R-1207: an archived member who owes is under "Fees due", and the line opens that member\'s page', () => {
    const s = fixtureGym();
    s.members.push(makeMember({ id: 'm_gone', fullName: 'Kabir Joshi', phone: '+919800000023', archived: true }));
    s.memberships.push(makeMembership({ id: 'ms_gone', memberId: 'm_gone', planName: 'Gold', priceP: 100_000, startsOn: '2026-11-01', endsOn: '2026-11-30' }));
    const all = cardOf(answerAsk('who_owes', { member: '' }, answerData({ snapshot: s })));
    expect(all.headline).toEqual({ text: 'Fees due: {n} members', vars: { n: 2 } });
    expect(all.number).toBe('₹3,000');
    // The member id on a line is what makes it a link (assistant/ui/Cards.tsx).
    expect(all.rows.find((r) => r.label === 'Kabir Joshi')).toMatchObject({ memberId: 'm_gone', detail: { vars: { amount: '₹1,000' } } });
  });

  it('R-1186: a renewed member is on no "ending" list, and their card says when the next plan starts', () => {
    const s = fixtureGym();
    // Preeti's plan ends on 15 Nov; her next one starts after a gap of a week.
    s.memberships.push(makeMembership({ id: 'ms_preeti_next', memberId: 'm_preeti', planName: 'Monthly', startsOn: '2026-11-23', endsOn: '2026-12-22' }));
    const b = answerData({ snapshot: s });
    expect(ids(cardOf(answerAsk('list_members', list({ group: 'ending', days: 7 }), b)))).toEqual([]);
    const card = cardOf(answerAsk('member_lookup', { member: 'Preeti' }, b));
    expect(card.rows.find((r) => r.key === 'renewed')).toMatchObject({ label: 'Plan', detail: { text: 'Renewed, starts {day}', vars: { day: '23 Nov 2026' } } });
    expect(card.rows.find((r) => r.key === 'ends')?.detail?.vars).toEqual({ day: '15 Nov 2026' });
    expect(cardOf(answerAsk('member_lookup', { member: 'Pooja' }, b)).rows.find((r) => r.key === 'renewed')).toBeUndefined();
  });

  it('week_summary: last week from weekNumbers, this week Monday to today', () => {
    const last = cardOf(answerAsk('week_summary', { week: 'last_week' }, d));
    expect(last.number).toBe('₹3,700');
    expect(last.rows.find((r) => r.key === 'sold')?.detail?.vars).toEqual({ n: 1 });
    expect(last.rows.find((r) => r.key === 'dues')?.detail).toEqual({ text: '{amount} · 1 member', vars: { amount: '₹2,000' } }); // R-894: not "1 members"
    const now = cardOf(answerAsk('week_summary', { week: 'this_week' }, d));
    expect(now.headline.vars).toEqual({ when: '9 Nov 2026 – 12 Nov 2026' });
    expect(now.rows.find((r) => r.key === 'visits')?.detail?.vars).toEqual({ n: 3 });
    expect(now.rows.find((r) => r.key === 'new')?.detail?.vars).toEqual({ n: 1 });
  });

  it('gym_numbers: every topic', () => {
    const t = (topic: ToolInputs['gym_numbers']['topic']) => cardOf(answerAsk('gym_numbers', { topic }, d));
    expect(t('members_by_plan').rows.map((r) => [r.label, r.detail?.vars?.n])).toEqual([['Monthly', 2], ['Quarterly', 2]]);
    expect(t('members_by_gender').rows.map((r) => [r.label, r.detail?.vars?.n])).toEqual([['Women', 2], ['Men', 2]]);
    expect(t('members_by_batch').rows.map((r) => r.label)).toEqual(['Evening', 'Morning 6-8']);
    expect(t('plans_and_prices').rows.map((r) => r.label)).toEqual(['Monthly', 'Quarterly', 'PT 12 sessions']);
    expect(t('enquiries').number).toBe('2');
    expect(t('followups_today').rows.map((r) => r.label)).toEqual(['Amit Jain']);
    expect(t('trainers').rows.map((r) => [r.label, r.detail?.vars?.n])).toEqual([['Rohit', 1]]);
    expect(t('without_app').number).toBe('4');
    expect(t('birthdays_week').number).toBe('2');
  });

  it('how_to goes to the help assistant', () => {
    expect(answerAsk('how_to', { question: 'How do I add a trainer?' }, d)).toEqual({ kind: 'help', question: 'How do I add a trainer?' });
  });

  it('periods: India weeks start Monday; custom ranges are put in order and stop at today', () => {
    expect(periodRange('this_week', '', '', TODAY)).toEqual({ from: '2026-11-09', to: TODAY });
    expect(periodRange('last_month', '', '', TODAY)).toEqual({ from: '2026-10-01', to: '2026-10-31' });
    expect(periodRange('custom', '2026-12-31', '2026-11-01', TODAY)).toEqual({ from: '2026-11-01', to: TODAY });
    expect(periodRange('custom', 'nope', '', TODAY)).toEqual({ from: '2026-11-01', to: TODAY });
  });
});

describe('the context sent to the AI', () => {
  const s = fixtureGym();
  const ctx = buildAssistContext(s, TODAY, 'both');

  it('holds the gym, the day, plans, batches and trainers', () => {
    expect(ctx).toEqual({
      gym: 'Iron Temple Fitness',
      today: TODAY,
      weekday: 'Thursday',
      plans: [
        { name: 'Monthly', price: 1200, months: 1 },
        { name: 'Quarterly', price: 4500, months: 3 },
        { name: 'PT 12 sessions', price: 6000, months: 1 },
      ],
      morePlans: false,
      batches: ['Evening', 'Morning 6-8'],
      trainers: ['Rohit'],
      messageLang: 'both',
    });
  });

  // R-999 (F332): the plans were cut at 30 with no word; now up to 100, and the AI is told when there are more.
  it('up to 100 active plans, then "more plans"', () => {
    const many = (n: number) => ({ ...s, plans: [...Array(n)].map((_, i) => ({ ...s.plans[0], id: `m${i}`, name: `Plan ${i}`, sortOrder: i, active: true })) });
    const forty = buildAssistContext(many(40), TODAY, 'both');
    expect(forty.plans).toHaveLength(40);
    expect(forty.morePlans).toBe(false);
    const lots = buildAssistContext(many(101), TODAY, 'both');
    expect(lots.plans).toHaveLength(100);
    expect(lots.morePlans).toBe(true);
  });

  it('never a member, a phone, a due or a visit', () => {
    const text = JSON.stringify(ctx);
    for (const m of s.members) {
      expect(text).not.toContain(m.fullName.split(' ')[0]);
      expect(text).not.toContain(m.phone.slice(-10));
    }
    expect(text).not.toMatch(/\d{10}/);
    expect(text).not.toContain('2026-10-25');
    expect(Object.keys(ctx).sort()).toEqual(['batches', 'gym', 'messageLang', 'morePlans', 'plans', 'today', 'trainers', 'weekday']);
  });
});

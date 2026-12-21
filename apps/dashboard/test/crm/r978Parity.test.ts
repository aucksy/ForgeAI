/**
 * R-978 slice 1, field parity (owner, 10 Dec 2026: "everything from the original form, and both are the same"). One
 * test per row of docs/designs/R-978.md section 11 that saves data or has a default or a rule: the saved data, the
 * default, and the rule, for a person added by hand and for one added from a request (the same journey).
 * Rows that are only a place on the screen (where a box sits) are checked in e2e/r978-uat.spec.mjs.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { emptySnapshot, LocalCrmData, memoryStore } from '../../src/crm/data/local';
import type { SellMembershipInput } from '../../src/crm/data/adapter';
import { addDays } from '../../src/crm/logic/dates';
import { dueOnOf, feeDueRows, PAY_BY_MAX_DAYS } from '../../src/crm/logic/feeDue';
import { journeyDone, journeyForm, journeySale, saveMemberJourney } from '../../src/crm/logic/memberJourney';
import { SELL_STEPS, sellStepAfter, sellStepBefore, sellStepOfProblem, STEP_KEYS, stepAfter, stepBefore, stepOfField } from '../../src/crm/ui/forms/MemberSteps';
import { validateMember } from '../../src/crm/logic/members';
import { passFields } from '../../src/crm/logic/passMembers';
import { discountPaise, saleDefaults, validateSale } from '../../src/crm/logic/selling';
import { memberPrefill } from '../../src/crm/logic/selfJoin';
import { messageGym } from '../../src/crm/logic/whatsapp';
import type { EnquirySelfJoin, MemberDraft } from '../../src/crm/types';

const TODAY = '2026-11-20';
const SRC = (p: string) => readFileSync(fileURLToPath(new URL(`../../src/crm/${p}`, import.meta.url)), 'utf8');
const newDb = () => new LocalCrmData({ store: memoryStore(), seed: () => emptySnapshot(0, 'Gym') });
const PLAN = { name: 'Monthly', durationUnit: 'month', durationCount: 1, priceP: 150000, joiningFeeP: 50000, description: null, active: true, sortOrder: 1 };
const JOIN = {
  v: 1, name: 'Riya Sharma', gender: 'female', planId: 'p', planName: 'Monthly', durationUnit: 'month', durationCount: 1, priceP: 150000,
  joiningFeeP: 50000, totalP: 200000, startsOn: TODAY, pay: 'desk', paid: false, phoneChecked: true, lang: 'en',
  consents: { adultAt: 1, healthAt: 1, wording: TODAY }, at: 1,
} as unknown as EnquirySelfJoin;
const REQUEST = { name: 'Riya Sharma', phone: '+919829041122', selfJoin: JOIN };
const VOLATILE = new Set(['id', 'memberId', 'membershipId', 'planId', 'createdAt', 'updatedAt', 'requestId', 'ver', 'dueSetAt', 'gymId']);
const clean = (rows: unknown) => JSON.parse(JSON.stringify(rows, (k, v) => (VOLATILE.has(k) ? undefined : v)));

type Way = 'hand' | 'request';

/**
 * One person through the journey. `way`: by hand (empty boxes) or from Riya's request (her boxes filled in); the desk
 * types the rest, More details included. `sale`: what the Payment part saves (the member id is filled in).
 */
async function join(way: Way, sale: (planId: string) => Omit<SellMembershipInput, 'memberId'>, pass = '') {
  const db = newDb();
  const plan = await db.createPlan(PLAN as never);
  const opened = journeyForm(way === 'request' ? memberPrefill(REQUEST) : null, TODAY);
  const typed = {
    ...opened,
    fullName: opened.fullName || 'Riya Sharma',
    phone: opened.phone || '98290 41122',
    gender: opened.gender || 'female',
    dateOfBirth: '1998-04-02',
    email: 'riya@example.com',
    address: '12 MG Road',
    emergencyName: 'Asha Sharma',
    emergencyPhone: '98290 41199',
    batch: 'Morning 6-8',
    notes: 'Knee injury',
  };
  const checked = validateMember(typed, TODAY);
  if (!checked.ok) throw new Error(checked.message);
  const person = { ...checked.value, archived: false, photoUri: null, ...passFields(Boolean(pass), pass, undefined, TODAY) } as MemberDraft;
  const done = await saveMemberJourney(db, { person, linked: null, sale: sale(plan.id) });
  return { db, plan, done, snap: await db.load() };
}

/** Riya pays ₹1,000 of ₹1,800 now (₹200 off, Festival offer), by UPI, the rest by the pay-by day. */
const partPay = (planId: string) =>
  journeySale({
    memberId: '', planId, startsOn: TODAY, priceP: 130000, joiningFeeP: 50000, notes: 'Wants the morning batch', collectNowP: 100000,
    method: 'upi', reference: 'UPI 5512', paidOn: TODAY, soldBy: 'desk-1', soldByName: 'Vikas', requestId: 'r978-parity',
    discountReason: 'Festival offer', dueOn: addDays(TODAY, 7), listPriceP: null, upiTo: 'irontemple@okhdfc',
  });

describe('rows 1-11: the person, the same boxes and the same saved data both ways', () => {
  it('rows 1-3, 5-8, 10: name, number, joining date, gender, date of birth, email, address, emergency contact, batch and notes are saved', async () => {
    for (const way of ['hand', 'request'] as const) {
      const { snap } = await join(way, partPay);
      expect(snap.members[0]).toMatchObject({
        fullName: 'Riya Sharma', phone: '+919829041122', joinedOn: TODAY, gender: 'female', dateOfBirth: '1998-04-02',
        email: 'riya@example.com', address: '12 MG Road', emergencyName: 'Asha Sharma', batch: 'Morning 6-8', notes: 'Knee injury',
      });
      expect((snap.members[0].emergencyPhone ?? '').replace(/\D/g, '')).toContain('9829041199');
    }
  });
  it('row 3: Joining date starts at today on both ways in', () => {
    expect(journeyForm(null, TODAY).joinedOn).toBe(TODAY);
    expect(journeyForm(memberPrefill(REQUEST), TODAY).joinedOn).toBe(TODAY);
  });
  it('row 5: a request fills in the gender the person gave; by hand it starts empty', () => {
    expect(journeyForm(memberPrefill(REQUEST), TODAY).gender).toBe('female');
    expect(journeyForm(null, TODAY).gender).toBe('');
  });
  it('row 9: "Comes with a pass" saves the pass company on both ways in, and the box shows on requests too', async () => {
    for (const way of ['hand', 'request'] as const) {
      const { snap } = await join(way, () => null as never, 'Cultpass');
      expect(snap.members[0]).toMatchObject({ passCompany: 'cultpass', passSince: TODAY });
    }
    expect(SRC('ui/forms/MemberFormSheet.tsx')).not.toContain("mode !== 'request') && (\n      <PassField");
  });
  it('rows 4, 6-8, 10, 11: the rarely used boxes sit under More details (the photo moved to the name step, F453)', () => {
    const form = SRC('ui/forms/MemberFormSheet.tsx');
    // R-978 redesign: the boxes are one block, shown on the Check step under "More details (optional)".
    const more = form.indexOf('const moreFields = (');
    expect(more).toBeGreaterThan(0);
    expect(form).toContain('{moreOpen && <div style={{ marginTop: space.md }}>{moreFields}</div>}');
    // F453 (R-1103 #7): the photo row is its own block, shown on the name step (test/crm/f453PhotoStep.test.ts).
    expect(form.indexOf('FORM_PHOTO_WORDS.label')).toBeLessThan(more);
    for (const box of ["t('Date of birth (optional)')", "t('Email (optional)')", "t('Address (optional)')", "t('Emergency contact (optional)')", "t('Notes (optional)')", 'Can train at every branch']) {
      expect(form.indexOf(box), box).toBeGreaterThan(more);
    }
  });
});

describe('rows 12-14: a number already on the list', () => {
  it('row 13: the same name asks "This number is already on your list" first (never a quiet link); archived gets "Bring them back"', () => {
    const form = SRC('ui/forms/MemberFormSheet.tsx');
    expect(form).toContain("if (hit.kind === 'other' || hit.kind === 'same') {");
    expect(form).not.toContain("if (hit.kind === 'same') link = hit.member;");
    expect(form).toContain("if (hit.kind === 'same' && hit.member.archived) {\n        setArchivedClash(hit.member);");
  });
  it('rows 13-14 and 16: Yes works the plan out again for that member: no second joining fee, Starts on after their plan', async () => {
    const db = newDb();
    const plan = await db.createPlan(PLAN as never);
    const m = await db.createMember({ fullName: 'Riya Sharma', phone: '+919829041122', joinedOn: TODAY, archived: false, photoUri: null } as MemberDraft);
    await db.sellMembership({ memberId: m.id, planId: plan.id, startsOn: TODAY, priceP: 150000, joiningFeeP: 50000, notes: null, collectNowP: 200000, method: 'cash', reference: null, paidOn: TODAY, soldBy: null, requestId: 'first' });
    const snap = await db.load();
    const fresh = saleDefaults([], plan, TODAY);
    const linked = saleDefaults(snap.memberships.filter((x) => x.memberId === m.id), plan, TODAY, snap.payments);
    expect(fresh).toMatchObject({ startsOn: TODAY, joiningFeeP: 50000 });
    expect(linked.joiningFeeP).toBe(0);
    expect(linked.startsOn > TODAY).toBe(true);
    // The useSale defaults follow the linked member (memberId: linked?.id), so Yes changes them.
    expect(SRC('ui/forms/MemberFormSheet.tsx')).toContain('useSale({ memberId: linked?.id ?? savedMember?.id ?? null');
  });
});

describe('rows 15-24: Payment keeps every live default and rule', () => {
  it('row 16: the desk cannot remove the joining fee for a new member; a member with a plan has none to pay', () => {
    const sale = { planId: 'p', startsOn: TODAY, priceP: 150000, joiningFeeP: 0, collectNowP: 0, listPriceP: 150000, listJoiningFeeP: 50000 };
    expect(validateSale(sale, [], TODAY, 'staff')?.message).toBe('The joining fee for a new member is ₹500. Only the owner can remove it.');
    expect(validateSale(sale, [], TODAY, 'owner')).toBeNull();
  });
  it('row 17: Discount in ₹ or %; a percent is whole rupees rounded down', () => {
    expect(discountPaise(150000, 20000, false)).toBe(20000);
    expect(discountPaise(150000, 1000, true)).toBe(15000);
    expect(discountPaise(149900, 1000, true)).toBe(14900);
    expect(discountPaise(150000, 333, true)).toBe(4900);
  });
  it('row 18: a discount needs a reason; the reason is saved', async () => {
    const sale = { planId: 'p', startsOn: TODAY, priceP: 130000, joiningFeeP: 50000, collectNowP: 0, listPriceP: 150000, discountReason: '' };
    expect(validateSale(sale, [], TODAY)?.message).toBe('Pick a reason for the discount.');
    const { snap } = await join('hand', partPay);
    expect(snap.memberships[0]).toMatchObject({ priceP: 130000, discountReason: 'Festival offer' });
  });
  it('rows 19-20: Received now starts blank and Received on starts at today, on every way in (as live Sell)', () => {
    const sell = SRC('ui/forms/SellMembershipSheet.tsx');
    expect(sell).toContain("const collectText = collectTyped ?? '';");
    expect(sell).not.toContain('prefillFull');
    expect(sell).toContain('const [paidOn, setPaidOn] = useState(today);');
  });
  it('rows 21-23: Paid by, Payment reference and the plan note are saved', async () => {
    for (const way of ['hand', 'request'] as const) {
      const { snap } = await join(way, partPay);
      expect(snap.payments[0]).toMatchObject({ amountP: 100000, method: 'upi', reference: 'UPI 5512', paidOn: TODAY, upiTo: 'irontemple@okhdfc' });
      expect(snap.memberships[0].notes).toBe('Wants the morning batch');
    }
    // The note box is in the shared Payment part, so Sell and the one form both have it.
    expect(SRC('ui/forms/SellMembershipSheet.tsx')).toContain('<TextField label={t(SALE_WORDS.planNotes)} value={sale.notes} onChange={sale.setNotes} multiline />');
    expect(SRC('ui/forms/MemberFormSheet.tsx')).toContain("sale.input('', taker)");
  });
  it('row 24: Still due after a part payment', async () => {
    const { done, snap } = await join('hand', partPay);
    expect(journeyDone(done, messageGym(snap)).lines.map((l) => l.key)).toEqual(['member', 'receipt', 'due']);
    expect(journeyDone(done, messageGym(snap)).lines[2].values.amount).toBe('₹800');
  });
});

describe('rows 25-26, 30: the Due amount reminder (R-893) and the bell', () => {
  it('row 25: Pay the rest by starts 7 days on, at most 60; it shows whenever money is left due', () => {
    const sell = SRC('ui/forms/SellMembershipSheet.tsx');
    expect(sell).toContain('const [dueOn, setDueOn] = useState(addDays(today, 7));');
    expect(sell).toContain('{dueNeeded && <DueReminder sale={sale} appUser={appUser} />}');
    expect(PAY_BY_MAX_DAYS).toBe(60);
  });
  it('rows 25 and 30: a part payment saves the pay-by day (sale day + 7) on both ways, and the bell lists them that day', async () => {
    for (const way of ['hand', 'request'] as const) {
      const { snap } = await join(way, partPay);
      const ms = snap.memberships[0];
      expect(dueOnOf(ms)).toBe(addDays(TODAY, 7));
      const bell = feeDueRows({ members: snap.members, memberships: snap.memberships, payments: snap.payments, today: addDays(TODAY, 7) });
      expect(bell.rows.map((r) => r.name)).toEqual(['Riya Sharma']);
      expect(feeDueRows({ members: snap.members, memberships: snap.memberships, payments: snap.payments, today: addDays(TODAY, 6) }).rows).toEqual([]);
    }
  });
  it('row 26: "the app reminds them too" is passed for app users (Add to list, a linked app member, a request)', () => {
    const form = SRC('ui/forms/MemberFormSheet.tsx');
    expect(form).toContain("const appUser = Boolean(fromApp || linked?.appUserId || savedMember?.appUserId || mode === 'request');");
    expect(form).toContain('appUser={appUser} stepped />');
  });
});

describe('row 33 and both ways: the same rows', () => {
  it('a part payment by hand and from a request writes identical member, membership and payment rows', async () => {
    const byHand = await join('hand', partPay);
    const fromRequest = await join('request', partPay);
    expect(clean(fromRequest.snap.members)).toEqual(clean(byHand.snap.members));
    expect(clean(fromRequest.snap.memberships)).toEqual(clean(byHand.snap.memberships));
    expect(clean(fromRequest.snap.payments)).toEqual(clean(byHand.snap.payments));
    expect(journeyDone(fromRequest.done, messageGym(fromRequest.snap)).message).toBe(journeyDone(byHand.done, messageGym(byHand.snap)).message);
  });
  it('row 33: Approve on a request paid online saves through the same journey', () => {
    expect(SRC('ui/JoinedOnlineCard.tsx')).toContain('saveMemberJourney({ createMember, setMemberArchived, sellMembership }');
  });
});

describe('R-978 redesign (11 Dec 2026): one step-by-step form, the same for every way in', () => {
  it('the steps go Number, Name, Plan, Payment, Check; Payment is skipped when nothing is sold here', () => {
    expect(STEP_KEYS).toEqual(['number', 'name', 'plan', 'payment', 'check']);
    expect(stepAfter('plan', true)).toBe('payment');
    expect(stepAfter('plan', false)).toBe('check');
    expect(stepAfter('payment', true)).toBe('check');
    expect(stepBefore('check', true)).toBe('payment');
    expect(stepBefore('check', false)).toBe('plan');
    expect(stepBefore('number', true)).toBeNull();
  });
  it('a wrong box found on save opens its step: number, name, else Check (More details)', () => {
    expect(stepOfField('phone')).toBe('number');
    expect(stepOfField('fullName')).toBe('name');
    expect(stepOfField('joinedOn')).toBe('name');
    expect(stepOfField('email')).toBe('check');
    expect(stepOfField('emergencyPhone')).toBe('check');
  });
  it('every live box has a step (parity rows 1-27): none dropped', () => {
    const form = SRC('ui/forms/MemberFormSheet.tsx');
    const at = (k: string) => form.indexOf(`{step === '${k}' && `);
    const number = at('number');
    const name = at('name');
    const plan = at('plan');
    const pay = at('payment');
    const check = at('check');
    expect([number, name, plan, pay, check].every((i) => i > 0)).toBe(true);
    const between = (a: number, b: number, what: string) => {
      const i = form.indexOf(what, a);
      expect(i > a && i < b, what).toBe(true);
    };
    between(number, name, '{numberFields}');
    between(number, name, '<SameNumberAsk');
    between(number, name, '{archivedBanner}');
    between(name, plan, '{nameField}');
    between(name, plan, "label={t('Joining date')}");
    between(plan, pay, '<SalePlanFields sale={sale} tiles />');
    between(plan, pay, 'data-testid="r978-no-plan"');
    between(plan, pay, '{!locked && passField}');
    between(plan, pay, 'locked.summary');
    between(pay, check, '<SalePaymentFields sale={sale}');
    between(check, form.length, 'data-testid="r978-more-details"');
    // The request's Decline stays at the far left of the footer on every step.
    expect(form).toContain('{oneForm.footerLeft}');
    // The Payment step keeps every payment box (Sell and Renew use the same stepped Payment part).
    const sell = SRC('ui/forms/SellMembershipSheet.tsx');
    for (const box of ['label="Discount (optional)"', 'data-testid="sale-full"', 'data-testid="sale-nothing"', '<ChoiceTiles label="Paid by" testIdPrefix="sale-paid-by-"', 'label="Received on"', 'Pay the rest by', 'SALE_WORDS.reference', 'SALE_WORDS.planNotes', 'label="Reason for discount"', 'label="Joining fee"']) {
      expect(sell, box).toContain(box);
    }
  });
});

describe('R-978 redesign: Sell and Renew use the same steps, without Number and Name', () => {
  it('step order: Plan -> Payment -> Check and save', () => {
    expect(SELL_STEPS).toEqual(['plan', 'payment', 'check']);
    expect(sellStepAfter('plan')).toBe('payment');
    expect(sellStepAfter('payment')).toBe('check');
    expect(sellStepAfter('check')).toBeNull();
    expect(sellStepBefore('plan')).toBeNull();
    expect(sellStepBefore('payment')).toBe('plan');
    expect(sellStepBefore('check')).toBe('payment');
  });
  it('a problem found on save opens the step that holds its box', () => {
    expect(sellStepOfProblem('plan')).toBe('plan');
    expect(sellStepOfProblem('startsOn')).toBe('plan');
    for (const f of ['priceP', 'joiningFeeP', 'collectNowP', 'paidOn', 'discountReason', 'dueOn']) expect(sellStepOfProblem(f), f).toBe('payment');
  });
  it('the sheet shows the steps, the same stepped Payment part and the live bill', () => {
    const sell = SRC('ui/forms/SellMembershipSheet.tsx');
    const at = (k: string) => sell.indexOf(`{step === '${k}' && `);
    const [plan, pay, check] = [at('plan'), at('payment'), at('check')];
    expect(plan > 0 && plan < pay && pay < check).toBe(true);
    expect(sell.indexOf('<SalePlanFields sale={sale} tiles />', plan)).toBeLessThan(pay);
    const p = sell.indexOf('appUser={Boolean(view.member.appUserId)} stepped />', pay);
    expect(p > pay && p < check).toBe(true);
    expect(sell).toContain('<StepNav items={items}');
    expect(sell).toContain('<JourneyBill name={view.member.fullName}');
    expect(sell.indexOf('testId="r978-check-plan"', check)).toBeGreaterThan(check);
    expect(sell.indexOf('testId="r978-check-payment"', check)).toBeGreaterThan(check);
  });
  it('only Confirm saves: Next and Change never write; the join note "No plan yet" goes once a plan is sold', () => {
    const sell = SRC('ui/forms/SellMembershipSheet.tsx');
    // sellMembership is called in submit only, and submit is wired to the Confirm button only.
    expect(sell.match(/sellMembership\(/g)?.length).toBe(1);
    expect(sell.match(/onClick=\{submit\}/g)?.length).toBe(1);
    expect(sell).toContain('<Button onClick={submit} disabled={saving} data-testid="sell-confirm">');
    expect(SRC('ui/JoinedNote.tsx')).toContain('if (!done.sold && snapshot.memberships.some((m) => m.memberId === memberId)) return null;');
  });
});

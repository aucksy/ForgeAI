/**
 * R-978 (admin onboarding v2, slice 1; owner approved prototype v2 on 10 Dec 2026: "Yes, all 3"). One test per
 * "Sees" / "Must NOT see" line of docs/designs/R-978.md and per G2 round-1 finding: the one member form everywhere a
 * new person is added, Decline on app and web requests, the UPI ID a desk UPI payment went to, and "Same person?".
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { emptySnapshot, LocalCrmData, memoryStore } from '../../src/crm/data/local';
import {
  declinedLine,
  declinedOf,
  declineMessage,
  declinePatch,
  DECLINE_REASONS,
  DECLINE_WORDS,
  isAlreadyDone,
  moneyToGiveBack,
  reopenPatch,
} from '../../src/crm/logic/decline';
import type { JoinPayState } from '../../src/crm/logic/joinPay';
import { formTitle, mainButton, numberOnList, ONE_FORM_WORDS, upiToFor } from '../../src/crm/logic/oneForm';
import { journeyDone, journeyForm, journeySale, JourneyPlanError, saveMemberJourney } from '../../src/crm/logic/memberJourney';
import { validateMember } from '../../src/crm/logic/members';
import { memberPrefill } from '../../src/crm/logic/selfJoin';
import { saidReceipt } from '../../src/crm/logic/renewPay';
import { buildReceiptDoc } from '../../src/crm/logic/receiptDoc';
import { messageGym, receiptMessage } from '../../src/crm/logic/whatsapp';
import { HINGLISH } from '../../src/crm/lang/hinglish';
import type { JoinPay, RenewPay } from '../../src/crm/pay/payApi';
import type { EnquirySelfJoin, Gender, MemberDraft } from '../../src/crm/types';

const TODAY = '2026-11-20';
const SRC = (p: string) => readFileSync(fileURLToPath(new URL(`../../src/crm/${p}`, import.meta.url)), 'utf8');

const draft = (over: Partial<MemberDraft> = {}): MemberDraft =>
  ({
    fullName: 'Riya Sharma',
    phone: '+919829041122',
    email: null,
    gender: 'female',
    dateOfBirth: null,
    address: null,
    emergencyName: null,
    emergencyPhone: null,
    joinedOn: TODAY,
    photoUri: null,
    notes: null,
    archived: false,
    batch: null,
    ...over,
  }) as MemberDraft;

const JOIN = {
  v: 1, name: 'Riya Sharma', gender: 'female', planId: 'plan-3m', planName: '3 months', durationUnit: 'month', durationCount: 3,
  priceP: 450000, joiningFeeP: 0, totalP: 450000, startsOn: '2026-11-22', pay: 'desk', paid: false, phoneChecked: true, lang: 'en',
  consents: { adultAt: 1, healthAt: 1, wording: '2026-11-20' }, at: 1,
} as unknown as EnquirySelfJoin;

const pay = (o: Partial<JoinPay> = {}): JoinPay =>
  ({
    id: 'pr_bbbbbbbbbbbbbbbbbbbb', kind: 'join', memberId: null, ref: 'join-1', amountP: 450000, label: 'Joining', note: '',
    upiId: null, payee: 'Iron Temple', provider: null, providerName: null, testMode: false, url: null, status: 'paid', failed: false,
    paidP: 450000, method: 'upi', paymentId: null, paidAt: '2026-11-20T04:00:00.000Z', late: false, receiptNo: null, recorded: false,
    createdAt: '2026-11-20T04:00:00.000Z', expiresAt: null, said: false, ...o,
  }) as unknown as JoinPay;

const taker = { id: 'desk-1', name: 'Vikas' };
const newDb = () => new LocalCrmData({ store: memoryStore(), seed: () => emptySnapshot(0, 'Gym') });

async function memberWithPlan(db: LocalCrmData) {
  const m = await db.createMember(draft());
  const plan = await db.createPlan({ name: 'Monthly', durationUnit: 'month', durationCount: 1, priceP: 200000, joiningFeeP: 0, description: null, active: true, sortOrder: 1 } as never);
  return { m, plan };
}

describe('the one form: title and the main button say what happens', () => {
  it('a request from the app or the web page is a "Membership request"; everything else is "Add member"', () => {
    expect(formTitle('request')).toBe('Membership request');
    expect(formTitle('request', 'Riya Sharma')).toBe('Riya’s membership request');
    expect(formTitle('add')).toBe('Add member');
    expect(formTitle('enquiry')).toBe('Add member');
  });
  it('a request: "Approve and make member", or "Approve, {due} still due" when money is left', () => {
    expect(mainButton({ mode: 'request', noPlan: false, dueP: 0 })).toEqual({ words: 'Approve and make member', due: false });
    expect(mainButton({ mode: 'request', noPlan: false, dueP: 200000 })).toEqual({ words: 'Approve, {due} still due', due: true });
  });
  it('Add member: with no plan it never talks about money; money taken now is named', () => {
    expect(mainButton({ mode: 'add', noPlan: true, dueP: 200000 })).toEqual({ words: 'Add member', due: false });
    expect(mainButton({ mode: 'add', noPlan: false, dueP: 200000 }).words).toBe('Add member, {due} still due');
    expect(mainButton({ mode: 'add', noPlan: false, dueP: 0, takeP: 200000 }).words).toBe('Add member and take {amount}');
  });
});

describe('every entry point for a new person opens the one form', () => {
  it('Members > Add member and Joined in the app > Add to list use MemberFormSheet (the one form by default)', () => {
    expect(SRC('ui/screens/Members.tsx')).toContain('<MemberFormSheet');
    // "Add to list" in Members > Joined in the app pre-fills the same Members > Add member form (prefillNextAdd).
    expect(SRC('ui/screens/Members.tsx')).toContain('prefillNextAdd({ fullName: m.name, fromAppMember: m.memberId })');
  });
  it('Enquiries > Add as member and Today > Make member: the one form, with no Sell membership step after it', () => {
    const enq = SRC('ui/screens/Enquiries.tsx');
    // R-1082: a desk request from the app opens the same form with the number marked verified.
    // R-1189: and it says who asked, above the first step.
    expect(enq).toContain("oneForm={{ mode: 'enquiry', intro: deskAskIntro, phoneChecked: deskAskOf(enquiry) !== null, beforeSave: deskAskBeforeSave({ updateEnquiry }, enquiry) }}");
    expect(enq).toContain("hasRealName(enquiry.name) ? t(ONE_FORM_WORDS.deskAsk, { name: firstName(enquiry.name) }) : t(ONE_FORM_WORDS.deskAskNoName)");
    expect(enq).toContain('<RequestSheet');
    expect(enq).not.toContain('SellMembershipSheet');
    expect(SRC('ui/JoinedOnlineCard.tsx')).toContain('<MakeMemberFlow');
  });
  it('R-1189: the form opens at firstStep; the line of who asked and "Cancel" stand on that step', () => {
    const form = SRC('ui/forms/MemberFormSheet.tsx').replace(/\r\n/g, '\n');
    expect(form).toContain('useState<StepKey>(firstShown)');
    expect(form).toContain('useState(STEP_KEYS.indexOf(firstShown))');
    expect(form.split('oneForm?.intro').length, 'the line is drawn in one place').toBe(2);
    const line = form.indexOf('{step === firstShown && !asking && oneForm?.intro ?');
    expect(line).toBeGreaterThan(0);
    expect(line).toBeLessThan(form.indexOf("{step === 'number' && asking && askProps"));
    expect(form).toContain('prev && step !== firstShown ?');
  });
  it('R-1189: who asked, in the words of the plan, each with its Hinglish twin', () => {
    expect(ONE_FORM_WORDS.deskAsk).toBe('{name} asked your gym to add them as a member. Their number is verified with WhatsApp.');
    expect(ONE_FORM_WORDS.deskAskNoName).toBe('This person asked your gym to add them as a member. Their number is verified with WhatsApp.');
    expect(HINGLISH[ONE_FORM_WORDS.deskAsk]).toContain('{name} ne');
    expect(HINGLISH[ONE_FORM_WORDS.deskAskNoName]).toContain('WhatsApp se verify');
  });
  it('Approve on a request paid online: the one form with Plan and Payment locked, the money path unchanged', () => {
    const card = SRC('ui/JoinedOnlineCard.tsx');
    expect(card).toContain('<PaidSummary');
    expect(card).toContain('claimReceipt(key, pay.id)');
    // G2 round 1: Approve never attaches a request to a member with another name silently: the form asked first.
    expect(card).toContain('linked ?? findDuplicatePhone');
    expect(card).not.toMatch(/let member = findDuplicatePhone\(snapshot\.members, enquiry\.phone\)/);
  });
  it('MemberDetail Sell / Renew shares the Plan and Payment parts of the one form', () => {
    const sell = SRC('ui/forms/SellMembershipSheet.tsx');
    expect(sell).toContain('export function SalePlanFields');
    expect(sell).toContain('export function SalePaymentFields');
    expect(SRC('ui/forms/MemberFormSheet.tsx')).toContain('<SalePaymentFields');
  });
});

describe('which UPI ID the money went to (desk only)', () => {
  it('a desk UPI payment keeps the gym UPI ID shown at that moment', () => {
    expect(upiToFor({ method: 'upi', gymUpiId: 'irontemple@okhdfc' })).toBe('irontemple@okhdfc');
  });
  it('money paid against a request keeps the ID that request showed, even after the gym changed its ID', () => {
    expect(upiToFor({ method: 'upi', payUpiId: 'old@okhdfc', gymUpiId: 'new@okaxis' })).toBe('old@okhdfc');
  });
  it('cash, a payment company, or no valid ID: nothing', () => {
    expect(upiToFor({ method: 'cash', gymUpiId: 'irontemple@okhdfc' })).toBeNull();
    expect(upiToFor({ method: 'upi', provider: 'razorpay', gymUpiId: 'irontemple@okhdfc' })).toBeNull();
    expect(upiToFor({ method: 'upi', gymUpiId: '' })).toBeNull();
    expect(upiToFor({ method: 'upi', gymUpiId: 'not an id' })).toBeNull();
  });
  it('the store keeps upiTo on a UPI sale and a UPI payment, never on cash', async () => {
    const db = newDb();
    const { m, plan } = await memberWithPlan(db);
    const sale = await db.sellMembership({
      memberId: m.id, planId: plan.id, startsOn: TODAY, priceP: 200000, joiningFeeP: 0, notes: null, collectNowP: 100000,
      method: 'upi', reference: null, paidOn: TODAY, soldBy: null, requestId: 'r978-sale', upiTo: 'irontemple@okhdfc',
    });
    expect(sale.payment?.upiTo).toBe('irontemple@okhdfc');
    const more = await db.recordPayment({
      memberId: m.id, membershipId: sale.membership.id, amountP: 50000, method: 'upi', paidOn: TODAY, reference: null, note: null,
      collectedBy: null, requestId: 'r978-collect', upiTo: 'irontemple@okhdfc',
    });
    expect(more.upiTo).toBe('irontemple@okhdfc');
    const cash = await db.recordPayment({
      memberId: m.id, membershipId: sale.membership.id, amountP: 50000, method: 'cash', paidOn: TODAY, reference: null, note: null,
      collectedBy: null, requestId: 'r978-cash', upiTo: 'irontemple@okhdfc',
    });
    expect(cash.upiTo ?? null).toBeNull();
  });
  it('every desk UPI payment path passes upiTo: sale, Collect payment, renew "said" receipts, saveOnline, Approve', () => {
    expect(SRC('ui/forms/SellMembershipSheet.tsx')).toContain('upiToFor(');
    expect(SRC('ui/forms/CollectPaymentSheet.tsx')).toContain('upiToFor(');
    expect(SRC('logic/renewPay.ts')).toContain('upiToFor(');
    expect(SRC('pay/saveOnline.ts')).toContain('upiToFor(');
    expect(SRC('logic/joinPay.ts')).toContain('upiToFor(');
  });
});

describe('Must NOT see: the UPI ID on anything the member gets', () => {
  it('a renewal "paid by UPI, they say": the reference is "UPI", the ID is in upiTo', () => {
    const r = saidReceipt({ pay: { ...pay({ upiId: 'irontemple@okhdfc' }), kind: 'renew' } as unknown as RenewPay, memberId: 'm1', membershipId: 't1', today: TODAY, taker });
    expect(r.reference).toBe('UPI');
    expect(r.upiTo).toBe('irontemple@okhdfc');
  });
  it('the printed receipt and the WhatsApp receipt never carry upiTo', async () => {
    const db = newDb();
    const { m, plan } = await memberWithPlan(db);
    const sale = await db.sellMembership({
      memberId: m.id, planId: plan.id, startsOn: TODAY, priceP: 200000, joiningFeeP: 0, notes: null, collectNowP: 200000,
      method: 'upi', reference: null, paidOn: TODAY, soldBy: null, requestId: 'r978-print', upiTo: 'went.here@okhdfc',
    });
    const snap = await db.load();
    const payment = sale.payment!;
    const doc = buildReceiptDoc({ gym: snap.gym, payment, member: snap.members[0] ?? null, membership: sale.membership, memberPayments: snap.payments, today: TODAY });
    expect(JSON.stringify(doc)).not.toContain('went.here@okhdfc');
    expect(receiptMessage(payment, m.fullName, messageGym(snap), 0)).not.toContain('went.here@okhdfc');
  });
  it('"Went to" sits only in the Receipt screen part that never prints', () => {
    const receipt = SRC('ui/screens/Receipt.tsx');
    // R-995 item 7: it moved into the staff box under the receipt ("Only your staff see this part"), still no-print.
    const staffBox = receipt.slice(receipt.lastIndexOf('className="no-print"'), receipt.indexOf('const STAFF_WORDS'));
    expect(staffBox).toContain('r995-staff-box');
    expect(staffBox).toContain('WENT_TO_WORDS.label');
    // F470: what prints is one file. It must hold the paper, or this case would pass on nothing.
    const printed = SRC('ui/ReceiptPaper.tsx');
    expect(printed).toContain('print-sheet');
    expect(receipt).toContain('<ReceiptPaper doc={doc} logo={');
    expect(receipt).not.toContain('print-sheet');
    expect(printed).not.toContain('upiTo');
    expect(printed).not.toContain('discountReason');
  });
});

describe('Decline asks first and keeps the reason with the gym', () => {
  it('saves the request as lost with the reason, the note and who declined, only while it is open', () => {
    const p = declinePatch({ reason: 'Not a real request', note: '  spam   number ', at: 5, byName: 'Vikas' });
    expect(p.status).toBe('lost');
    expect(p.onlyIfOpen).toBe(true);
    expect(p.declined?.reason).toBe('Not a real request');
    expect(p.declined?.byName).toBe('Vikas');
    expect(declinePatch({ reason: 'made up' as never, note: '', at: 5, byName: null }).declined?.reason ?? null).toBeNull();
  });
  it('feel review 11 Dec: the money the desk gave back is kept for the team, and shown on the declined row', () => {
    expect(declinePatch({ reason: null, note: null, at: 5, byName: null, gaveBackP: 200000 }).declined.gaveBackP).toBe(200000);
    expect(declinePatch({ reason: null, note: null, at: 5, byName: null }).declined.gaveBackP).toBeNull();
    expect(declinePatch({ reason: null, note: null, at: 5, byName: null, gaveBackP: 0 }).declined.gaveBackP).toBeNull();
    expect(declinedOf({ declined: { reason: null, note: null, at: 1, byName: null, gaveBackP: 150000 } })?.gaveBackP).toBe(150000);
    expect(declinedOf({ declined: { reason: null, note: null, at: 1, byName: null } })?.gaveBackP).toBeNull();
    expect(SRC('ui/forms/MemberSheet.tsx')).toContain('gaveBackP: money && gaveBack ? money.amountP : null');
    expect(SRC('ui/screens/Enquiries.tsx')).toContain('r978-declined-gave-back');
    // The person's line never carries it.
    expect(declineMessage('Shakti Gym')).not.toMatch(/₹|back/);
  });
  it('three reasons; the boxes say only the team sees them', () => {
    expect(DECLINE_REASONS).toEqual(['Already a member here', 'Changed their mind or chose another gym', 'Not a real request']);
    expect(DECLINE_WORDS.reason).toBe('Reason');
    expect(DECLINE_WORDS.note).toBe('Note for your team (optional)');
    expect(DECLINE_WORDS.body).toContain('Your reason and note stay inside your team.');
  });
  it('Must NOT see: the kind line never carries the reason or the note, in English and Hindi', () => {
    const en = declineMessage('Iron Temple Gym', 'en');
    expect(en).toBe('Iron Temple Gym could not accept your request. Talk to the front desk if this is a mistake.');
    for (const r of DECLINE_REASONS) expect(en).not.toContain(r);
    const hi = declineMessage('Iron Temple Gym', 'hi');
    expect(hi).toContain('Iron Temple Gym');
    for (const r of DECLINE_REASONS) expect(hi).not.toContain(r);
    expect(HINGLISH[DECLINE_WORDS.whatsApp]).toBeTruthy();
  });
  it('the shared save code refuses a decline after another desk approved (onlyIfOpen)', async () => {
    const db = newDb();
    const e = await db.createEnquiry({ name: 'Riya Sharma', phone: '+919829041122', interest: null, followUpOn: null });
    await db.updateEnquiry(e.id, { status: 'joined', memberId: 'm1' });
    const err = await db.updateEnquiry(e.id, declinePatch({ reason: null, note: null, at: 1, byName: null })).catch((x: unknown) => x);
    expect(isAlreadyDone(err)).toBe(true);
    const after = (await db.load()).enquiries.find((x) => x.id === e.id)!;
    expect(after.status).toBe('joined');
    expect(after).not.toHaveProperty('onlyIfOpen');
  });
  it('an open request declines, and onlyIfOpen is never stored', async () => {
    const db = newDb();
    const e = await db.createEnquiry({ name: 'Riya Sharma', phone: '+919829041122', interest: null, followUpOn: null });
    const saved = await db.updateEnquiry(e.id, declinePatch({ reason: 'Not a real request', note: 'x', at: 1, byName: 'Vikas' }));
    expect(saved.status).toBe('lost');
    expect(declinedOf(saved)?.reason).toBe('Not a real request');
    expect(saved).not.toHaveProperty('onlyIfOpen');
    expect(declinedLine(saved)).toBe('Declined: Not a real request');
  });
  it('Reopen clears the decline, so the person is never told "declined" again', async () => {
    expect(reopenPatch()).toEqual({ status: 'open', lostReason: null, declined: null });
    const db = newDb();
    const e = await db.createEnquiry({ name: 'Riya Sharma', phone: '+919829041122', interest: null, followUpOn: null });
    await db.updateEnquiry(e.id, declinePatch({ reason: 'Not a real request', note: null, at: 1, byName: null }));
    const back = await db.updateEnquiry(e.id, reopenPatch());
    expect(back.status).toBe('open');
    expect(declinedOf(back)).toBeNull();
    expect(SRC('ui/screens/Enquiries.tsx')).toContain('updateEnquiry(e.id, reopenPatch())');
  });
  it('Mark lost ("Not interested") is hidden on app and web requests; Decline takes its place', () => {
    const enq = SRC('ui/screens/Enquiries.tsx');
    expect(enq).toMatch(/\{request \? \(\s*<Button[^>]*onClick=\{onDecline\}/);
  });
});

describe('money already paid is not given back by Decline', () => {
  const st = (s: JoinPayState) => s;
  it('real money paid online, or "paid by UPI, they say": the desk must give it back first', () => {
    expect(moneyToGiveBack(JOIN, st({ kind: 'paid', pay: pay() }))).toEqual({ amountP: 450000, said: false });
    expect(moneyToGiveBack(JOIN, st({ kind: 'said', pay: pay({ status: 'open', said: true } as never) }))).toEqual({ amountP: 450000, said: true });
    expect(moneyToGiveBack({ ...JOIN, paid: true }, st({ kind: 'desk' }))).toEqual({ amountP: 450000, said: false });
  });
  it('test-mode money or pay at the desk: nothing to give back', () => {
    expect(moneyToGiveBack(JOIN, st({ kind: 'paid', pay: pay({ testMode: true }) }))).toBeNull();
    expect(moneyToGiveBack(JOIN, st({ kind: 'desk' }))).toBeNull();
  });
});

describe('a number already on the list asks first (never attaches silently)', () => {
  const rahul = { id: 'm-rahul', fullName: 'Rahul Sharma', phone: '+919829041122', archived: false } as never;
  it('another name on that number: ask "Is this the same person?"', () => {
    expect(numberOnList([rahul], '+919829041122', 'Neha Sharma')).toEqual({ kind: 'other', member: rahul });
  });
  it('the same written name: the same person', () => {
    expect(numberOnList([rahul], '+919829041122', '  rahul   sharma ')).toEqual({ kind: 'same', member: rahul });
  });
  it('a new number: nobody', () => {
    expect(numberOnList([rahul], '+919800000000', 'Neha Sharma')).toEqual({ kind: 'none' });
  });
});

describe('R-978 ask A: one journey, by hand or from a notification', () => {
  // Riya at the desk (Members > Add member) and Riya's request from the app (Today / the bell): the same person, the
  // same plan, the same money. Only the boxes she already gave start filled in.
  const request = { name: 'Riya Sharma', phone: '+919829041122', selfJoin: JOIN };
  const VOLATILE = new Set(['id', 'memberId', 'membershipId', 'planId', 'createdAt', 'updatedAt', 'requestId', 'ver', 'gymId']);
  const clean = (rows: unknown) => JSON.parse(JSON.stringify(rows, (k, v) => (VOLATILE.has(k) ? undefined : v)));

  async function join(initial: { fullName?: string; phone?: string; gender?: Gender } | null) {
    const db = newDb();
    const plan = await db.createPlan({ name: 'Monthly', durationUnit: 'month', durationCount: 1, priceP: 200000, joiningFeeP: 50000, description: null, active: true, sortOrder: 1 } as never);
    const opened = journeyForm(initial, TODAY);
    // What the desk types: by hand everything; from the request only what she did not give (More details included).
    const typed = {
      ...opened,
      fullName: opened.fullName || 'Riya Sharma',
      phone: opened.phone || '98290 41122',
      gender: opened.gender || 'female',
      email: 'riya@example.com',
      batch: 'Morning 6-8',
      notes: 'Knee injury',
    };
    const checked = validateMember(typed, TODAY);
    if (!checked.ok) throw new Error(checked.message);
    const done = await saveMemberJourney(db, {
      person: { ...checked.value, archived: false, photoUri: null } as MemberDraft,
      linked: null,
      sale: journeySale({
        memberId: '', planId: plan.id, startsOn: TODAY, priceP: 180000, joiningFeeP: 50000, notes: null, collectNowP: 230000,
        method: 'upi', reference: 'UPI 4411', paidOn: TODAY, soldBy: taker.id, soldByName: taker.name, requestId: 'r978-journey',
        discountReason: 'Festival offer', dueOn: null, listPriceP: null, upiTo: 'irontemple@okhdfc',
      }),
    });
    const snap = await db.load();
    return { opened, done, snap, note: journeyDone(done, messageGym(snap)) };
  }

  it('the form opens empty by hand, and with her name, number and gender from the request', async () => {
    const byHand = await join(null);
    const fromRequest = await join(memberPrefill(request));
    expect(byHand.opened.fullName).toBe('');
    expect(fromRequest.opened).toMatchObject({ fullName: 'Riya Sharma', dialCode: '+91', phone: '9829041122', gender: 'female' });
  });

  it('R-1189: a person whose app sent no name opens with an empty name box, so Next asks for the name', () => {
    for (const none of ['App member', ' app  member ', '', undefined]) {
      const opened = journeyForm({ fullName: none, phone: '+919829041122' }, TODAY);
      expect(opened.fullName, String(none)).toBe('');
      expect(opened.phone).toBe('9829041122');
      const checked = validateMember(opened, TODAY);
      expect(checked.ok ? null : checked.field, 'the name is asked for').toBe('fullName');
    }
    expect(journeyForm(memberPrefill({ ...request, name: 'App member' }), TODAY).fullName).toBe('');
    expect(journeyForm({ fullName: 'App Membery' }, TODAY).fullName).toBe('App Membery');
  });

  it('both ways write the same member, membership and payment rows (discount and the UPI ID included)', async () => {
    const byHand = await join(null);
    const fromRequest = await join(memberPrefill(request));
    expect(clean(fromRequest.snap.members)).toEqual(clean(byHand.snap.members));
    expect(clean(fromRequest.snap.memberships)).toEqual(clean(byHand.snap.memberships));
    expect(clean(fromRequest.snap.payments)).toEqual(clean(byHand.snap.payments));
    expect(byHand.snap.members).toHaveLength(1);
    expect(byHand.snap.members[0]).toMatchObject({ email: 'riya@example.com', notes: 'Knee injury' });
    expect(byHand.snap.memberships[0]).toMatchObject({ priceP: 180000, joiningFeeP: 50000 });
    expect(byHand.snap.payments[0]).toMatchObject({ amountP: 230000, method: 'upi', upiTo: 'irontemple@okhdfc' });
  });

  it('both ways end the same: the same note, the same receipt and the same message to the member', async () => {
    const byHand = await join(null);
    const fromRequest = await join(memberPrefill(request));
    expect(fromRequest.note.lines).toEqual(byHand.note.lines);
    expect(byHand.note.lines.map((l) => l.key)).toEqual(['member', 'receipt']);
    expect(byHand.note.message).not.toBeNull();
    expect(fromRequest.note.message).toBe(byHand.note.message);
    expect(byHand.note.message).toContain('Receipt no.');
    // F455: the Saved step's message names the plan, with the discount and the joining fee.
    expect(byHand.note.message).toContain('Your plan: Monthly, ');
    expect(byHand.note.message).toContain('Plan price ₹2,000, discount ₹200.');
    expect(byHand.note.message).toContain('Plan total: ₹2,300 (₹1,800 for the plan + ₹500 joining fee).');
    expect(byHand.note.message).not.toContain('still due');
    // Must NOT see: the UPI ID the money went to, in the member's message.
    expect(byHand.note.message).not.toContain('irontemple@okhdfc');
  });

  it('"Same person": the plan goes on the member already on the list, and no second member is made', async () => {
    const db = newDb();
    const { m, plan } = await memberWithPlan(db);
    const done = await saveMemberJourney(db, {
      person: draft({ fullName: 'Riya S' }),
      linked: m,
      sale: journeySale({ memberId: '', planId: plan.id, startsOn: TODAY, priceP: 200000, joiningFeeP: 0, notes: null, collectNowP: 0, method: 'cash', reference: null, paidOn: TODAY, soldBy: null, requestId: 'r978-linked' }),
    });
    const snap = await db.load();
    expect(done.created).toBe(false);
    expect(snap.members).toHaveLength(1);
    expect(snap.members[0].fullName).toBe('Riya Sharma');
    expect(snap.memberships.map((x) => x.memberId)).toEqual([m.id]);
  });

  it('the plan fails after the member saved: the member stays, and the next press sells to them', async () => {
    const db = newDb();
    const plan = await db.createPlan({ name: 'Monthly', durationUnit: 'month', durationCount: 1, priceP: 200000, joiningFeeP: 0, description: null, active: true, sortOrder: 1 } as never);
    const sale = journeySale({ memberId: '', planId: plan.id, startsOn: TODAY, priceP: 200000, joiningFeeP: 0, notes: null, collectNowP: 0, method: 'cash', reference: null, paidOn: TODAY, soldBy: null, requestId: 'r978-retry' });
    const flaky = { createMember: db.createMember.bind(db), setMemberArchived: db.setMemberArchived.bind(db), sellMembership: () => Promise.reject(new Error('offline')) };
    const failed = await saveMemberJourney(flaky, { person: draft(), linked: null, sale }).catch((e: unknown) => e);
    expect(failed).toBeInstanceOf(JourneyPlanError);
    const kept = (failed as JourneyPlanError).member;
    // F593: the form keeps the photo of a member it made, for the press that sells the plan.
    expect((failed as JourneyPlanError).created).toBe(true);
    const known = await saveMemberJourney(flaky, { person: draft(), linked: kept, sale }).catch((e: unknown) => e);
    expect((known as JourneyPlanError).created).toBe(false);
    const again = await saveMemberJourney(db, { person: draft(), linked: kept, sale });
    const snap = await db.load();
    expect(again.created).toBe(false);
    expect(snap.members).toHaveLength(1);
    expect(snap.memberships).toHaveLength(1);
  });

  it('the screens use that one save: the form for every way in, and Approve on a request paid online', () => {
    const form = SRC('ui/forms/MemberFormSheet.tsx');
    expect(form).toContain('saveMemberJourney(');
    expect(form).toContain('journeyForm(initial, today)');
    expect(form).toContain('done = await locked.approve(person, link)');
    expect(form).toContain('rememberJoined(done)');
    const card = SRC('ui/JoinedOnlineCard.tsx');
    expect(card).toContain('saveMemberJourney(');
    expect(card).not.toContain('createMember({');
    expect(SRC('ui/screens/MemberDetail.tsx')).toContain('<JoinedNote');
  });
});

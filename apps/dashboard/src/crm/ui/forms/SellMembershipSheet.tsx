/**
 * Sell or renew a membership — the money moment.
 *
 * The research is emphatic that Indian gyms live on annual prepay and the renewal
 * cliff, not monthly debits, so this screen optimises for: pick a plan, confirm the
 * dates it produces, adjust the price if a discount was agreed, and take whatever
 * the member is actually paying today (which is often not the full amount).
 *
 * R-893 (owner, 4 Dec 2026; design board approved the same day): the plan price is plain text (the owner has a
 * "Change price" link), the discount has its own box (rupees or %) and a compulsory reason, a summary shows
 * Plan price / Discount / Joining fee / Total / Received now / Still due, and when something is left due a
 * "Due amount reminder" section asks the day the member will pay the rest (default 7 days). No desk limit.
 *
 * R-978 (admin onboarding v2, slice 1; owner approved prototype v2 on 10 Dec 2026): the Plan and Payment part is ONE
 * component (`useSale` + `SaleFields`), used here (Sell / Renew on a member's page) and by the one member form
 * (ui/forms/MemberFormSheet.tsx) everywhere a new person is added. Discount sits IN the Payment part, next to the plan
 * price, and Total to pay = price + joining fee - discount. A UPI payment keeps the gym's UPI ID it went to (`upiTo`,
 * desk only, never printed).
 *
 * Every default and every rule now comes from `logic/selling.ts` rather than
 * living in this file — review found two real bugs here that no test could see,
 * because form logic in JSX is untestable logic.
 */

import { useEffect, useMemo, useState } from 'react';

import { useCrm } from '../../store';
import { useAuth, useRole } from '../../auth/AuthProvider';
import { takerOf } from '../../auth/permissions';
import { addDays, formatDay, isValidDateISO } from '../../logic/dates';
import { bookedForMember, endDateForPlan, oldDuesOf, oldDueTotalP } from '../../logic/membership';
import { oldDueLabel } from '../../logic/oldDueWords';
import { bringBackAfterSale, discountPaise, discountTooHigh, discountTooHighWords, DISCOUNT_REASON_MAX, DISCOUNT_REASONS, DUE_MAX_DAYS, FAMILY_REASON, joiningFeeProblem, overPaidWords, PAID_UPFRONT, saleDefaults, saleWarning, validateSale, type BackOnList, type SaleProblem } from '../../logic/selling';
import { familyAgain, familyBox, familyDiscountOf, familyFit } from '../../logic/familyDiscount';
import { formatINR, parseRupeeInput } from '../../logic/money';
import { DEFAULT_PAYMENT_METHOD, methodLabel, methodOptions } from '../../logic/payments';
import { joiningFeeOffered, referenceLabel, upiToFor } from '../../logic/oneForm';
import { initialPlanFor } from '../../logic/memberFormPlan';
import type { MemberView, PaymentMethod, Plan } from '../../types';
import type { SellMembershipInput, SellMembershipResult } from '../../data/adapter';
import { newRequestId } from '../../data/local';
import { CollectOnline } from '../../pay/CollectOnline';
import { upiPlanNote } from '../../pay/payWords';
import { t } from '../../lang/lang';
import { STUCK_WORDS } from '../../data/cloud';
import { anyText, saveMayLand } from '../../logic/formTyped';
import { useCloseAsk } from '../closeAsk';
import { Button, CheckField, ChipToggle, ErrorBanner, Grid, Row, SelectField, Sheet, TextField, color, font, space, useIsCompact } from '../kit';
import { HeldMoneyLine } from '../offline';
import { useOffline } from '../offlineContext';
import { isPtPlan, ptPlanLine } from '../../logic/pt';
import { DayField } from '../DayField';
import { CheckRow, ChoiceTiles, JourneyBill, StepHead, StepNav, STEP_KEYS, STEP_LABEL, SELL_STEPS, sellStepAfter, sellStepBefore, sellStepOfProblem, type StepItem, type StepKey } from './MemberSteps';
import { formatPhone } from '../../logic/members';
import { FamilyCheckRow, FamilyLink, FamilyPick, linkRow } from './FamilyPick';

/** R-893: the quick pay-by chips, each written out in full (the plural guard). */
const QUICK_DUE: readonly (readonly [number, string])[] = [
  [3, 'In 3 days'],
  [7, 'In 7 days'],
  [15, 'In 15 days'],
];

/** R-978: the words of the Plan and Payment part that are new in the one member form (prototype v2). */
export const SALE_WORDS = {
  plan: 'Plan', // member-words
  payment: 'Payment', // member-words
  total: 'Total to pay', // member-words
  feeHint: '+ {fee} joining fee', // member-words
  noFee: 'No joining fee', // member-words
  paidInFull: 'Paid in full', // member-words
  nothingDue: 'Nothing due', // member-words
  // R-1186: the member owes money on another plan too, so the form names the plan it speaks of.
  thisPlanPaid: 'This plan is paid in full', // member-words
  thisPlanDue: 'Still due on this plan', // member-words
  otherPlansDue: 'Still due on their other plans', // member-words
  otherPlansBooked: 'Booked, not started', // member-words
  otherPlansHint: 'To take this money, save this plan first. Then tap "Collect payment" on their page.', // member-words
  /** Under "Paid by: UPI": the gym's UPI ID the money goes to, kept with the payment for the desk only. */
  goesTo: 'Goes to {upi}. Saved with this payment for the desk.', // member-words
  // R-978 ask B (owner, 10 Dec 2026: "not all the columns laid out in one go"): the joining fee box and the day the
  // money came in open only when the desk wants to change them.
  changeFee: 'Change joining fee', // member-words
  // R-995 nit (11 Dec board): "Received on" with its day, like every other fact on the Payment step.
  receivedOn: 'Received on', // member-words
  today: 'Today', // member-words
  changeDay: 'Change date', // member-words
  // R-995 item 10: a renewal has no joining fee (R-894), so "Change joining fee" is not offered; this says why.
  noFeeRenewal: 'No joining fee. Charged once, on a member’s first plan.', // member-words
  // R-995 nit (11 Dec board): the plan note opens from a link, like the other extra boxes.
  addPlanNote: 'Add a note about this plan', // member-words
  reference: 'Payment reference (optional)', // member-words
  referencePlaceholder: 'UPI or card ref', // member-words
  planNotes: 'Notes about this plan (optional)', // member-words
  // R-978 redesign (owner, 11 Dec 2026: "I'm good with it"): money by UPI counts only once the desk sees it arrive.
  upiSeen: 'I see {amount} in our UPI app', // member-words
  upiSeenFirst: 'Tick "I see {amount} in our UPI app" once the money shows.', // member-words
  waitingUpi: 'Waiting for UPI', // member-words
} as const;

/**
 * R-978: the Plan and Payment part's state and rules, shared by Sell membership and the one member form.
 * `memberId`: whose plans set the defaults (the next plan starts after the current one); null = a new person.
 */
export function useSale(o: { memberId: string | null; initialPlanId?: string; initialStartsOn?: string; pickFirst?: boolean }) {
  const { snapshot, today, memberViews, viewFor } = useCrm();
  const role = useRole();

  const plans = useMemo(
    () =>
      snapshot.plans
        .filter((p) => p.active)
        .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)),
    [snapshot.plans],
  );

  const memberships = useMemo(
    () => (o.memberId ? snapshot.memberships.filter((m) => m.memberId === o.memberId) : []),
    [snapshot.memberships, o.memberId],
  );

  // R-1186: this sale is not saved yet, so these are always the member's other plans. Both are 0 for a new person.
  const otherDues = useMemo(() => oldDuesOf(memberships, snapshot.payments, today), [memberships, snapshot.payments, today]);
  const otherDueP = oldDueTotalP(otherDues);
  const otherBookedP = useMemo(() => bookedForMember(memberships, snapshot.payments, today), [memberships, snapshot.payments, today]);

  // R-1097: the add-member form passes pickFirst false: no plan is picked unless the member picked one in the app.
  const [planId, setPlanId] = useState<string>(() => initialPlanFor(o.initialPlanId, plans, o.pickFirst !== false));
  const plan: Plan | undefined = plans.find((p) => p.id === planId);

  // Defaults come from the coverage CHAIN, not the term running today — otherwise
  // a second renewal starts inside the renewal they already bought.
  const defaults = useMemo(
    () => (plan ? saleDefaults(memberships, plan, today, snapshot.payments) : null),
    [memberships, plan, today, snapshot.payments],
  );

  const [startsOnOverride, setStartsOnOverride] = useState<string | null>(
    o.initialStartsOn && isValidDateISO(o.initialStartsOn) && o.initialStartsOn >= today ? o.initialStartsOn : null,
  );
  const startsOn = startsOnOverride ?? defaults?.startsOn ?? today;

  const [priceText, setPriceText] = useState('');
  // R-893: the owner's "Change price" opens the old price box; the desk never sees it.
  const [priceOpen, setPriceOpen] = useState(false);
  const [discountText, setDiscountText] = useState('');
  const [percent, setPercent] = useState(false);
  const [reasonChip, setReasonChip] = useState('');
  const [otherReason, setOtherReason] = useState('');
  // F314: the member the family discount is for (an id). He stays picked while the discount box is empty.
  const [familyWith, setFamilyWith] = useState<string | null>(null);
  // F314: the panel filled or emptied the discount box, not the desk: another plan may fill it again, and it is not typing.
  const [boxByPanel, setBoxByPanel] = useState(false);
  const [dueOn, setDueOn] = useState(addDays(today, 7));
  const [joiningText, setJoiningText] = useState('');
  // null = never typed: blank, as live Sell (R-978 parity row 19: the same default on every way in).
  const [collectTyped, setCollectTyped] = useState<string | null>(null);
  // R-1314: "Received now" was typed by hand. "Full", "Nothing now" and the UPI QR are taps, not words that can be lost.
  const [amountTyped, setAmountTyped] = useState(false);
  // R-978 parity (row 23): the plan's own note ("Notes about this plan"), saved on the membership, as Sell's Notes.
  const [notes, setNotes] = useState('');
  // C7-28: the same start as the Collect sheet (Cash), so cash taken at a sale is never counted as UPI.
  const [method, setMethod] = useState<PaymentMethod>(DEFAULT_PAYMENT_METHOD);
  // C7-29: the day the money was received (a sale written in the next morning).
  const [paidOn, setPaidOn] = useState(today);
  // C7-30: a price above the plan's is asked about once; any change asks again.
  const [warned, setWarned] = useState<string | null>(null);
  const [reference, setReference] = useState('');
  // R-978 redesign: the amount the desk ticked "I see it in our UPI app" for (a new amount needs a new tick).
  const [upiSeenP, setUpiSeenP] = useState<number | null>(null);
  const [problem, setProblem] = useState<SaleProblem | null>(null);
  // C7-1: one id for this sheet's save, so a second press after "no internet" saves once.
  const [requestId] = useState(newRequestId);

  // Blank means "use the default". The owner may type another price (Change price); the discount comes off it.
  const baseP = priceOpen && priceText.trim() !== '' ? parseRupeeInput(priceText) : (defaults?.priceP ?? null);
  // R-893 (owner, 4 Dec 2026, "Yes"): the owner's "Change price" BELOW the plan's price is a discount too: the gap
  // shows as the discount and needs a reason, like the Discount box. A price ABOVE the plan's needs none.
  const listP = defaults?.priceP ?? null;
  const ownLower = baseP !== null && listP !== null && baseP < listP;
  const ownHigher = baseP !== null && listP !== null && baseP > listP;
  // R-893 G5 (feel review, 4 Dec 2026): a lower price IS the discount, so the Discount box shows that gap and takes
  // nothing more (never two different discount numbers on one sheet); clearing the price box gives the box back.
  const typedDiscount = ownLower || discountText.trim() === '' ? 0 : parseRupeeInput(discountText);
  // R-1207 (D38): more off than the plan costs cannot be saved, so it gives no price, no total and no UPI QR.
  const tooHigh = typedDiscount !== null && baseP !== null && discountTooHigh(baseP, typedDiscount, percent);
  // Percent: rupees = floor(price x % / 100), whole rupees; the stored value is rupees.
  const discountP = typedDiscount === null || baseP === null || tooHigh ? null : discountPaise(baseP, typedDiscount, percent);
  const priceP = baseP !== null && discountP !== null ? baseP - discountP : null;
  // Everything off the plan's price (a price set lower, then the Discount box), or the box alone off a higher price.
  const shownDiscountP =
    priceP === null || discountP === null ? null : ownHigher ? discountP : listP !== null ? Math.max(0, listP - priceP) : discountP;
  const needsReason = (discountP !== null && discountP > 0) || ownLower;
  const joiningP =
    joiningText.trim() === '' ? (defaults?.joiningFeeP ?? null) : parseRupeeInput(joiningText);

  // R-1207 (D38): a joining fee that this desk may not lower gives no total too.
  const feeWords = joiningP === null ? null : joiningFeeProblem(role, memberships.length > 0, joiningP, defaults?.joiningFeeP ?? null);
  const totalP = priceP !== null && joiningP !== null && !feeWords ? priceP + joiningP : null;
  const collectText = collectTyped ?? '';
  const collectP = collectText.trim() === '' ? 0 : parseRupeeInput(collectText);
  const endsOn = plan && isValidDateISO(startsOn) ? endDateForPlan(startsOn, plan) : null;
  const overPaid = totalP !== null && collectP !== null && collectP > totalP;
  const balanceP = totalP !== null && collectP !== null && !overPaid ? totalP - collectP : null;
  /** What the UPI QR asks for: what they pay now, or the whole total. Null = a number is wrong, so no QR. */
  const payNowP = totalP === null || collectP === null || overPaid ? null : collectP > 0 ? collectP : totalP;
  /** The problem to say while the desk types. Not `problem`: that one moves the form to its step. */
  const live: SaleProblem | null =
    tooHigh && baseP !== null
      ? { field: 'priceP', message: discountTooHighWords(baseP) }
      : feeWords
        ? { field: 'joiningFeeP', message: feeWords }
        : overPaid
          ? { field: 'collectNowP', message: overPaidWords() }
          : null;
  const dueNeeded = balanceP !== null && balanceP > 0;
  // R-893 G5: "Paid upfront" only for a sale paid in full now; with money still due it is not offered (and not kept).
  const reasonOptions: readonly string[] = dueNeeded ? DISCOUNT_REASONS.filter((r) => r !== PAID_UPFRONT) : DISCOUNT_REASONS;
  const pickedChip = dueNeeded && reasonChip === PAID_UPFRONT ? '' : reasonChip;
  const familyOn = familyWith !== null;
  const reason = familyOn ? FAMILY_REASON : pickedChip === 'Other' ? otherReason.trim() : pickedChip;
  // F314: the gym's family discount (Plans). The link only when it fits this plan's price, so it never makes a wrong total.
  const familyRate = familyDiscountOf(snapshot.gym);
  const fit = familyRate !== null && baseP !== null && plan && !isPtPlan(plan) && !ownLower ? familyFit(familyRate, baseP) : null;
  const familyOffered = !familyOn && fit === 'ok';
  const familyTooHigh = fit === 'above' && (!familyOn || discountText.trim() === '');
  const familyNothing = familyOn && !ownLower && discountP === 0 && !familyTooHigh;
  const familyEmpty = familyNothing && !typedDiscount;
  const familyZero = familyNothing && !familyEmpty;
  const familyPrev = useMemo(() => familyAgain(o.memberId, snapshot.memberships, memberViews), [o.memberId, snapshot.memberships, memberViews]);
  // R-978 (decision 2): money taken at the desk by UPI went to the gym's UPI ID shown on the form right now.
  const upiTo = upiToFor({ method, gymUpiId: snapshot.gym.upiId ?? null });
  /** Money by UPI typed, but the desk has not ticked that it shows in the gym's UPI app: nothing saves yet. */
  const upiWaiting = method === 'upi' && collectP !== null && collectP > 0 && upiSeenP !== collectP;

  /** Any change: the problem and the "price above the plan's" question go away. */
  const changed = () => {
    setProblem(null);
    setWarned(null);
  };

  /** F314: the first pick takes the place of a discount by hand; another person keeps the sum and "Received now". */
  const pickFamily = (id: string) => {
    if (!familyOn) {
      if (familyRate === null) return;
      const box = familyBox(familyRate);
      setPercent(box.percent);
      setDiscountText(box.text);
      setBoxByPanel(true);
      setReasonChip('');
      setOtherReason('');
      setCollectTyped(null);
      setUpiSeenP(null);
    }
    setFamilyWith(id);
    changed();
  };

  const removeFamily = () => {
    setFamilyWith(null);
    setDiscountText('');
    setBoxByPanel(false);
    setPercent(false);
    setReasonChip('');
    setOtherReason('');
    setCollectTyped(null);
    setUpiSeenP(null);
    changed();
  };

  // F314: Add member, "same person": the picked person is the buyer, so there is no family discount.
  useEffect(() => {
    if (familyWith !== null && o.memberId === familyWith) removeFamily();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [o.memberId, familyWith]);

  /**
   * The checks before saving: a problem (shown on its field), or the "price above the plan's" question asked once.
   * true = ready to save.
   */
  const check = (): boolean => {
    if (live) {
      setProblem(live);
      return false;
    }
    if (upiWaiting) {
      setProblem({ field: 'collectNowP', message: t(SALE_WORDS.upiSeenFirst, { amount: formatINR(collectP!) }) });
      return false;
    }
    const found = validateSale(
      {
        planId: plan?.id ?? null,
        startsOn,
        endsOn,
        priceP,
        joiningFeeP: joiningP,
        collectNowP: collectP,
        pt: plan ? isPtPlan(plan) : false,
        // R-893: a reason for any discount: the Discount box, or the owner's price set below the plan's.
        listPriceP: ownLower ? listP : baseP,
        listJoiningFeeP: defaults?.joiningFeeP ?? null,
        paidOn,
        discountReason: needsReason ? reason || null : null,
        dueOn: dueNeeded ? dueOn || null : null,
      },
      memberships,
      today,
      role,
    );
    if (found) {
      setProblem(found);
      return false;
    }
    const warning = saleWarning({ priceP, joiningFeeP: joiningP, listPriceP: plan?.priceP ?? null, listJoiningFeeP: plan?.joiningFeeP ?? null, startsOn, today, usualStart: defaults?.startsOn });
    if (warning && warned !== warning) {
      setWarned(warning);
      return false;
    }
    return true;
  };

  /** The sale to save for this member (call after check()). */
  const input = (memberId: string, taker: { id: string | null; name: string | null }): SellMembershipInput => ({
    memberId,
    planId: plan!.id,
    startsOn,
    priceP: priceP!,
    joiningFeeP: joiningP!,
    notes: notes.trim() || null,
    collectNowP: collectP!,
    method,
    // R-995 item 3 (G2 critic 3): cash has no reference, so a ref typed before switching to cash is never saved.
    reference: method === 'cash' ? null : reference.trim() || null,
    paidOn: collectP && collectP > 0 ? paidOn : today,
    soldBy: taker.id,
    soldByName: taker.name,
    requestId,
    discountReason: needsReason ? reason : null,
    ...(familyOn && needsReason ? { familyWith } : {}),
    dueOn: dueNeeded ? dueOn : null,
    listPriceP: ownHigher ? baseP : null,
    ...(upiTo && collectP && collectP > 0 ? { upiTo } : {}),
  });

  return {
    role, today, plans, plan, planId, defaults, memberships, startsOn, endsOn, notes, setNotes,
    setPlanId: (v: string) => {
      setPlanId(v);
      setPriceText('');
      // F314: with a family member picked, the gym's number comes off the new price when it fits;
      // a box that the desk emptied stays empty.
      const next = plans.find((p) => p.id === v);
      const refill = familyOn && (boxByPanel || discountText.trim() !== '');
      const box =
        refill && familyRate !== null && next && !isPtPlan(next) && familyFit(familyRate, next.priceP) === 'ok'
          ? familyBox(familyRate)
          : null;
      if (box) setPercent(box.percent);
      setDiscountText(box ? box.text : '');
      setBoxByPanel(refill && !(next && isPtPlan(next)));
      if (next && isPtPlan(next)) setFamilyWith(null);
      setJoiningText('');
      setCollectTyped(null);
      setAmountTyped(false);
      setProblem(null);
    },
    setStartsOn: (v: string) => {
      setStartsOnOverride(v);
      setProblem(null);
    },
    startsOnOverride,
    priceOpen, setPriceOpen, priceText, setPriceText: (v: string) => { setPriceText(v); changed(); },
    discountText, setDiscountText: (v: string) => { setDiscountText(v); setBoxByPanel(false); changed(); },
    percent, setPercent: (v: boolean) => { setPercent(v); if (discountText.trim() !== '') setBoxByPanel(false); changed(); },
    pickedChip, setReasonChip: (v: string) => { setReasonChip(v); changed(); },
    otherReason, setOtherReason: (v: string) => { setOtherReason(v.slice(0, DISCOUNT_REASON_MAX)); changed(); },
    reasonOptions, needsReason,
    joiningText, setJoiningText: (v: string) => { setJoiningText(v); changed(); },
    collectText, setCollectText: (v: string, byHand = false) => { setCollectTyped(v); setAmountTyped(byHand && v.trim() !== ''); setProblem(null); },
    /** R-1314: words that closing the form would lose. A tap on a plan, a day, a way to pay or the family discount is not typing. */
    typed: amountTyped || anyText(priceText, boxByPanel ? '' : discountText, joiningText, notes, reference, otherReason),
    // A number typed for one way of paying never moves to another (card digits saved as a UPI number).
    method, setMethod: (next: PaymentMethod) => { if (next !== method) setReference(''); setMethod(next); }, paidOn, setPaidOn: (v: string) => { setPaidOn(v); setProblem(null); },
    dueOn, setDueOn: (v: string) => { setDueOn(v); setProblem(null); },
    reference, setReference,
    upiWaiting, upiSeen: upiSeenP !== null && upiSeenP === collectP,
    setUpiSeen: (v: boolean) => { setUpiSeenP(v ? collectP : null); setProblem(null); },
    baseP, listP, ownLower, ownHigher, discountP, shownDiscountP, priceP, joiningP, totalP, collectP, balanceP, dueNeeded, otherDues, otherDueP, otherBookedP,
    payNowP, live, upiTo, problem, setProblem, warned, check, input,
    buyerId: o.memberId, familyRate, familyOn, familyView: familyWith === null ? null : viewFor(familyWith), familyPrev, familyOffered, familyTooHigh, familyEmpty, familyZero, pickFamily, removeFamily,
  };
}

export type Sale = ReturnType<typeof useSale>;

const label: React.CSSProperties = { fontFamily: font.body, fontSize: 12, color: color.inkSecondary, marginBottom: 5 };
const hintStyle: React.CSSProperties = { fontFamily: font.body, fontSize: 12, color: color.inkMuted };
const partTitle: React.CSSProperties = { margin: `${space.lg}px 0 0`, fontFamily: font.body, fontSize: 16, fontWeight: 700, color: color.ink };

/** R-978: the Plan heading and its fields (plan, starts on, valid till). */
export function SalePlanFields({ sale, tiles = false }: { sale: Sale; tiles?: boolean }) {
  const { plan, startsOn, endsOn, defaults, today } = sale;
  const errorFor = (field: SaleProblem['field']) => (sale.problem?.field === field ? sale.problem.message : null);
  // R-978 redesign: the step-by-step form shows the plans as tiles (one tap), each with its joining fee for a new member.
  const firstPlan = sale.memberships.length === 0;
  return (
    <section>
      {!tiles && <h3 style={partTitle}>{t(SALE_WORDS.plan)}</h3>}
      {tiles ? (
        <ChoiceTiles
          label="Plan"
          testIdPrefix="sale-plan-"
          value={sale.planId}
          onChange={sale.setPlanId}
          min={260}
          options={sale.plans.map((p) => ({
            value: p.id,
            label: p.name,
            line: firstPlan && p.joiningFeeP > 0 ? t('+ {fee} joining fee', { fee: formatINR(p.joiningFeeP) }) : null,
            side: formatINR(p.priceP),
          }))}
        />
      ) : (
        <SelectField
          label="Plan"
          value={sale.planId}
          onChange={sale.setPlanId}
          options={sale.plans.map((p) => ({ value: p.id, label: `${p.name} — ${formatINR(p.priceP)}` }))}
        />
      )}
      {plan && ptPlanLine(plan) && (
        <div style={{ fontFamily: font.body, fontSize: 13, color: color.inkSecondary, overflowWrap: 'anywhere' }}>
          <strong style={{ color: color.accentBright }}>{ptPlanLine(plan)}</strong>
          {'. It runs along with their gym plan.'}
        </div>
      )}

      <Grid min={220}>
        <DayField
          label="Starts on"
          value={startsOn}
          onChange={sale.setStartsOn}
          error={errorFor('startsOn')}
          hint={!sale.startsOnOverride && defaults && defaults.startsOn > today ? `The day after their current plan ends (${formatDay(addDays(defaults.startsOn, -1))}).` : undefined}
        />
        <div style={{ marginTop: space.md }}>
          <div style={label}>Valid till</div>
          <div
            style={{
              minHeight: 44,
              display: 'flex',
              alignItems: 'center',
              fontFamily: font.mono,
              fontSize: 15,
              color: endsOn ? color.accentBright : color.inkMuted,
            }}
          >
            {endsOn ? formatDay(endsOn) : '—'}
          </div>
          {endsOn && (
            <div style={hintStyle}>
              {`Last day they can train. The next plan can start ${formatDay(addDays(endsOn, 1))}.`}
            </div>
          )}
        </div>
      </Grid>
    </section>
  );
}

/**
 * R-978: the Payment heading and its fields. Plan price, Discount (optional) and Total to pay side by side; then
 * Received now, Paid by and Reference; then Still due (or Paid in full) and the pay-by day.
 */
export function SalePaymentFields({
  sale,
  memberId,
  memberName,
  phone,
  appUser = false,
  stepped = false,
}: {
  sale: Sale;
  /**
   * R-978 redesign (step-by-step form): the bill sits beside the step, so the price boxes become two links ("Give a
   * discount", "Change joining fee"); Received now gets "Full" and "Nothing now"; Paid by is a row of tiles.
   */
  stepped?: boolean;
  /** For the UPI QR's payment link (a saved member only). */
  memberId?: string;
  memberName: string;
  phone?: string | null;
  /** They use the MettleUp app: the pay-by hint says the app reminds them too. */
  appUser?: boolean;
}) {
  const { today } = useCrm();
  const { plan, defaults, role, priceOpen, ownLower, shownDiscountP, discountP, percent, totalP, collectP, balanceP, dueNeeded, joiningP } = sale;
  const errorFor = (field: SaleProblem['field']) =>
    sale.problem?.field === field ? sale.problem.message : sale.live?.field === field ? sale.live.message : null;
  const feeP = joiningP ?? defaults?.joiningFeeP ?? 0;
  // R-978 ask B: shown only when asked for (or when it already holds something to look at).
  const [feeOpen, setFeeOpen] = useState(false);
  const [dayOpen, setDayOpen] = useState(false);
  // R-995 item 10 (11 Dec board): the joining fee is offered on a member's first plan only (R-894).
  const feeOffered = !stepped || joiningFeeOffered(sale.memberships.length);
  const showFee = feeOffered && (feeOpen || sale.joiningText.trim() !== '' || Boolean(errorFor('joiningFeeP')));
  const [notesOpen, setNotesOpen] = useState(false);
  const showNotes = !stepped || notesOpen || sale.notes.trim() !== '';
  // R-995 item 3 (11 Dec board): cash has no reference box and no online collect box.
  const cashNow = stepped && sale.method === 'cash' && collectP !== null && collectP > 0;
  const showDay = dayOpen || sale.paidOn !== today || Boolean(errorFor('paidOn'));
  const [discountOpen, setDiscountOpen] = useState(false);
  const [familySearch, setFamilySearch] = useState(false);
  const showDiscount = !stepped || discountOpen || ownLower || sale.familyOn || sale.discountText.trim() !== '' || Boolean(errorFor('priceP'));
  return (
    <section>
      {!stepped && <h3 style={partTitle}>{t(SALE_WORDS.payment)}</h3>}
      {stepped && (
        <div style={linkRow}>
          {!showDiscount && (
            <button type="button" data-testid="sale-give-discount" onClick={() => setDiscountOpen(true)} style={textButton}>
              {t('Give a discount')}
            </button>
          )}
          {!familySearch && <FamilyLink sale={sale} onSearch={() => setFamilySearch(true)} />}
          {!showFee && feeOffered && (
            <button type="button" data-testid="sale-change-fee" onClick={() => setFeeOpen(true)} style={textButton}>
              {t(SALE_WORDS.changeFee)}
            </button>
          )}
          {role === 'owner' && !priceOpen && (
            <button type="button" onClick={() => sale.setPriceOpen(true)} style={textButton}>
              Change price
            </button>
          )}
        </div>
      )}
      {stepped && <FamilyPick sale={sale} searching={familySearch} setSearching={setFamilySearch} />}
      {stepped && !feeOffered && (plan?.joiningFeeP ?? 0) > 0 && (
        <div data-testid="sale-no-fee" style={{ marginTop: 4, ...hintStyle }}>
          {t(SALE_WORDS.noFeeRenewal)}
        </div>
      )}
      {!stepped && (
      <Grid min={180}>
        <div style={{ marginTop: space.md }}>
          <div style={label}>Plan price</div>
          <div style={{ minHeight: 44, display: 'flex', alignItems: 'center', gap: space.sm, flexWrap: 'wrap', fontFamily: font.mono, fontSize: 15, color: color.ink }}>
            <strong>{plan ? formatINR(plan.priceP) : '—'}</strong>
            {role === 'owner' && !priceOpen && (
              <button
                type="button"
                onClick={() => sale.setPriceOpen(true)}
                style={{ background: 'none', border: 0, padding: 0, color: color.accentBright, fontFamily: font.body, fontSize: 14, cursor: 'pointer', textDecoration: 'underline' }}
              >
                Change price
              </button>
            )}
          </div>
          <div style={hintStyle}>{feeP > 0 ? t(SALE_WORDS.feeHint, { fee: formatINR(feeP) }) : t(SALE_WORDS.noFee)}</div>
          {!showFee && (
            <button type="button" data-testid="sale-change-fee" onClick={() => setFeeOpen(true)} style={textButton}>
              {t(SALE_WORDS.changeFee)}
            </button>
          )}
        </div>

        {ownLower ? (
          <div style={{ marginTop: space.md }}>
            <div style={label}>Discount</div>
            <div data-testid="discount-from-price" style={{ minHeight: 44, display: 'flex', alignItems: 'center', fontFamily: font.mono, fontSize: 15, color: color.ink }}>
              {shownDiscountP === null ? '—' : formatINR(shownDiscountP)}
            </div>
            <div style={hintStyle}>
              From the lower price you typed above. To type a discount here instead, clear that box.
            </div>
          </div>
        ) : (
          <div>
            <TextField
              label="Discount (optional)"
              value={sale.discountText}
              onChange={sale.setDiscountText}
              inputMode="decimal"
              placeholder={percent ? '0 %' : '₹0'}
              hint={
                percent && discountP !== null && discountP > 0
                  ? `= ${formatINR(discountP)}`
                  : 'Type the discount in rupees, or tap % to type a percent.'
              }
              error={errorFor('priceP')}
            />
            <ChipToggle
              label="Discount in"
              value={percent ? 'pct' : 'rs'}
              onChange={(v) => sale.setPercent(v === 'pct')}
              options={[
                { value: 'rs', label: '₹' },
                { value: 'pct', label: '%' },
              ]}
            />
          </div>
        )}

        <div style={{ marginTop: space.md }}>
          <div style={label}>{t(SALE_WORDS.total)}</div>
          <div data-testid="sale-total" style={{ minHeight: 44, display: 'flex', alignItems: 'center', fontFamily: font.mono, fontSize: 22, fontWeight: 700, color: color.ink }}>
            {totalP === null ? '—' : formatINR(totalP)}
          </div>
          {sale.ownHigher && sale.baseP !== null && <div style={hintStyle}>{`Your price ${formatINR(sale.baseP)}`}</div>}
        </div>
      </Grid>
      )}

      {stepped && showDiscount && (
        ownLower ? (
          <div style={{ marginTop: space.md }}>
            <div style={label}>Discount</div>
            <div data-testid="discount-from-price" style={{ minHeight: 44, display: 'flex', alignItems: 'center', fontFamily: font.mono, fontSize: 15, color: color.ink }}>
              {shownDiscountP === null ? '—' : formatINR(shownDiscountP)}
            </div>
          </div>
        ) : (
          <Row gap={space.sm} align="flex-start">
            <div style={{ flex: 1, minWidth: 160 }}>
              <TextField
                label="Discount (optional)"
                value={sale.discountText}
                onChange={sale.setDiscountText}
                inputMode="decimal"
                placeholder={percent ? '0 %' : '₹0'}
                hint={percent && discountP !== null && discountP > 0 ? `= ${formatINR(discountP)}` : undefined}
                error={errorFor('priceP')}
              />
            </div>
            <ChipToggle
              label="Discount in"
              value={percent ? 'pct' : 'rs'}
              onChange={(v) => sale.setPercent(v === 'pct')}
              options={[
                { value: 'rs', label: '₹' },
                { value: 'pct', label: '%' },
              ]}
            />
          </Row>
        )
      )}

      {priceOpen && (
        <TextField
          label="Plan price"
          value={sale.priceText}
          onChange={sale.setPriceText}
          inputMode="decimal"
          placeholder={plan ? formatINR(plan.priceP) : ''}
          hint={
            sale.familyOn
              ? t('Leave this box blank to keep the plan price. If you type a lower price, it counts as the family discount.')
              : t('Leave this box blank to keep the plan price. If you type a lower price, it counts as a discount and you must pick a reason below.')
          }
        />
      )}

      {showFee && (
      <TextField
        label="Joining fee"
        value={sale.joiningText}
        onChange={sale.setJoiningText}
        inputMode="decimal"
        placeholder={formatINR(defaults?.joiningFeeP ?? 0)}
        hint={
          defaults && defaults.joiningFeeP === 0 && (plan?.joiningFeeP ?? 0) > 0
            ? // R-894: the owner's rule (Plans screen words); true also when their first plan carried no fee.
              'Charged once, on a member’s first plan.'
            : 'Charged once, on joining.'
        }
        error={errorFor('joiningFeeP')}
      />
      )}

      {sale.needsReason && !sale.familyOn && (
        <div style={{ marginTop: space.md }}>
          <div style={label}>Reason for discount</div>
          <ChipToggle
            label="Reason for discount"
            wrap
            value={sale.pickedChip}
            onChange={sale.setReasonChip}
            options={[...sale.reasonOptions, 'Other'].map((r) => ({ value: r, label: r }))}
          />
          {dueNeeded && (
            <div style={{ marginTop: 4, ...hintStyle }}>
              {`"${PAID_UPFRONT}" shows only when the member pays the full amount now.`}
            </div>
          )}
          {/* R-893 G5 (approved board): the reason stays in the gym's records; the receipt and the member app never show it. */}
          <div data-testid="reason-private-line" style={{ marginTop: 4, ...hintStyle }}>
            Only your gym sees the reason. It is not printed on the receipt.
          </div>
          {sale.pickedChip === 'Other' && (
            <TextField
              label="Type the reason"
              value={sale.otherReason}
              onChange={sale.setOtherReason}
              hint="For your gym only. It never goes on the receipt."
            />
          )}
          {errorFor('discountReason') && (
            <div role="alert" style={{ marginTop: 4, fontFamily: font.body, fontSize: 12, color: color.criticalText }}>
              {errorFor('discountReason')}
            </div>
          )}
        </div>
      )}

      {stepped ? (
        <>
          <TextField
            label="Received now"
            value={sale.collectText}
            onChange={(v) => sale.setCollectText(v, true)}
            inputMode="decimal"
            placeholder="0"
            prefix="₹"
            error={errorFor('collectNowP')}
          />
          <div style={{ marginTop: space.sm }}>
            <Row gap={space.sm}>
              <Button variant="ghost" data-testid="sale-full" onClick={() => sale.setCollectText(totalP !== null ? String(totalP / 100) : '')}>
                {t('Full {amount}', { amount: totalP === null ? '' : formatINR(totalP) })}
              </Button>
              <Button variant="ghost" data-testid="sale-nothing" onClick={() => sale.setCollectText('')}>
                {t('Nothing now')}
              </Button>
            </Row>
          </div>
          {collectP !== null && collectP > 0 && (
            <div style={{ marginTop: space.md }}>
              <div style={label}>Paid by</div>
              <ChoiceTiles label="Paid by" testIdPrefix="sale-paid-by-" value={sale.method} onChange={(v) => sale.setMethod(v as PaymentMethod)} options={methodOptions()} />
              {sale.method === 'upi' && sale.upiTo && (
                <div data-testid="sale-goes-to" style={{ marginTop: 4, ...hintStyle, overflowWrap: 'anywhere' }}>
                  {t(SALE_WORDS.goesTo, { upi: sale.upiTo })}
                </div>
              )}
              {/* Not for a sum over the total: that number is wrong, so nobody ticks that they saw it. */}
              {sale.method === 'upi' && totalP !== null && collectP <= totalP && (
                <div style={{ marginTop: space.sm }}>
                  <CheckField checked={sale.upiSeen} onChange={sale.setUpiSeen}>
                    {t(SALE_WORDS.upiSeen, { amount: formatINR(collectP) })}
                  </CheckField>
                </div>
              )}
              {!cashNow && (
                <TextField
                  label={t(referenceLabel(sale.method) ?? SALE_WORDS.reference)}
                  value={sale.reference}
                  onChange={sale.setReference}
                  placeholder={t(SALE_WORDS.referencePlaceholder)}
                />
              )}
            </div>
          )}
        </>
      ) : (
      <Grid min={200}>
        <TextField
          label="Received now"
          value={sale.collectText}
          onChange={(v) => sale.setCollectText(v, true)}
          inputMode="decimal"
          placeholder="0"
          hint="Leave blank if they will pay later. It will show in Dues."
          error={errorFor('collectNowP')}
        />
        <div>
          <SelectField
            label="Paid by"
            value={sale.method}
            onChange={(v) => sale.setMethod(v as PaymentMethod)}
            options={methodOptions()}
          />
          {sale.method === 'upi' && sale.upiTo && (
            <div data-testid="sale-goes-to" style={{ marginTop: 4, ...hintStyle, overflowWrap: 'anywhere' }}>
              {t(SALE_WORDS.goesTo, { upi: sale.upiTo })}
            </div>
          )}
        </div>
        <TextField
          label={t(SALE_WORDS.reference)}
          value={sale.reference}
          onChange={sale.setReference}
          placeholder={t(SALE_WORDS.referencePlaceholder)}
        />
      </Grid>
      )}

      {/* F79 (R-328): a UPI QR for what they pay now (the whole total when nothing is typed). A payment
          link needs a saved membership: save with nothing received, then Collect payment makes one.
          R-1207 (D38): null when a number cannot be saved: then no QR and no link. */}
      {!cashNow && (
      <CollectOnline
        amountP={sale.payNowP}
        kind="fee"
        memberId={memberId}
        payRef={null}
        label={plan?.name ?? ''}
        note={upiPlanNote(memberName, plan?.name)}
        memberName={memberName}
        phone={phone}
        autoUpi={stepped && sale.method === 'upi' && collectP !== null && collectP > 0}
        onUpiShown={() => {
          sale.setMethod('upi');
          if (sale.collectText.trim() === '' && totalP !== null) sale.setCollectText(String(totalP / 100));
          sale.setProblem(null);
        }}
      />
      )}

      {collectP !== null && collectP > 0 && (showDay ? (
        <DayField
          label="Received on"
          value={sale.paidOn}
          onChange={sale.setPaidOn}
          error={errorFor('paidOn')}
        />
      ) : (
        <Row gap={space.sm}>
          <span data-testid="sale-received-on" style={{ ...hintStyle, flex: 1 }}>
            {t(SALE_WORDS.receivedOn)}: <strong style={{ color: color.ink }}>{t(SALE_WORDS.today)}</strong>
          </span>
          <button type="button" data-testid="sale-change-day" onClick={() => setDayOpen(true)} style={textButton}>
            {t(SALE_WORDS.changeDay)}
          </button>
        </Row>
      ))}

      {totalP !== null && (sale.otherDueP > 0 || sale.otherBookedP > 0) ? (
        <div style={{ marginTop: space.md }}>
          <OtherPlansDue sale={sale} />
        </div>
      ) : dueNeeded ? (
        <div style={{ marginTop: space.md }}>
        <Row>
          <span style={{ fontFamily: font.body, fontSize: 13, color: color.warning, fontWeight: 700, flex: 1 }}>Still due</span>
          <span style={{ fontFamily: font.mono, fontSize: 16, fontWeight: 700, color: color.warning }}>{formatINR(balanceP!)}</span>
        </Row>
        </div>
      ) : totalP !== null && totalP > 0 && balanceP === 0 ? (
        <div style={{ marginTop: space.md }}>
        <Row>
          <span style={{ fontFamily: font.body, fontSize: 13, color: color.goodText, fontWeight: 700, flex: 1 }}>{t(SALE_WORDS.paidInFull)}</span>
          <span style={{ fontFamily: font.mono, fontSize: 14, fontWeight: 700, color: color.goodText }}>{t(SALE_WORDS.nothingDue)}</span>
        </Row>
        </div>
      ) : null}

      {dueNeeded && <DueReminder sale={sale} appUser={appUser} />}

      {/* R-978 parity (row 23): the plan's note, on Sell and in the one member form alike (saved on the membership).
          R-995 nit: behind "Add a note about this plan" until asked for (or when it holds a note). */}
      {showNotes ? (
        <TextField label={t(SALE_WORDS.planNotes)} value={sale.notes} onChange={sale.setNotes} multiline />
      ) : (
        <button type="button" data-testid="sale-add-note" onClick={() => setNotesOpen(true)} style={{ ...textButton, marginTop: space.md }}>
          {t(SALE_WORDS.addPlanNote)}
        </button>
      )}
    </section>
  );
}

/** R-1203 (F384): "Still due on Starter" for one old plan, "Still due on their other plans" for more. */
const otherDueWords = (sale: Sale): string => oldDueLabel(sale.otherDues, sale.plan?.name ?? null) ?? t(SALE_WORDS.otherPlansDue);

/**
 * R-1186: the member still owes on other plans, so "Nothing due" would be wrong. This plan first, then the money that
 * is due now on the others, then the money for a plan that has not started.
 */
function OtherPlansDue({ sale }: { sale: Sale }) {
  const { totalP, balanceP, dueNeeded, otherDueP, otherBookedP } = sale;
  const row = (testId: string, label: string, value: string | null, ink: string) => (
    <div data-testid={testId}>
      <Row>
        <span style={{ fontFamily: font.body, fontSize: 13, color: ink, fontWeight: 700, flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>{label}</span>
        {value !== null && <span style={{ fontFamily: font.mono, fontSize: 16, fontWeight: 700, color: ink }}>{value}</span>}
      </Row>
    </div>
  );
  return (
    <>
      {dueNeeded
        ? row('sale-this-plan', t(SALE_WORDS.thisPlanDue), formatINR(balanceP!), color.warning)
        : totalP !== null && totalP > 0 && balanceP === 0
          ? row('sale-this-plan', t(SALE_WORDS.thisPlanPaid), null, color.goodText)
          : null}
      {otherDueP > 0 && (
        <>
          {row('sale-other-due', otherDueWords(sale), formatINR(otherDueP), color.warning)}
          <div style={hintStyle}>{t(SALE_WORDS.otherPlansHint)}</div>
        </>
      )}
      {otherBookedP > 0 && row('sale-other-booked', t(SALE_WORDS.otherPlansBooked), formatINR(otherBookedP), color.inkSecondary)}
    </>
  );
}

function DueReminder({ sale, appUser }: { sale: Sale; appUser: boolean }) {
  const { today } = sale;
  const errorFor = (field: SaleProblem['field']) => (sale.problem?.field === field ? sale.problem.message : null);
  return (
    <section aria-label="Due amount reminder" style={{ marginTop: space.lg }}>
      <div style={{ fontFamily: font.body, fontSize: 15, fontWeight: 700, color: color.ink }}>Due amount reminder</div>
      <div style={{ fontFamily: font.body, fontSize: 13, color: color.inkSecondary, marginTop: 2 }}>
        Pick the day the member will pay the rest. Tap the calendar, or tap a quick choice.
      </div>
      <DayField
        label="Pay the rest by"
        value={sale.dueOn}
        min={today}
        max={addDays(today, DUE_MAX_DAYS)}
        onChange={sale.setDueOn}
        error={errorFor('dueOn')}
        hint={
          'Who gets reminded: your staff get an alert in the admin app at 9:30 am on this day. The member shows in Money -> Dues under "Due today".' +
          (appUser ? ' If they use the MettleUp app on Android with gym reminders on, the app reminds them too.' : '')
        }
      />
      <ChipToggle
        label="Quick choice for the pay-by day"
        value={[3, 7, 15].map((n) => addDays(today, n)).includes(sale.dueOn) ? sale.dueOn : ''}
        onChange={sale.setDueOn}
        options={QUICK_DUE.map(([n, label]) => ({ value: addDays(today, n), label }))}
      />
    </section>
  );
}

/** The plan-less gym's words (C7-42: the front desk cannot add plans; it says who can). */
export function noPlansWords(role: string): string {
  return role === 'staff'
    ? 'There are no plans to sell yet. Ask the owner to add a plan.'
    : 'You haven’t created any plans yet. Add a plan first, then you can sell it here.';
}

export function SellMembershipSheet({
  view,
  initialPlanId,
  initialStartsOn,
  onClose,
  onSold,
}: {
  view: MemberView;
  /** Open on this plan (Renew PT); the first plan when it is not on sale. */
  initialPlanId?: string;
  /** R-513: open on this start day (the one picked on the "Become a member" page); the usual day otherwise. */
  initialStartsOn?: string;
  onClose: () => void;
  /** Handed the sale, including the receipt when money was taken at the counter, and if an archived member came back. */
  onSold?: (result: SellMembershipResult, back: BackOnList) => void;
}) {
  const { sellMembership, setMemberArchived, prepareOffline } = useCrm();
  const { offline } = useOffline();
  // Offline front desk (review SHOULD 5): the first money sheet opened online gives this device its
  // own receipt series, so it can take payments if the internet goes later.
  useEffect(() => prepareOffline(), [prepareOffline]);
  // C7-12: the receipt says who took the money (the server stamps the same from the session).
  const taker = takerOf(useAuth().session);
  const sale = useSale({ memberId: view.member.id, initialPlanId, initialStartsOn });
  const [saving, setSaving] = useState(false);
  // R-1314: what the last save left behind. Nothing sets them back while the form is open.
  const [kept, setKept] = useState(false);
  const [mayLand, setMayLand] = useState(false);
  const closeAsk = useCloseAsk({ typed: sale.typed, saving, kept, mayLand, savedName: null }, onClose);
  // R-978 redesign (11 Dec 2026): selling or renewing uses the same steps as adding a person, without Number and Name:
  // Plan -> Payment -> Check and save, with the live bill beside them.
  const compact = useIsCompact();
  const [step, setStep] = useState<StepKey>('plan');
  const [reached, setReached] = useState(STEP_KEYS.indexOf('plan'));
  // Save found a problem: back to the step that holds it.
  useEffect(() => {
    if (!sale.problem) return;
    const field = sale.problem.field;
    setStep(sellStepOfProblem(field));
  }, [sale.problem]);

  const submit = async () => {
    if (!sale.check()) return;
    setSaving(true);
    sale.setProblem(null);
    try {
      const result = await sellMembership(sale.input(view.member.id, taker));
      // The sale first, then the list: a failed sale never brings somebody back.
      const back = await bringBackAfterSale(view.member, setMemberArchived);
      onSold?.(result, back);
      onClose();
    } catch (e) {
      if (e instanceof Error && e.message === STUCK_WORDS) setKept(true);
      if (saveMayLand(e)) setMayLand(true);
      sale.setProblem({ field: 'plan', message: e instanceof Error ? e.message : 'Could not save this membership.' });
    } finally {
      setSaving(false);
    }
  };

  if (sale.plans.length === 0) {
    return (
      <Sheet title="Sell membership" onClose={onClose}>
        <ErrorBanner>{noPlansWords(sale.role)}</ErrorBanner>
      </Sheet>
    );
  }

  const go = (k: StepKey) => {
    setStep(k);
    setReached((r) => Math.max(r, STEP_KEYS.indexOf(k)));
    requestAnimationFrame(() => document.querySelector('[data-testid^="r978-step-body-"]')?.scrollIntoView({ block: 'start' }));
  };
  const next = sellStepAfter(step);
  const prev = sellStepBefore(step);
  const nextFrom = (k: StepKey) => {
    // The payment is checked before Check and save (the same checks run again on save).
    if (k === 'payment' && !sale.check()) return;
    const n = sellStepAfter(k);
    if (n) go(n);
  };

  const phoneShown = view.member.phone ? formatPhone(view.member.phone) : '';
  const planLine = sale.plan ? t('{plan}, from {day}', { plan: sale.plan.name, day: formatDay(sale.startsOn) }) : '—';
  const paidP = sale.collectP ?? 0;
  const payLine =
    paidP > 0
      ? t('{amount} by {method}', { amount: formatINR(paidP), method: methodLabel(sale.method) }) +
        (sale.balanceP !== null && sale.balanceP > 0 ? `, ${t('{due} still due', { due: formatINR(sale.balanceP) })}` : '')
      : t('Nothing paid now');
  const items: StepItem[] = [
    { key: 'plan', summary: planLine },
    { key: 'payment', summary: payLine },
    { key: 'check', summary: null },
  ];
  const stepNo = SELL_STEPS.indexOf(step) + 1;
  const total = sale.totalP !== null ? formatINR(sale.totalP) : '—';
  const bill = <JourneyBill name={view.member.fullName} phone={phoneShown} sale={sale} withSale />;

  return (
    <Sheet
      title={sale.defaults?.isRenewal ? 'Renew membership' : 'Sell membership'}
      onClose={closeAsk.leave}
      ask={closeAsk.ask}
      wide
      steps
      footer={
        <>
          {prev ? (
            <Button variant="ghost" onClick={() => go(prev)} data-testid="r978-back">
              {t('Back')}
            </Button>
          ) : (
            <Button variant="ghost" onClick={closeAsk.leave} data-testid="sell-cancel">
              Cancel
            </Button>
          )}
          {next ? (
            <Button onClick={() => nextFrom(step)} data-testid="r978-next">
              {t('Next: {step}', { step: t(STEP_LABEL[next]) })}
            </Button>
          ) : (
            <Button onClick={submit} disabled={saving} data-testid="sell-confirm">
              {saving
                ? 'Saving…'
                : sale.warned
                  ? 'Yes, save'
                  : sale.defaults?.isRenewal
                    ? t('Renew {name}', { name: view.member.fullName.trim().split(/\s+/)[0] || view.member.fullName })
                    : 'Confirm'}
            </Button>
          )}
        </>
      }
    >
      {/* R-1183: a plan or money taken here that the server refused: said before the desk sells it again. */}
      <HeldMoneyLine memberId={view.member.id} style={{ marginBottom: space.md }} />
      {/* desk-day-fixes: not offline, because he cannot be restored then (the member's page says it after the sale). */}
      {view.member.archived && !offline && (
        <p data-testid="sell-brings-back" style={{ margin: `0 0 ${space.md}px`, fontFamily: font.body, fontSize: 14, color: color.inkSecondary }}>
          {t('{name} is archived. When you save this plan, they come back to your Members list.', { name: view.member.fullName })}
        </p>
      )}
      <div style={{ display: 'grid', gap: space.lg, gridTemplateColumns: compact ? 'minmax(0, 1fr)' : '190px minmax(0, 1fr) 240px', alignItems: 'start' }}>
        <StepNav items={items} current={step} reached={reached} compact={compact} onPick={go} />
        <div data-testid={`r978-step-body-${step}`} style={{ minWidth: 0 }}>
          {sale.problem && sale.problem.field === 'plan' && <ErrorBanner>{sale.problem.message}</ErrorBanner>}
          {sale.warned && <ErrorBanner>{sale.warned}</ErrorBanner>}

          {step === 'plan' && (
            <>
              <StepHead n={stepNo} total={SELL_STEPS.length} title={t('Which plan do they want?')} line={t('Tap one.')} />
              <div style={{ color: color.inkSecondary, fontFamily: font.body, fontSize: 14 }}>
                For <strong style={{ color: color.ink }}>{view.member.fullName}</strong>
                {view.coversUntil && (
                  <>
                    {' · '}
                    {`valid till ${formatDay(view.coversUntil)}`}
                  </>
                )}
              </div>
              <SalePlanFields sale={sale} tiles />
            </>
          )}

          {step === 'payment' && (
            <>
              <StepHead n={stepNo} total={SELL_STEPS.length} title={t('How much did they pay now?')} line={null} />
              <p style={{ margin: `-${space.sm}px 0 ${space.md}px`, fontFamily: font.body, fontSize: 14, color: color.inkSecondary }}>
                {t('Total to pay is')} <strong data-testid="sale-total" style={{ color: color.ink }}>{total}</strong>
              </p>
              {compact && <div style={{ marginBottom: space.md }}>{bill}</div>}
              <SalePaymentFields sale={sale} memberId={view.member.id} memberName={view.member.fullName} phone={view.member.phone} appUser={Boolean(view.member.appUserId)} stepped />
            </>
          )}

          {step === 'check' && (
            <>
              <StepHead n={stepNo} total={SELL_STEPS.length} title={t('Check and save')} line={t('Tap Change to fix anything.')} />
              <div style={{ border: `1px solid ${color.border}`, borderRadius: 14, overflow: 'hidden' }}>
                <CheckRow testId="r978-check-member" label={t('Name')} value={view.member.fullName} />
                <CheckRow testId="r978-check-plan" label={t('Plan')} value={planLine} onChange={() => go('plan')} />
                <CheckRow testId="r978-check-payment" label={t('Payment')} value={payLine} onChange={() => go('payment')} />
                <FamilyCheckRow sale={sale} onChange={() => go('payment')} />
                {sale.otherDueP > 0 && <CheckRow testId="r978-check-other-due" label={otherDueWords(sale)} value={formatINR(sale.otherDueP)} />}
                {sale.otherBookedP > 0 && <CheckRow testId="r978-check-other-booked" label={t(SALE_WORDS.otherPlansBooked)} value={formatINR(sale.otherBookedP)} />}
              </div>
            </>
          )}
        </div>
        {!compact && bill}
      </div>
    </Sheet>
  );
}

/** R-978 ask B: a small text button that opens a box the desk rarely needs. */
const textButton: React.CSSProperties = { background: 'none', border: 0, padding: 0, minHeight: 32, color: color.accentBright, fontFamily: font.body, fontSize: 14, cursor: 'pointer', textDecoration: 'underline' };

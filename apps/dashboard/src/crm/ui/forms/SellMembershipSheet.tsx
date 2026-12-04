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
 * Every default and every rule now comes from `logic/selling.ts` rather than
 * living in this file — review found two real bugs here that no test could see,
 * because form logic in JSX is untestable logic.
 */

import { useEffect, useMemo, useState } from 'react';

import { useCrm } from '../../store';
import { useAuth, useRole } from '../../auth/AuthProvider';
import { takerOf } from '../../auth/permissions';
import { addDays, formatDay, isValidDateISO } from '../../logic/dates';
import { endDateForPlan } from '../../logic/membership';
import { DISCOUNT_REASON_MAX, DISCOUNT_REASONS, DUE_MAX_DAYS, PAID_UPFRONT,saleDefaults, saleWarning, validateSale, type SaleProblem } from '../../logic/selling';
import { formatINR, parseRupeeInput } from '../../logic/money';
import { DEFAULT_PAYMENT_METHOD, methodOptions } from '../../logic/payments';
import type { MemberView, PaymentMethod, Plan } from '../../types';
import type { SellMembershipResult } from '../../data/adapter';
import { newRequestId } from '../../data/local';
import { nextReceiptNo } from '../../logic/receipts';
import { CollectOnline } from '../../pay/CollectOnline';
import { upiReceiptNote } from '../../pay/payWords';
import { Button, ChipToggle, ErrorBanner, Grid, Row, SelectField, Sheet, TextField, color, font, space } from '../kit';
import { isPtPlan, ptPlanLine } from '../../logic/pt';
import { DayField } from '../DayField';

/** R-893: the quick pay-by chips, each written out in full (the plural guard). */
const QUICK_DUE: readonly (readonly [number, string])[] = [
  [3, 'In 3 days'],
  [7, 'In 7 days'],
  [15, 'In 15 days'],
];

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
  /** Handed the sale, including the receipt when money was taken at the counter. */
  onSold?: (result: SellMembershipResult) => void;
}) {
  const { snapshot, today, sellMembership, prepareOffline } = useCrm();
  // Offline front desk (review SHOULD 5): the first money sheet opened online gives this device its
  // own receipt series, so it can take payments if the internet goes later.
  useEffect(() => prepareOffline(), [prepareOffline]);
  const role = useRole();
  // C7-12: the receipt says who took the money (the server stamps the same from the session).
  const taker = takerOf(useAuth().session);

  const plans = useMemo(
    () =>
      snapshot.plans
        .filter((p) => p.active)
        .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)),
    [snapshot.plans],
  );

  const memberships = useMemo(
    () => snapshot.memberships.filter((m) => m.memberId === view.member.id),
    [snapshot.memberships, view.member.id],
  );

  const [planId, setPlanId] = useState<string>(
    (initialPlanId && plans.some((p) => p.id === initialPlanId) ? initialPlanId : plans[0]?.id) ?? '',
  );
  const plan: Plan | undefined = plans.find((p) => p.id === planId);

  // Defaults come from the coverage CHAIN, not the term running today — otherwise
  // a second renewal starts inside the renewal they already bought.
  const defaults = useMemo(
    () => (plan ? saleDefaults(memberships, plan, today, snapshot.payments) : null),
    [memberships, plan, today, snapshot.payments],
  );

  const [startsOnOverride, setStartsOnOverride] = useState<string | null>(
    initialStartsOn && isValidDateISO(initialStartsOn) && initialStartsOn >= today ? initialStartsOn : null,
  );
  const startsOn = startsOnOverride ?? defaults?.startsOn ?? today;

  const [priceText, setPriceText] = useState('');
  // R-893: the owner's "Change price" opens the old price box; the desk never sees it.
  const [priceOpen, setPriceOpen] = useState(false);
  const [discountText, setDiscountText] = useState('');
  const [percent, setPercent] = useState(false);
  const [reasonChip, setReasonChip] = useState('');
  const [otherReason, setOtherReason] = useState('');
  const [dueOn, setDueOn] = useState(addDays(today, 7));
  const [joiningText, setJoiningText] = useState('');
  const [collectText, setCollectText] = useState('');
  // C7-28: the same start as the Collect sheet (Cash), so cash taken at a sale is never counted as UPI.
  const [method, setMethod] = useState<PaymentMethod>(DEFAULT_PAYMENT_METHOD);
  // C7-29: the day the money was received (a sale written in the next morning).
  const [paidOn, setPaidOn] = useState(today);
  // C7-30: a price above the plan's is asked about once; any change asks again.
  const [warned, setWarned] = useState<string | null>(null);
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [problem, setProblem] = useState<SaleProblem | null>(null);
  const [saving, setSaving] = useState(false);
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
  // Percent: rupees = floor(price x % / 100), whole rupees; the stored value is rupees.
  const discountP =
    typedDiscount === null || baseP === null
      ? null
      : percent
        ? Math.floor((baseP * (typedDiscount / 100)) / 100 / 100) * 100
        : typedDiscount;
  const priceP = baseP !== null && discountP !== null ? baseP - discountP : null;
  // Everything off the plan's price (a price set lower, then the Discount box), or the box alone off a higher price.
  const shownDiscountP =
    priceP === null || discountP === null ? null : ownHigher ? discountP : listP !== null ? Math.max(0, listP - priceP) : discountP;
  const needsReason = (discountP !== null && discountP > 0) || ownLower;
  const joiningP =
    joiningText.trim() === '' ? (defaults?.joiningFeeP ?? null) : parseRupeeInput(joiningText);
  const collectP = collectText.trim() === '' ? 0 : parseRupeeInput(collectText);

  const totalP = priceP !== null && joiningP !== null ? priceP + joiningP : null;
  const endsOn = plan && isValidDateISO(startsOn) ? endDateForPlan(startsOn, plan) : null;
  const balanceP = totalP !== null && collectP !== null ? Math.max(0, totalP - collectP) : null;
  const dueNeeded = balanceP !== null && balanceP > 0;
  // R-893 G5: "Paid upfront" only for a sale paid in full now; with money still due it is not offered (and not kept).
  const reasonOptions: readonly string[] = dueNeeded ? DISCOUNT_REASONS.filter((r) => r !== PAID_UPFRONT) : DISCOUNT_REASONS;
  const pickedChip = dueNeeded && reasonChip === PAID_UPFRONT ? '' : reasonChip;
  const reason = pickedChip === 'Other' ? otherReason.trim() : pickedChip;

  const errorFor = (field: SaleProblem['field']) =>
    problem?.field === field ? problem.message : null;
  /** Any change: the problem and the "price above the plan's" question go away. */
  const changed = () => {
    setProblem(null);
    setWarned(null);
  };

  const submit = async () => {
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
      return;
    }
    const warning = saleWarning({ priceP, joiningFeeP: joiningP, listPriceP: plan?.priceP ?? null, listJoiningFeeP: plan?.joiningFeeP ?? null, startsOn, today, usualStart: defaults?.startsOn });
    if (warning && warned !== warning) {
      setWarned(warning);
      return;
    }

    setSaving(true);
    setProblem(null);
    try {
      const result = await sellMembership({
        memberId: view.member.id,
        planId: plan!.id,
        startsOn,
        priceP: priceP!,
        joiningFeeP: joiningP!,
        notes: notes.trim() || null,
        collectNowP: collectP!,
        method,
        reference: reference.trim() || null,
        paidOn: collectP && collectP > 0 ? paidOn : today,
        soldBy: taker.id,
        soldByName: taker.name,
        requestId,
        discountReason: needsReason ? reason : null,
        dueOn: dueNeeded ? dueOn : null,
        listPriceP: ownHigher ? baseP : null,
      });
      onSold?.(result);
      onClose();
    } catch (e) {
      setProblem({ field: 'plan', message: e instanceof Error ? e.message : 'Could not save this membership.' });
    } finally {
      setSaving(false);
    }
  };

  if (plans.length === 0) {
    return (
      <Sheet title="Sell membership" onClose={onClose}>
        <ErrorBanner>
          {role === 'staff'
            ? // C7-42: the front desk cannot add plans; it says who can.
              'There are no plans to sell yet. Ask the owner to add a plan.'
            : 'You haven’t created any plans yet. Add a plan first, then you can sell it here.'}
        </ErrorBanner>
      </Sheet>
    );
  }

  return (
    <Sheet
      title={defaults?.isRenewal ? 'Renew membership' : 'Sell membership'}
      onClose={onClose}
      wide
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={saving}>
            {saving ? 'Saving…' : warned ? 'Yes, save' : 'Confirm'}
          </Button>
        </>
      }
    >
      {problem && problem.field === 'plan' && <ErrorBanner>{problem.message}</ErrorBanner>}
      {warned && <ErrorBanner>{warned}</ErrorBanner>}

      <div style={{ color: color.inkSecondary, fontFamily: font.body, fontSize: 14 }}>
        For <strong style={{ color: color.ink }}>{view.member.fullName}</strong>
        {view.coversUntil && (
          <>
            {' · '}
            {`valid till ${formatDay(view.coversUntil)}`}
          </>
        )}
      </div>

      <SelectField
        label="Plan"
        value={planId}
        onChange={(v) => {
          setPlanId(v);
          setPriceText('');
          setDiscountText('');
          setJoiningText('');
          setCollectText('');
          setProblem(null);
        }}
        options={plans.map((p) => ({ value: p.id, label: `${p.name} — ${formatINR(p.priceP)}` }))}
      />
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
          onChange={(v) => {
            setStartsOnOverride(v);
            setProblem(null);
          }}
          error={errorFor('startsOn')}
          hint={!startsOnOverride && defaults && defaults.startsOn > today ? `The day after their current plan ends (${formatDay(addDays(defaults.startsOn, -1))}).` : undefined}
        />
        <div style={{ marginTop: space.md }}>
          <div style={{ fontFamily: font.body, fontSize: 12, color: color.inkSecondary, marginBottom: 5 }}>
            Valid till
          </div>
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
            <div style={{ fontFamily: font.body, fontSize: 12, color: color.inkMuted }}>
              {`Last day they can train. The next plan can start ${formatDay(addDays(endsOn, 1))}.`}
            </div>
          )}
        </div>
      </Grid>

      <div style={{ marginTop: space.md, fontFamily: font.body, fontSize: 14, color: color.inkSecondary }}>
        {'Plan price '}
        <strong style={{ fontFamily: font.mono, color: color.ink }}>{plan ? formatINR(plan.priceP) : '—'}</strong>
        {role === 'owner' && !priceOpen && (
          <>
            {' · '}
            <button
              type="button"
              onClick={() => setPriceOpen(true)}
              style={{ background: 'none', border: 0, padding: 0, color: color.accentBright, fontFamily: font.body, fontSize: 14, cursor: 'pointer', textDecoration: 'underline' }}
            >
              Change price
            </button>
          </>
        )}
      </div>
      {priceOpen && (
        <TextField
          label="Plan price"
          value={priceText}
          onChange={(v) => {
            setPriceText(v);
            changed();
          }}
          inputMode="decimal"
          placeholder={plan ? formatINR(plan.priceP) : ''}
          hint="Leave this box blank to keep the plan price. If you type a lower price, it counts as a discount and you must pick a reason below."
        />
      )}

      <Grid min={220}>
        {ownLower ? (
          <div style={{ marginTop: space.md }}>
            <div style={{ fontFamily: font.body, fontSize: 12, color: color.inkSecondary, marginBottom: 5 }}>Discount</div>
            <div data-testid="discount-from-price" style={{ minHeight: 44, display: 'flex', alignItems: 'center', fontFamily: font.mono, fontSize: 15, color: color.ink }}>
              {shownDiscountP === null ? '—' : formatINR(shownDiscountP)}
            </div>
            <div style={{ fontFamily: font.body, fontSize: 12, color: color.inkMuted }}>
              From the lower price you typed above. To type a discount here instead, clear that box.
            </div>
          </div>
        ) : (
        <div>
          <TextField
            label="Discount (optional)"
            value={discountText}
            onChange={(v) => {
              setDiscountText(v);
              changed();
            }}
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
            onChange={(v) => {
              setPercent(v === 'pct');
              changed();
            }}
            options={[
              { value: 'rs', label: '₹' },
              { value: 'pct', label: '%' },
            ]}
          />
        </div>
        )}
        <TextField
          label="Joining fee"
          value={joiningText}
          onChange={(v) => {
            setJoiningText(v);
            changed();
          }}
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
      </Grid>

      {needsReason && (
        <div style={{ marginTop: space.md }}>
          <div style={{ fontFamily: font.body, fontSize: 12, color: color.inkSecondary, marginBottom: 5 }}>Reason for discount</div>
          <ChipToggle
            label="Reason for discount"
            wrap
            value={pickedChip}
            onChange={(v) => {
              setReasonChip(v);
              changed();
            }}
            options={[...reasonOptions, 'Other'].map((r) => ({ value: r, label: r }))}
          />
          {dueNeeded && (
            <div style={{ marginTop: 4, fontFamily: font.body, fontSize: 12, color: color.inkMuted }}>
              {`"${PAID_UPFRONT}" shows only when the member pays the full amount now.`}
            </div>
          )}
          {/* R-893 G5 (approved board): the reason stays in the gym's records; the receipt and the member app never show it. */}
          <div data-testid="reason-private-line" style={{ marginTop: 4, fontFamily: font.body, fontSize: 12, color: color.inkMuted }}>
            Only your gym sees the reason. It is not printed on the receipt.
          </div>
          {pickedChip === 'Other' && (
            <TextField
              label="Type the reason"
              value={otherReason}
              onChange={(v) => {
                setOtherReason(v.slice(0, DISCOUNT_REASON_MAX));
                changed();
              }}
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

      <div
        style={{
          marginTop: space.lg,
          padding: space.lg,
          background: color.surfaceSunken,
          borderRadius: 14,
          border: `1px solid ${color.border}`,
        }}
      >
        {[
          ['Plan price', (listP ?? baseP) === null ? '—' : formatINR((listP ?? baseP)!)],
          ...(ownHigher && baseP !== null ? [['Your price', formatINR(baseP)]] : []),
          ['Discount', shownDiscountP === null ? '—' : shownDiscountP > 0 ? `- ${formatINR(shownDiscountP)}` : formatINR(0)],
          ['Joining fee', joiningP === null ? '—' : formatINR(joiningP)],
        ].map(([k, v]) => (
          <Row key={k}>
            <span style={{ fontFamily: font.body, fontSize: 13, color: color.inkSecondary, flex: 1 }}>{k}</span>
            <span style={{ fontFamily: font.mono, fontSize: 14, color: color.inkSecondary }}>{v}</span>
          </Row>
        ))}
        <Row>
          <span style={{ fontFamily: font.body, fontSize: 13, color: color.inkSecondary, flex: 1 }}>
            Total to pay
          </span>
          <span style={{ fontFamily: font.mono, fontSize: 20, fontWeight: 700, color: color.ink }}>
            {totalP === null ? '—' : formatINR(totalP)}
          </span>
        </Row>

        <TextField
          label="Received now"
          value={collectText}
          onChange={(v) => {
            setCollectText(v);
            setProblem(null);
          }}
          inputMode="decimal"
          placeholder="0"
          hint="Leave blank if they will pay later. It will show in Dues."
          error={errorFor('collectNowP')}
        />

        {/* F79 (R-328): a UPI QR for what they pay now (the whole total when nothing is typed). A payment
            link needs a saved membership: save with nothing received, then Collect payment makes one. */}
        <CollectOnline
          amountP={collectP !== null && collectP > 0 ? collectP : totalP}
          kind="fee"
          memberId={view.member.id}
          payRef={null}
          label={plan?.name ?? ''}
          note={upiReceiptNote(nextReceiptNo(snapshot.payments, isValidDateISO(paidOn) ? paidOn : today, snapshot.gym.receiptPrefix))}
          memberName={view.member.fullName}
          phone={view.member.phone}
          onUpiShown={() => {
            setMethod('upi');
            if (collectText.trim() === '' && totalP !== null) setCollectText(String(totalP / 100));
            setProblem(null);
          }}
        />

        <Grid min={200}>
          <SelectField
            label="Paid by"
            value={method}
            onChange={(v) => setMethod(v as PaymentMethod)}
            options={methodOptions()}
          />
          <TextField
            label="Reference (optional)"
            value={reference}
            onChange={setReference}
            placeholder={method === 'upi' ? 'UPI ref no.' : 'Cheque / card last 4'}
          />
        </Grid>

        {collectP !== null && collectP > 0 && (
          <DayField
            label="Received on"
            value={paidOn}
            onChange={(v) => {
              setPaidOn(v);
              setProblem(null);
            }}
            error={errorFor('paidOn')}
          />
        )}

        {dueNeeded && (
          <Row>
            <span style={{ fontFamily: font.body, fontSize: 13, color: color.warning, fontWeight: 700, flex: 1 }}>Still due</span>
            <span style={{ fontFamily: font.mono, fontSize: 16, fontWeight: 700, color: color.warning }}>{formatINR(balanceP!)}</span>
          </Row>
        )}
      </div>

      {dueNeeded && (
        <section aria-label="Due amount reminder" style={{ marginTop: space.lg }}>
          <div style={{ fontFamily: font.body, fontSize: 15, fontWeight: 700, color: color.ink }}>Due amount reminder</div>
          <div style={{ fontFamily: font.body, fontSize: 13, color: color.inkSecondary, marginTop: 2 }}>
            Pick the day the member will pay the rest. Tap the calendar, or tap a quick choice.
          </div>
          <DayField
            label="Pay the rest by"
            value={dueOn}
            min={today}
            max={addDays(today, DUE_MAX_DAYS)}
            onChange={(v) => {
              setDueOn(v);
              setProblem(null);
            }}
            error={errorFor('dueOn')}
            hint={
              'Who gets reminded: your staff get an alert in the admin app at 9:30 am on this day. The member shows in Money -> Dues under "Due today".' +
              (view.member.appUserId ? ' If they use the MettleUp app on Android with gym reminders on, the app reminds them too.' : '')
            }
          />
          <ChipToggle
            label="Quick choice for the pay-by day"
            value={[3, 7, 15].map((n) => addDays(today, n)).includes(dueOn) ? dueOn : ''}
            onChange={(v) => {
              setDueOn(v);
              setProblem(null);
            }}
            options={QUICK_DUE.map(([n, label]) => ({ value: addDays(today, n), label }))}
          />
        </section>
      )}

      <TextField label="Notes (optional)" value={notes} onChange={setNotes} multiline />
    </Sheet>
  );
}

/**
 * Take money against an existing due.
 *
 * This screen exists because review found the CRM could take a part-payment at the
 * point of sale and then had NO way to ever collect the rest: `recordPayment` was
 * implemented in the adapter but unreachable from the UI, so a member's balance
 * could only grow, and the owner's only escape was to cancel the membership —
 * which "cleared" the debt by hiding it. A dues ledger you cannot settle is worse
 * than no dues ledger.
 */

import { useEffect, useMemo, useState } from 'react';

import { useCrm } from '../../store';
import { useAuth, useRole } from '../../auth/AuthProvider';
import { takerOf } from '../../auth/permissions';
import { formatDay, isValidDateISO } from '../../logic/dates';
import { bookedP, isBooked, isChased, unpaidForMembership } from '../../logic/membership';
import { formatINR, parseRupeeInput } from '../../logic/money';
import { DEFAULT_PAYMENT_METHOD, methodOptions } from '../../logic/payments';
import { DESK_BACKDATE_DAYS, receiptDateProblem } from '../../logic/receiptRules';
import type { MemberView, Payment, PaymentMethod } from '../../types';
import { EARLIEST_DATE as EARLIEST_SENSIBLE_DAY } from '../../data/adapter';
import { newRequestId } from '../../data/local';
import { Button, ErrorBanner, Grid, Row, SelectField, Sheet, TextField, color, font, space } from '../kit';
import { HeldMoneyLine } from '../offline';
import { useOffline } from '../offlineContext';
import { CollectOnline } from '../../pay/CollectOnline';
import type { PayRequest } from '../../pay/payApi';
import { justPaidOnline, onlineReference, receiptMethod, upiPlanNote } from '../../pay/payWords';
import { useBeforeDeskMoney } from '../../pay/useDeskPay';
import { DayField } from '../DayField';
import { referenceLabel, referenceToSave, upiToFor } from '../../logic/oneForm';
import { t } from '../../lang/lang';
import { STUCK_WORDS } from '../../data/cloud';
import { anyText, saveMayLand } from '../../logic/formTyped';
import { useCloseAsk } from '../closeAsk';

/** R-1183: the amount box while money of this member waits on this device. */
export const HELD_AMOUNT_WORDS = {
  hint: 'Type only the money that you take now.', // member-words
  missing: 'Type the amount that you take now.', // member-words
} as const;

export function CollectPaymentSheet({
  view,
  startWith,
  onClose,
  onCollected,
}: {
  view: MemberView;
  /** R-1186: the plan of the row that was pressed, so "Collect" on a booked row takes that plan's money. */
  startWith?: string;
  onClose: () => void;
  /** Handed the written receipt so the caller can offer to print it. */
  onCollected?: (payment: Payment) => void;
}) {
  const { snapshot, today, recordPayment, prepareOffline } = useCrm();
  // Offline front desk (review SHOULD 5): the first money sheet opened online gives this device its
  // own receipt series, so it can take payments if the internet goes later.
  useEffect(() => prepareOffline(), [prepareOffline]);
  // C7-12: the receipt says who took the money (the server stamps the same from the session).
  const taker = takerOf(useAuth().session);
  const role = useRole();
  // Review round 3 (R-550): closes this due's open online payment links before the desk takes the money another way.
  const beforeDeskMoney = useBeforeDeskMoney();

  const owing = useMemo(() => {
    const payments = snapshot.payments.filter((p) => p.memberId === view.member.id);
    return snapshot.memberships
      .filter((m) => m.memberId === view.member.id && isChased(m))
      .map((m) => ({ membership: m, unpaidP: unpaidForMembership(m, payments) }))
      .filter((row) => row.unpaidP > 0)
      .sort((a, b) => a.membership.startsOn.localeCompare(b.membership.startsOn));
  }, [snapshot, view.member.id]);

  const [membershipId, setMembershipId] = useState<string>(
    (owing.find((o) => o.membership.id === startWith) ?? owing[0])?.membership.id ?? '',
  );
  const selected = owing.find((o) => o.membership.id === membershipId) ?? null;

  const laterP = bookedP(view);

  const [amountText, setAmountText] = useState('');
  const [method, setMethod] = useState<PaymentMethod>(DEFAULT_PAYMENT_METHOD);
  const [reference, setReference] = useState('');
  const referenceBox = referenceLabel(method);
  // Card digits must never be saved as a UPI number, or the other way round.
  const payBy = (next: PaymentMethod) => {
    if (next !== method) setReference('');
    setMethod(next);
  };
  const [paidOn, setPaidOn] = useState(today);
  const [error, setErrorAt] = useState<string | null>(null);
  // R-1392: a wrong amount or day stands at its own box; every other error in the banner.
  const [errorBox, setErrorBox] = useState<'amount' | 'day' | null>(null);
  const setError = (words: string | null, at: 'amount' | 'day' | null = null) => {
    setErrorAt(words);
    setErrorBox(words === null ? null : at);
    if (words !== null && at !== null) {
      requestAnimationFrame(() => {
        const first = document.querySelector<HTMLElement>('[role="dialog"] [aria-invalid="true"]');
        first?.scrollIntoView({ block: 'center', behavior: 'smooth' });
        first?.focus({ preventScroll: true });
      });
    }
  };
  const [saving, setSaving] = useState(false);
  // R-1314: what the last save left behind. Nothing sets them back while the form is open.
  const [kept, setKept] = useState(false);
  const [mayLand, setMayLand] = useState(false);
  const [askedText, setAskedText] = useState<string | null>(null);
  const closeAsk = useCloseAsk({ typed: anyText(amountText === askedText ? '' : amountText, reference), saving, kept, mayLand, savedName: null }, onClose);
  // C7-1: one id for this sheet's save. "No internet" can still have saved it (the background
  // refresh sends it later); pressing again then finds that receipt instead of making a second.
  const [requestId] = useState(newRequestId);

  // R-1183: some of this member's money is on this device and not saved, so what they owe is not sure. The full amount is
  // never filled in then: the desk types what it got now.
  const held = useOffline().heldMoney.some((h) => h.memberId === view.member.id && h.amountP > 0);
  // Default to settling the balance in full — the common case at a counter.
  const blank = amountText.trim() === '';
  const amountP = blank ? (held ? null : (selected?.unpaidP ?? null)) : parseRupeeInput(amountText);
  // UAT A-29 (30 Oct 2026): an amount above the due (refused on save) no longer shows "clears all dues".
  const remainingP =
    selected && amountP !== null && amountP > 0 && amountP <= selected.unpaidP ? selected.unpaidP - amountP : null;

  // F79 (R-328): paid online through the gym's payment company: the receipt saves itself, with the
  // company's payment id as the reference and one request id per payment (a retry finds the same receipt).
  const savePaidOnline = async (r: PayRequest): Promise<string | null> => {
    if (!selected) return null;
    const payment = await recordPayment({
      memberId: view.member.id,
      membershipId: selected.membership.id,
      amountP: r.paidP || r.amountP,
      method: receiptMethod(r),
      paidOn: today,
      reference: onlineReference(r) || null,
      // R-978: the UPI ID a plain UPI payment went to (never for money through the payment company).
      ...(() => {
        const upiTo = upiToFor({ method: receiptMethod(r), provider: r.provider ?? null, payUpiId: r.upiId ?? null });
        return upiTo ? { upiTo } : {};
      })(),
      note: r.testMode ? 'Paid online (test mode)' : 'Paid online',
      collectedBy: taker.id,
      collectedByName: taker.name,
      requestId: `pay-${r.id}`,
    });
    onCollected?.(payment);
    onClose();
    return payment.receiptNo;
  };

  const submit = async () => {
    if (!selected) return setError('Pick the membership this payment is for.');
    if (held && blank) return setError(HELD_AMOUNT_WORDS.missing, 'amount');
    if (amountP === null) return setError('That amount looks wrong. Type it again.', 'amount');
    if (amountP <= 0) return setError('Type an amount more than zero.', 'amount');
    if (amountP > selected.unpaidP) {
      return setError(
        `That is more than the ${formatINR(selected.unpaidP)} due on this membership.`,
        'amount',
      );
    }
    // Checked BEFORE the future test, because a half-typed or cleared date field
    // passes `paidOn > today` and then throws deep inside the receipt-number maths,
    // showing the desk "Not a YYYY-MM-DD date:". A mistyped year (0002) got as far
    // as storage and minted a receipt number nothing could read back.
    if (!isValidDateISO(paidOn)) return setError('Pick the date you got this money.', 'day');
    if (paidOn < EARLIEST_SENSIBLE_DAY) {
      return setError('That date looks wrong. Check the year.', 'day');
    }
    // UAT F-02: never ahead; the front desk at most 31 days back (the server refuses the same, 0021).
    const dateProblem = receiptDateProblem(paidOn, today, role);
    if (dateProblem) return setError(dateProblem, 'day');

    setSaving(true);
    setError(null);
    try {
      // Review round 3 (R-550): a link for this due could still be paid after the desk takes cash. The server closes
      // every open link for it first; if the member paid one a moment ago, nothing is saved (no double payment).
      // Review round 4 (R-554): the amount and the due go too, so taking only the REST of a part payment made online is fine.
      const paidOnline = await beforeDeskMoney('fee', selected.membership.id, { amountP, dueP: selected.unpaidP });
      if (paidOnline) {
        setError(justPaidOnline('fee', view.member.fullName, paidOnline));
        return;
      }
      const payment = await recordPayment({
        memberId: view.member.id,
        membershipId: selected.membership.id,
        amountP,
        method,
        paidOn,
        // F470: cash has no reference box, so a number typed before switching to cash is never saved.
        reference: referenceToSave(method, reference),
        // R-978: a desk UPI payment keeps the gym's UPI ID it went to (shown to the desk only).
        ...(() => {
          const upiTo = upiToFor({ method, gymUpiId: snapshot.gym.upiId ?? null });
          return upiTo ? { upiTo } : {};
        })(),
        note: null,
        collectedBy: taker.id,
        collectedByName: taker.name,
        requestId,
      });
      onCollected?.(payment);
      onClose();
    } catch (e) {
      if (e instanceof Error && e.message === STUCK_WORDS) setKept(true);
      if (saveMayLand(e)) setMayLand(true);
      setError(e instanceof Error ? e.message : 'Could not save this payment. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  if (owing.length === 0) {
    return (
      <Sheet title="Collect payment" onClose={onClose}>
        {/* R-1202: the last due was not surely saved (the internet dropped): that is said, never "no dues". */}
        {error ? (
          <ErrorBanner>{error}</ErrorBanner>
        ) : (
          <p style={{ margin: 0, fontFamily: font.body, fontSize: 14, color: color.inkSecondary }}>
            {/* R-1207, line 11: never "fully paid": a cancelled plan can have money that nobody collects now. */}
            {t('{name} owes nothing now.', { name: view.member.fullName })}
          </p>
        )}
      </Sheet>
    );
  }

  return (
    <Sheet
      title="Collect payment"
      onClose={closeAsk.leave}
      ask={closeAsk.ask}
      footer={
        <>
          <Button variant="ghost" onClick={closeAsk.leave}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={saving}>
            {saving ? 'Saving…' : 'Save payment'}
          </Button>
        </>
      }
    >
      {error && errorBox === null && <ErrorBanner>{error}</ErrorBanner>}

      <div style={{ fontFamily: font.body, fontSize: 14, color: color.inkSecondary }}>
        From <strong style={{ color: color.ink }}>{view.member.fullName}</strong> ·{' '}
        {/* R-1186: money for a plan that has not started is not called due. */}
        {[
          view.dueNowP > 0 ? `${formatINR(view.dueNowP)} due in total` : null,
          laterP > 0 ? `${formatINR(laterP)} booked, not started` : null,
        ]
          .filter(Boolean)
          .join(' · ')}
      </div>
      <HeldMoneyLine memberId={view.member.id} style={{ marginTop: space.sm }} />

      <SelectField
        label="For which membership"
        value={membershipId}
        onChange={(v) => {
          setMembershipId(v);
          setAmountText('');
          setError(null);
        }}
        options={owing.map((o) => ({
          value: o.membership.id,
          label: `${o.membership.planName} (${formatDay(o.membership.startsOn)}) — ${formatINR(o.unpaidP)} ${isBooked(o.membership, today) ? 'booked, not started' : 'due'}`,
        }))}
      />

      <TextField
        label="Amount received"
        value={amountText}
        onChange={(v) => {
          setAmountText(v);
          setError(null);
        }}
        inputMode="decimal"
        error={errorBox === 'amount' ? error : null}
        placeholder={selected && !held ? formatINR(selected.unpaidP) : ''}
        hint={held ? HELD_AMOUNT_WORDS.hint : 'Leave blank to collect the full amount due.'}
      />

      {/* F79 (R-328): a UPI QR (and a payment link once a company is connected) for this amount. */}
      {selected && (
        <CollectOnline
          amountP={amountP !== null && amountP > 0 && amountP <= selected.unpaidP ? amountP : null}
          kind="fee"
          memberId={view.member.id}
          payRef={selected.membership.id}
          label={selected.membership.planName}
          note={upiPlanNote(view.member.fullName, selected.membership.planName)}
          memberName={view.member.fullName}
          phone={view.member.phone}
          onUpiShown={() => payBy('upi')}
          onAsked={() => setAskedText(amountText)}
          onPaid={savePaidOnline}
        />
      )}

      <Grid min={200}>
        <SelectField
          label="Paid by"
          value={method}
          onChange={(v) => payBy(v as PaymentMethod)}
          options={methodOptions()}
        />
        {referenceBox && <TextField label={t(referenceBox)} value={reference} onChange={setReference} />}
      </Grid>

      <DayField
        label="Received on"
        value={paidOn}
        onChange={(v) => {
          setPaidOn(v);
          setError(null);
        }}
        error={errorBox === 'day' ? error : null}
        hint={role === 'staff' ? `Today, or up to ${DESK_BACKDATE_DAYS} days back.` : undefined}
      />

      {remainingP !== null && !held && (
        <Row>
          <span
            style={{
              marginTop: space.md,
              fontFamily: font.body,
              fontSize: 13,
              fontWeight: 600,
              color: remainingP > 0 ? color.warning : color.goodText,
            }}
          >
            {remainingP > 0
              ? `Still due after this: ${formatINR(remainingP)}`
              : 'This clears all dues on this membership.'}
          </span>
        </Row>
      )}
    </Sheet>
  );
}

/**
 * F79 online payments (R-328): payments that came in online while no sheet was open (the member paid
 * the link later, from home). Every 5 minutes while the admin app is in view (R-522: never with the tab
 * hidden; at once when it comes back), on any admin page (R-775: was Today only; the job is
 * paidOnlineJob.tsx, mounted by the panel shell), the desk asks the
 * server for paid links with no receipt yet and makes each receipt by itself: same receipt numbers and
 * rules as the desk's own (recordPayment), the company's payment id as the reference, "Paid online" as
 * the note. One desk at a time makes a receipt (claimReceipt is a 5-minute lease), and the same
 * payment can never make two receipts (requestId `pay-<id>`, the store's C7-1 rule).
 *
 * A payment that cannot become a receipt by itself (the membership was removed, or it is more than is
 * due now) is shown on Today: "Paid online, receipt not made", with the member and the amount, so the
 * desk can save it by hand and tap "I saved it".
 */

import type { CrmSnapshot, RecordPaymentInput } from '../data/adapter';
import { t } from '../lang/lang';
import { dateISOFromEpoch, type DateISO } from '../logic/dates';
import { isRealMoney, joinLeftover } from '../logic/joinPay';
import { waitingOnlineJoins } from '../logic/selfJoin';
import { formatINR } from '../logic/money';
import { useCrm } from '../store';
import { Button, Card, Row, SectionTitle, color, font, space } from '../ui/kit';
import { navigate } from '../ui/router';
import { setStuckPaid, useStuckPaid, type StuckWhy } from './paidStuck';
import { checkBeforeApprove, claimReceipt, markRecorded, type PayRequest } from './payApi';
import { onlineReference, receiptMethod } from './payWords';
import { SaveOnlinePayment } from './SaveOnlinePayment';
import { saveOptions, savedReceipt } from './saveOnline';
import { useDeskPay } from './useDeskPay';

export type { StuckWhy } from './paidStuck';

/** Can this paid request become a receipt by itself? PURE. */
export function stuckWhy(
  r: PayRequest,
  memberships: readonly { id: string; memberId: string; priceP: number; joiningFeeP: number }[],
  unpaid: (membershipId: string) => number,
): StuckWhy | null {
  // Payment sweep (R-542): a test-mode payment is never a receipt (anyone can "pay" a test link).
  if (!isRealMoney(r)) return 'TEST_MODE';
  const m = memberships.find((x) => x.id === r.ref && x.memberId === r.memberId);
  if (!m) return 'NO_MEMBERSHIP';
  if ((r.paidP || r.amountP) > unpaid(m.id)) return 'MORE_THAN_DUE';
  return null;
}

/** R-1182: an approved renewal request and the plan it was approved with (null: not known). */
export interface ApprovedRequest {
  id: string;
  membershipId: string | null;
}

/**
 * R-950: a paid renewal (kind 'renew', ref = the plan request) as the fee of the plan Approve sold for it (ref = that
 * membership, found by the sale's requestId = the plan request's id), or null while there is no such plan (not approved
 * yet, taken back, declined). Every other request as it is.
 * R-1182: a plan that the desk sold by hand has another id; the server closed the request with it. `approved` = the
 * request rows this panel knows, with the plan each one was approved with. A plan that Approve sold and the desk then
 * cancelled is skipped: the row names the plan that was sold after it, or else still the cancelled one (listed). PURE.
 */
export function renewAsFee(
  r: PayRequest,
  memberships: readonly { id: string; memberId: string; requestId?: string | null; cancelled?: boolean }[],
  approved: readonly ApprovedRequest[] = [],
): PayRequest | null {
  if (r.kind !== 'renew') return r;
  const byHand = approved.find((x) => x.id === r.ref)?.membershipId;
  const sold =
    memberships.find((m) => m.requestId === r.ref && m.memberId === r.memberId && !m.cancelled) ??
    (byHand ? memberships.find((m) => m.id === byHand && m.memberId === r.memberId) : undefined);
  return sold && r.memberId ? { ...r, ref: sold.id } : null;
}

/** The receipt's date: the day it was paid (India time), never later than today. PURE. */
export function paidDay(paidAt: string | null, today: string): string {
  const ms = paidAt ? Date.parse(paidAt) : NaN;
  const day = Number.isFinite(ms) ? dateISOFromEpoch(ms) : '';
  return day && day <= today ? day : today;
}

/** The server calls one sweep makes (tests pass fakes). */
export interface SweepApi {
  claim: typeof claimReceipt;
  recorded: typeof markRecorded;
  recheck: typeof checkBeforeApprove;
}
const SERVER: SweepApi = { claim: claimReceipt, recorded: markRecorded, recheck: checkBeforeApprove };

/**
 * One sweep: every paid online payment with no receipt yet becomes a receipt by itself, or is listed as stuck (why).
 * Review round 4 (R-554): a fee paid through a company is asked about once more first, exactly as Approve does: refunded
 * since (in full or in part) = no receipt; the desk sees it ("REFUNDED"). No answer (no internet, an older server):
 * the receipt is made as before.
 */
export async function sweepPaid(
  key: string,
  paid: readonly PayRequest[],
  ctx: {
    snap: Pick<CrmSnapshot, 'memberships' | 'payments' | 'enquiries'>;
    unpaid: (membershipId: string) => number;
    day: DateISO;
    taker: { id: string | null; name: string | null };
    save: (input: RecordPaymentInput) => Promise<{ receiptNo?: string | null }>;
    /** R-1182: the approved renewal requests (a plan sold by hand is found by them). */
    approved?: readonly ApprovedRequest[];
  },
  api: SweepApi = SERVER,
): Promise<{ r: PayRequest; why: StuckWhy }[]> {
  const left: { r: PayRequest; why: StuckWhy }[] = [];
  const waiting = new Set(waitingOnlineJoins(ctx.snap.enquiries).map((j) => j.enquiry.id));
  for (const paidReq of paid) {
    // Payment sweep (R-542): a join payment nobody approved must not sit unseen: the gym holds that money.
    if (paidReq.kind === 'join') {
      const r = paidReq;
      const leftover = joinLeftover(r, waiting, ctx.snap.payments);
      if (leftover.kind === 'stuck') left.push({ r, why: leftover.why });
      else if (leftover.kind === 'saved') {
        const { token } = await api.claim(key, r.id);
        if (token) await api.recorded(key, r.id, { token, receiptNo: leftover.receiptNo });
      }
      continue;
    }
    // R-950 B1 family: a receipt already made with this payment's own id (Save on "Paid online, receipt not made" or
    // on money taken back, whose reply was lost): tell the server, never save it again or list it as stuck.
    const already = savedReceipt(paidReq, ctx.snap.payments);
    if (already) {
      const { token } = await api.claim(key, paidReq.id);
      if (token) await api.recorded(key, paidReq.id, { token, receiptNo: already.receiptNo });
      continue;
    }
    // R-950: a renewal paid in the member app becomes the receipt of the plan Approve sold for it (that sale carries the
    // plan request's id). Not approved yet, or taken back: nothing here ("Requests from the app" shows it).
    const r = renewAsFee(paidReq, ctx.snap.memberships, ctx.approved);
    if (!r || r.kind === 'join' || r.kind === 'shop' || !r.memberId) continue;
    const memberId = r.memberId;
    const why = stuckWhy(r, ctx.snap.memberships, ctx.unpaid);
    if (why) {
      left.push({ r, why });
      continue;
    }
    if (r.provider) {
      const fresh = await api.recheck(key, r.id).catch((e: unknown) => {
        console.warn('[pay] the check before an online receipt did not answer; made as before', e instanceof Error ? e.message : e);
        return null;
      });
      if (fresh?.refunded) {
        left.push({ r, why: 'REFUNDED' });
        continue;
      }
    }
    const { token } = await api.claim(key, r.id);
    if (!token) continue; // another desk is making it
    const payment = await ctx.save({
      memberId,
      membershipId: r.ref,
      amountP: r.paidP || r.amountP,
      method: receiptMethod(r),
      paidOn: paidDay(r.paidAt, ctx.day),
      reference: onlineReference(r) || null,
      note: r.testMode ? 'Paid online (test mode)' : 'Paid online',
      collectedBy: ctx.taker.id,
      collectedByName: ctx.taker.name,
      requestId: `pay-${r.id}`,
    });
    await api.recorded(key, r.id, { token, receiptNo: payment.receiptNo ?? '' });
  }
  return left;
}

/** R-775: shows what the panel-wide sweep (paidOnlineJob.tsx) could not make into a receipt. */
export function PaidOnlineCard() {
  const { snapshot } = useCrm();
  const { state, key } = useDeskPay();
  const on = state?.on === true && state.connectOn;
  const stuck = useStuckPaid();

  const savedByHand = async (r: PayRequest) => {
    if (!key) return;
    try {
      const { token } = await claimReceipt(key, r.id);
      if (token) await markRecorded(key, r.id, { token, receiptNo: '' });
      setStuckPaid((old) => old.filter((x) => x.r.id !== r.id));
    } catch (e) {
      console.warn('[pay] could not mark an online payment as saved', e instanceof Error ? e.message : e);
    }
  };

  if (!on || stuck.length === 0) return null;
  // A join payment's person, once made a member (the request's enquiry says who); every other one names its member.
  const memberOf = (r: PayRequest): string | null => (r.kind === 'join' ? (snapshot.enquiries.find((e) => e.id === r.ref)?.memberId ?? null) : r.memberId);
  const nameOf = (r: PayRequest) =>
    (r.kind === 'join' ? snapshot.enquiries.find((e) => e.id === r.ref)?.name : snapshot.members.find((m) => m.id === r.memberId)?.fullName) ?? t('A member');

  return (
    <Card style={{ marginBottom: space.lg }}>
      <SectionTitle>{t('Paid online, receipt not made')}</SectionTitle>
      <p style={{ margin: 0, fontFamily: font.body, fontSize: 13, color: color.inkSecondary }}>
        {t('These members paid online, but the receipt could not be made by itself. Tap Save under each one. With no Save, sell them a plan on their member page first.')}
      </p>
      {stuck.map(({ r, why }) => {
        // R-950 B1 family: saved with one tap and the payment's own once-only id (SaveOnlinePayment); "I saved it" only
        // where there is nothing to save to here (saved by hand elsewhere: it saves nothing, it only clears the line).
        const money = why !== 'TEST_MODE' && why !== 'REFUNDED';
        const memberId = memberOf(r);
        const canSave = money && (savedReceipt(r, snapshot.payments) !== null || saveOptions(r, memberId, snapshot.memberships, snapshot.payments).length > 0);
        return (
        <div key={r.id} style={{ marginTop: space.md, paddingTop: space.md, borderTop: `1px solid ${color.border}` }}>
          <div style={{ fontFamily: font.body, fontSize: 14, fontWeight: 700, color: color.ink }}>
            {why === 'TEST_MODE'
              ? t('{name} paid {amount} in test mode', { name: nameOf(r), amount: formatINR(r.paidP || r.amountP) })
              : t('{name} paid {amount} online', { name: nameOf(r), amount: formatINR(r.paidP || r.amountP) })}
          </div>
          <div style={{ fontFamily: font.body, fontSize: 13, color: color.inkMuted }}>
            {why === 'TEST_MODE'
              ? t('Test mode: no real money came in, so no receipt was made. Collect the fee at the desk.')
              : why === 'REFUNDED'
                ? t('This payment was refunded at the payment company, so no receipt was made. Ask them how they will pay.')
                : why === 'JOIN_NOT_APPROVED'
                  ? canSave
                    ? t('They paid on your join page, but were made a member without Approve. They may have paid twice: check, and refund one if so. If not, tap Save.')
                    : t('They paid on your join page, but were made a member without Approve. They may have paid twice: check, and refund one if so. If not, save this payment on their member page.')
                  : why === 'NO_MEMBERSHIP'
                    ? t('The plan this was for is no longer there.')
                    : t('It is more than what is due on that plan now. They may have paid twice: check, and refund one if so.')}{' '}
            {onlineReference(r)}
          </div>
          {canSave && key ? <SaveOnlinePayment payKey={key} r={r} memberId={memberId} onDone={() => setStuckPaid((old) => old.filter((x) => x.r.id !== r.id))} /> : null}
          <Row gap={space.sm} align="center">
            {memberId && (
              <Button variant="quiet" onClick={() => navigate(`/members/${memberId}`)} data-testid="paid-online-open-member">
                {t('Open member')}
              </Button>
            )}
            {canSave ? null : (
              <Button variant="quiet" onClick={() => savedByHand(r)} data-testid="paid-online-saved-by-hand">
                {money ? t('I saved it') : t('Got it')}
              </Button>
            )}
          </Row>
        </div>
        );
      })}
    </Card>
  );
}

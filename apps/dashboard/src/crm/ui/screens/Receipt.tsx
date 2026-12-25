/**
 * One receipt: its paper (ui/ReceiptPaper.tsx, white on screen too, so what the desk sees is what comes out of the printer),
 * then what only the desk sees and does. What the paper says is assembled by the pure `logic/receiptDoc.ts`.
 */

import { validateE164 } from '../../logic/members';
import { receiptDueP } from '../../logic/membership';
import { messageGym, receiptLinkMessage, receiptMessage, type ReceiptLink } from '../../logic/whatsapp';
import { useMemo, useState } from 'react';

import { GymLogo } from '../../brand/GymLogo';
import { useCrm } from '../../store';
import { buildReceiptDoc, type ReceiptDoc } from '../../logic/receiptDoc';
import { Button, Card, EmptyState, PageHeader, color, font, space } from '../kit';
import { useOffline } from '../offlineContext';
import { PAPER, ReceiptPaper } from '../ReceiptPaper';
import { printPaper } from '../printPaper';
import { ReceiptSend } from '../ReceiptSend';
import { RECEIPT_SEND_WORDS } from '../useReceiptLink';
import { navigate } from '../router';
import { receiptBackTo } from '../../logic/receiptDoc';
import { WENT_TO_WORDS } from '../../logic/oneForm';
import { withoutFriendMark } from '../../logic/referrals';
import { t } from '../../lang/lang';

export function ReceiptScreen({ paymentId }: { paymentId: string }) {
  const { snapshot, today, desk } = useCrm();
  // Review MUST 1: an online save that got no answer: its number is sure only once it is sent. No print or send before that.
  const unconfirmed = desk?.unconfirmedIds.includes(paymentId) ?? false;
  const { offline } = useOffline();

  const doc = useMemo<ReceiptDoc | null>(() => {
    const payment = snapshot.payments.find((p) => p.id === paymentId);
    if (!payment) return null;

    return buildReceiptDoc({
      gym: snapshot.gym,
      payment,
      member: snapshot.members.find((m) => m.id === payment.memberId) ?? null,
      membership: payment.membershipId
        ? (snapshot.memberships.find((m) => m.id === payment.membershipId) ?? null)
        : null,
      memberPayments: snapshot.payments.filter((p) => p.memberId === payment.memberId),
      today,
    });
  }, [snapshot, paymentId, today]);

  // R-978: the UPI ID this payment went to, for the desk only (screen part, never printed, never on WhatsApp).
  const upiTo = snapshot.payments.find((p) => p.id === paymentId)?.upiTo ?? null;
  // R-995 item 7 (11 Dec board): the desk's own facts sit in a box under the receipt, "Only your staff see this
  // part": where the money went, the discount reason (on the plan's first payment) and the plan's note.
  const staff = useMemo(() => {
    const payment = snapshot.payments.find((p) => p.id === paymentId);
    const ms = payment?.membershipId ? snapshot.memberships.find((m) => m.id === payment.membershipId) : undefined;
    const first = payment?.membershipId
      ? snapshot.payments.filter((p) => p.membershipId === payment.membershipId && !p.voided).sort((a, b) => (a.paidOn < b.paidOn ? -1 : a.paidOn > b.paidOn ? 1 : 0))[0]
      : undefined;
    const reason = first?.id === paymentId ? (ms?.discountReason ?? '').trim() || null : null;
    const note = withoutFriendMark(ms?.notes ?? '').trim() || null;
    return { reason, note };
  }, [snapshot, paymentId]);
  // Another desk cancelled it a moment ago: no paper until this screen shows the red one.
  const [gone, setGone] = useState(false);
  const hasStaff = Boolean(upiTo || staff.reason || staff.note);

  // The receipt as a WhatsApp message to the member (the print stays the record): never for a cancelled one, and only with
  // a number that can be written to. F484: `ReceiptSend` puts the private link in it when the gym server gives one.
  const send = useMemo(() => {
    const payment = snapshot.payments.find((p) => p.id === paymentId);
    const member = payment ? snapshot.members.find((m) => m.id === payment.memberId) : undefined;
    if (!payment || !member || payment.voided || !validateE164(member.phone)) return null;
    const memberPayments = snapshot.payments.filter((p) => p.memberId === member.id);
    // Launch audit 3 Nov 2026: what is still owed, so a part payment's receipt carries the UPI pay link. R-1186: the rest
    // of this plan and what is due now on their other plans, never the money for another plan that has not started.
    const stillDueP = receiptDueP(payment.membershipId, snapshot.memberships.filter((m) => m.memberId === member.id), memberPayments, today);
    // F455: the plan, its dates and what is still due on it, from the same rows the printed receipt reads.
    const extra = {
      membership: payment.membershipId ? (snapshot.memberships.find((m) => m.id === payment.membershipId) ?? null) : null,
      memberPayments,
    };
    const gym = messageGym(snapshot);
    return {
      paymentId: payment.id,
      memberId: member.id,
      membershipId: payment.membershipId,
      memberName: member.fullName,
      phone: member.phone,
      text: receiptMessage(payment, member.fullName, gym, stillDueP, extra),
      linkText: (link: ReceiptLink) => receiptLinkMessage(payment, member.fullName, gym, stillDueP, extra, link),
    };
  }, [snapshot, paymentId, today]);

  if (!doc) {
    return (
      <Card>
        <EmptyState
          title="Receipt not found"
          body="This receipt is not here any more. It may be from a gym you erased."
          action={<Button onClick={() => navigate('/money')}>Back to Money</Button>}
        />
      </Card>
    );
  }

  return (
    // One centred column the width of the paper, so Back and Print sit on the
    // receipt's own right edge instead of 400px away across empty page.
    <div style={{ maxWidth: 720, margin: '0 auto' }}>
      <div className="no-print">
        <PageHeader
          title={`Receipt ${doc.receiptNo}`}
          subtitle={`${doc.memberName} · ${doc.paidOnLabel}`}
          actions={
            <>
              <Button
                variant="ghost"
                onClick={() => (receiptBackTo(window.history.length) === 'back' ? window.history.back() : navigate('/money'))}
              >
                Back
              </Button>
            </>
          }
        />
        {unconfirmed && (
          <p role="note" style={{ margin: `0 0 ${space.lg}px`, fontFamily: font.body, fontSize: 14, color: color.warning }}>
            {t('Not confirmed yet: the internet dropped while this was saved. The receipt number can still change. Print or send the receipt after this line goes away.')}
          </p>
        )}
      </div>

      <ReceiptPaper doc={doc} logo={<GymLogo gymName={doc.gymName} size={48} testId="receipt-logo" borderColor={PAPER.rule} load={false} />} />

      <div className="no-print" style={{ display: 'grid', gap: space.md, marginTop: space.lg }}>
        {hasStaff && (
          <section data-testid="r995-staff-box" aria-label={t(STAFF_WORDS.title)} style={staffBox}>
            <div style={{ fontFamily: font.body, fontSize: 14, fontWeight: 700, color: color.ink }}>{t(STAFF_WORDS.title)}</div>
            {upiTo && (
              <div data-testid="r978-went-to" style={staffRow}>
                <span>{t(WENT_TO_WORDS.label)}</span> <span style={{ fontFamily: font.mono, color: color.ink }}>{upiTo}</span>
              </div>
            )}
            {staff.reason && (
              <div data-testid="r995-staff-reason" style={staffRow}>
                <span>{t(STAFF_WORDS.reason)}</span> <span style={{ color: color.ink }}>{staff.reason}</span>
              </div>
            )}
            {staff.note && (
              <div data-testid="r995-staff-note" style={staffRow}>
                <span>{t(STAFF_WORDS.note)}</span> <span style={{ color: color.ink }}>{staff.note}</span>
              </div>
            )}
          </section>
        )}
        <div style={{ display: 'flex', gap: space.sm, flexWrap: 'wrap' }}>
          {send && !offline && <ReceiptSend {...send} label={SEND_LABEL} look="main" onGone={setGone} />}
          {!gone && (
            <Button variant={send ? 'ghost' : 'primary'} disabled={unconfirmed} onClick={() => void printPaper()}>
              Print
            </Button>
          )}
          {send && offline && (
            <p data-testid="f484-offline-note" style={offlineNote}>
              {t(RECEIPT_SEND_WORDS.offline, { label: SEND_LABEL })}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

const SEND_LABEL = 'Send on WhatsApp';
const offlineNote: React.CSSProperties = { flexBasis: '100%', margin: 0, fontFamily: font.body, fontSize: 14, lineHeight: '20px', color: color.inkSecondary };

/** R-995 item 7: the staff box's words (11 Dec board). member-words */
const STAFF_WORDS = {
  title: 'Only your staff see this part',
  reason: 'Discount reason',
  note: 'Plan note',
} as const;

const staffBox: React.CSSProperties = {
  display: 'grid',
  gap: space.sm,
  padding: `${space.md}px ${space.lg}px`,
  borderRadius: 14,
  border: `1px dashed ${color.borderStrong}`,
  background: color.surfaceSunken,
};
const staffRow: React.CSSProperties = { display: 'flex', justifyContent: 'space-between', gap: space.md, fontFamily: font.body, fontSize: 14, color: color.inkSecondary, overflowWrap: 'anywhere' };

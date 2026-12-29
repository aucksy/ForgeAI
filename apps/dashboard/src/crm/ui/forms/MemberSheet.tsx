/**
 * R-978 (admin onboarding v2, slice 1; the owner approved prototype v2 on 10 Dec 2026: "Yes, all 3"): a membership
 * request sent from the MettleUp app or the gym's "Become a member" page opens the ONE member form
 * (MemberFormSheet with `oneForm`), titled "Membership request", with Decline on the left of the footer, away from
 * Approve.
 *  - Not paid (pays at the desk): Person, Plan and Payment as on Add member; the request's plan and start day picked.
 *  - Paid online: Plan and Payment are locked text (`PaidSummary`); Approve keeps the server's money path.
 *  - Decline always asks first (`DeclineFlow`): a reason and a note that only the team sees, a tick that money paid
 *    was given back, then "Tell them on WhatsApp" with the one kind standard line (never the reason or the note).
 */

import { useState } from 'react';

import { useAuth } from '../../auth/AuthProvider';
import { takerOf } from '../../auth/permissions';
import { t } from '../../lang/lang';
import { formatDay, type DateISO } from '../../logic/dates';
import { DECLINE_REASONS, DECLINE_WORDS, declineMessage, declinePatch, firstName, isAlreadyDone } from '../../logic/decline';
import { isRealMoney, joinSince, openJoinPays, paidWhileClosing, SOLD_SINCE_JOIN_ASK, soldSinceJoin } from '../../logic/joinPay';
import { formatINR } from '../../logic/money';
import { methodLabel } from '../../logic/payments';
import { ONE_FORM_WORDS } from '../../logic/oneForm';
import { memberPrefill, selfJoinOf, sellPlanFor, sellStartFor } from '../../logic/selfJoin';
import { cancelRequest, type JoinPay } from '../../pay/payApi';
import { whatsAppHref } from '../../shop/invite';
import { useCrm } from '../../store';
import type { Enquiry, EnquirySelfJoin, Member, Membership } from '../../types';
import { Button, CheckField, ChipToggle, ErrorBanner, Grid, Pill, Row, Sheet, TextField, color, font, space } from '../kit';
import { gradients } from '../../../theme';
import { MemberFormSheet, type OneFormOptions } from './MemberFormSheet';

/** The locked payment part's words (prototype v2 A1; "Paid online", G2 round 1). */
export const PAID_WORDS = {
  paidOnline: 'Paid online', // member-words
  alreadyPaid: 'Already paid online', // member-words
  received: 'Received now', // member-words
  paidBy: 'Paid by', // member-words
  check: 'Check that {amount} shows in your bank or UPI app, then approve.', // member-words
  saidCheck: 'They say they paid {amount} by UPI. Check that it shows in your bank or UPI app, then approve.', // member-words
  test: 'This online payment was a test, so no money came in. Press "Approve and make member" first, then take {amount} from them at the desk.', // member-words
  testBy: 'test payment', // member-words
} as const;

/**
 * Before a Decline, the request's open online payment link is closed (as Make member does), so nobody pays after
 * being declined. One paid a moment ago stops the decline: the desk checks it first.
 */
export async function closeJoinPays(key: string | null, enquiry: Pick<Enquiry, 'id' | 'name'>, pays: readonly JoinPay[]): Promise<void> {
  const open = key ? openJoinPays(enquiry.id, pays) : [];
  if (!key || open.length === 0) return;
  const closed = await Promise.all(open.map((p) => cancelRequest(key, p.id)));
  if (paidWhileClosing(closed)) throw new Error(t(DECLINE_WORDS.paidJustNow, { name: firstName(enquiry.name) }));
}

/** Decline, on the left of the request's footer, away from Approve. */
export function DeclineButton({ onClick, 'data-testid': testId = 'r978-decline' }: { onClick: () => void; 'data-testid'?: string }) {
  return (
    <Button variant="ghost" tone="danger" needsInternet onClick={onClick} data-testid={testId}>
      {t(DECLINE_WORDS.button)}
    </Button>
  );
}

/**
 * The decline check (prototype v2 F1 / X-Decline). Needs the internet. The reason and the note are saved on the
 * request for the team only; the store refuses when another desk approved or declined it meanwhile (onlyIfOpen).
 */
export function DeclineFlow({
  enquiry,
  money,
  beforeDecline,
  onKeep,
  onDone,
}: {
  enquiry: Enquiry;
  /** Money already paid for this request, which Decline does NOT give back (logic/decline.ts moneyToGiveBack). */
  money: { amountP: number } | null;
  /** Closes the request's open online payment link first (throws when it was just paid). */
  beforeDecline?: () => Promise<void>;
  onKeep: () => void;
  onDone: () => void;
}) {
  const { snapshot, updateEnquiry } = useCrm();
  const taker = takerOf(useAuth().session);
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [gaveBack, setGaveBack] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const name = firstName(enquiry.name);
  const message = declineMessage(snapshot.gym.name, selfJoinOf(enquiry)?.lang === 'hi' ? 'hi' : 'en');
  const amount = money ? formatINR(money.amountP) : '';

  if (done) {
    // R-995 item 5 (11 Dec board "declinedScreen"): a screen of its own, the WhatsApp message as the main button.
    const gave = money && gaveBack ? formatINR(money.amountP) : null;
    return (
      <Sheet title={t(DECLINE_WORDS.doneTitle, { name })} onClose={onDone}>
        <div role="status" data-testid="r978-declined-screen" style={{ display: 'grid', justifyItems: 'center', gap: space.sm, textAlign: 'center', padding: `${space.md}px 0` }}>
          <span aria-hidden style={{ width: 56, height: 56, borderRadius: 999, display: 'grid', placeItems: 'center', background: color.surfaceSunken, color: color.inkSecondary, fontSize: 26, fontWeight: 700 }}>
            ×
          </span>
          <h3 style={{ margin: 0, fontFamily: font.display, fontSize: 20, fontWeight: 700, color: color.ink, overflowWrap: 'anywhere' }}>{t(DECLINE_WORDS.doneTitle, { name })}</h3>
          {gave && (
            <span data-testid="r978-declined-gave-pill">
              <Pill tone="good">{t(DECLINE_WORDS.gaveBackPill, { amount: gave })}</Pill>
            </span>
          )}
        </div>
        <div style={{ fontFamily: font.body, fontSize: 12, color: color.inkSecondary, marginTop: space.md }}>{t(DECLINE_WORDS.seesOnly, { name })}</div>
        <blockquote data-testid="r978-decline-message" style={{ ...quote, marginTop: 5 }}>
          {message}
        </blockquote>
        <div style={{ display: 'grid', gap: space.sm, marginTop: space.lg }}>
          <a
            href={whatsAppHref(message, enquiry.phone)}
            target="_blank"
            rel="noreferrer"
            data-testid="r978-decline-whatsapp"
            onClick={onDone}
            style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 48, padding: '0 20px', borderRadius: 999, background: gradients.ember, color: '#1F0D05', fontFamily: font.body, fontWeight: 700, fontSize: 15, textDecoration: 'none' }}
          >
            {t(DECLINE_WORDS.whatsApp, { name })}
          </a>
          <Button variant="ghost" full onClick={onDone} data-testid="r978-decline-done">
            {t(DECLINE_WORDS.backToRequests)}
          </Button>
        </div>
      </Sheet>
    );
  }

  const decline = async () => {
    setBusy(true);
    setError(null);
    try {
      if (beforeDecline) await beforeDecline();
      await updateEnquiry(enquiry.id, declinePatch({ reason, note, at: Date.now(), byName: taker.name, gaveBackP: money && gaveBack ? money.amountP : null }));
      setDone(true);
    } catch (e) {
      console.warn('[ForgeErr] decline request', e);
      setError(isAlreadyDone(e) ? t(DECLINE_WORDS.already) : e instanceof Error ? e.message : t('Could not save that.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      title={t(DECLINE_WORDS.title, { name })}
      onClose={onKeep}
      footer={
        <>
          <Button variant="ghost" onClick={onKeep} data-testid="r978-decline-keep">
            {t(DECLINE_WORDS.keep)}
          </Button>
          <Button tone="danger" needsInternet disabled={busy || (money !== null && !gaveBack)} onClick={decline} data-testid="r978-decline-confirm">
            {busy ? t('Saving…') : t(DECLINE_WORDS.decline)}
          </Button>
        </>
      }
    >
      {error && <ErrorBanner>{error}</ErrorBanner>}
      {/* R-995 item 4 (11 Dec board): the line, Reason, the note, then the money tick last. */}
      <p style={{ margin: 0, fontFamily: font.body, fontSize: 14, color: color.inkSecondary, overflowWrap: 'anywhere' }}>{t(DECLINE_WORDS.body, { name })}</p>
      <div style={{ marginTop: space.md }}>
        <div style={{ fontFamily: font.body, fontSize: 12, color: color.inkSecondary, marginBottom: 5 }}>{t(DECLINE_WORDS.reason)}</div>
        <ChipToggle
          label={t(DECLINE_WORDS.reason)}
          wrap
          value={reason}
          onChange={(v) => setReason(v === reason ? '' : v)}
          options={DECLINE_REASONS.map((r) => ({ value: r, label: t(r) }))}
        />
      </div>
      <TextField label={t(DECLINE_WORDS.note)} value={note} onChange={setNote} multiline placeholder={t(DECLINE_WORDS.notePlaceholder)} />
      {money && (
        <div role="alert" style={{ marginTop: space.md, padding: `${space.md}px ${space.lg}px`, borderRadius: 14, border: `1px solid ${color.warning}`, fontFamily: font.body, fontSize: 14, color: color.ink }}>
          <div style={{ overflowWrap: 'anywhere' }}>{t(DECLINE_WORDS.money, { name, amount })}</div>
          <CheckField checked={gaveBack} onChange={setGaveBack}>
            {t(DECLINE_WORDS.tick, { amount, name })}
          </CheckField>
        </div>
      )}
    </Sheet>
  );
}

/** Paid online: Plan and Payment as locked text (the plan and price they paid; only the person can be edited). */
export function PaidSummary({ join, pay }: { join: EnquirySelfJoin; pay: JoinPay }) {
  const paidP = pay.status === 'paid' ? pay.paidP || pay.amountP : join.totalP;
  const real = isRealMoney(pay);
  const dueP = Math.max(0, join.totalP - (real ? paidP : 0));
  // Money that really came in is said as paid; a test payment or "they say they paid" never is (R-1189 pictures).
  const came = real && pay.status === 'paid';
  const by = methodLabel(pay.method ?? 'upi');
  const label: React.CSSProperties = { fontFamily: font.body, fontSize: 12, color: color.inkSecondary, marginBottom: 5 };
  const value: React.CSSProperties = { minHeight: 44, display: 'flex', alignItems: 'center', fontFamily: font.mono, fontSize: 15, color: color.ink };
  const title: React.CSSProperties = { margin: `${space.lg}px 0 0`, fontFamily: font.body, fontSize: 16, fontWeight: 700, color: color.ink };
  return (
    <div data-testid="r978-paid-summary">
      <section aria-label={t('Plan')}>
        <h3 style={title}>{t('Plan')}</h3>
        <Grid min={180}>
          <div style={{ marginTop: space.md }}>
            <div style={label}>{t('Plan')}</div>
            <div style={value}>{`${join.planName} — ${formatINR(join.priceP)}`}</div>
          </div>
          <div style={{ marginTop: space.md }}>
            <div style={label}>{t('Starts on')}</div>
            <div style={value}>{formatDay(join.startsOn)}</div>
          </div>
        </Grid>
      </section>
      <section aria-label={t('Payment')}>
        <h3 style={title}>{t('Payment')}</h3>
        <Grid min={180}>
          <div style={{ marginTop: space.md }}>
            <div style={label}>{t('Plan price')}</div>
            <div style={value}>{formatINR(join.priceP)}</div>
            <div style={{ fontFamily: font.body, fontSize: 12, color: color.inkMuted }}>
              {join.joiningFeeP > 0 ? t('+ {fee} joining fee', { fee: formatINR(join.joiningFeeP) }) : t('No joining fee')}
            </div>
          </div>
          <div style={{ marginTop: space.md }}>
            <div style={label}>{t('Discount (optional)')}</div>
            <div style={value}>{formatINR(0)}</div>
            {came ? <div style={{ fontFamily: font.body, fontSize: 12, color: color.inkMuted }}>{t(PAID_WORDS.alreadyPaid)}</div> : null}
          </div>
          <div style={{ marginTop: space.md }}>
            <div style={label}>{t(came && dueP === 0 ? PAID_WORDS.paidOnline : 'Total to pay')}</div>
            <div style={{ ...value, fontSize: 22, fontWeight: 700 }}>{formatINR(came && dueP === 0 ? paidP : join.totalP)}</div>
          </div>
        </Grid>
        <Grid min={180}>
          <div style={{ marginTop: space.md }}>
            <div style={label}>{t(PAID_WORDS.received)}</div>
            <div style={value}>{formatINR(real ? paidP : 0)}</div>
          </div>
          <div style={{ marginTop: space.md }}>
            <div style={label}>{t(PAID_WORDS.paidBy)}</div>
            <div style={{ ...value, fontFamily: font.body }}>{came ? `${by}, ${t(PAID_WORDS.paidOnline).toLowerCase()}` : real ? by : `${by}, ${t(PAID_WORDS.testBy)}`}</div>
          </div>
        </Grid>
        <p style={{ margin: `${space.md}px 0 0`, fontFamily: font.body, fontSize: 13, color: color.ink, overflowWrap: 'anywhere' }}>
          {real ? t(came ? PAID_WORDS.check : PAID_WORDS.saidCheck, { amount: formatINR(paidP) }) : t(PAID_WORDS.test, { amount: formatINR(dueP) })}
        </p>
        <Row>
          {dueP > 0 ? (
            <>
              <span style={{ fontFamily: font.body, fontSize: 13, color: color.warning, fontWeight: 700, flex: 1 }}>{t('Still due')}</span>
              <span style={{ fontFamily: font.mono, fontSize: 16, fontWeight: 700, color: color.warning }}>{formatINR(dueP)}</span>
            </>
          ) : (
            <>
              <span style={{ fontFamily: font.body, fontSize: 13, color: color.goodText, fontWeight: 700, flex: 1 }}>{t('Paid in full')}</span>
              <span style={{ fontFamily: font.mono, fontSize: 14, fontWeight: 700, color: color.goodText }}>{t('Nothing due')}</span>
            </>
          )}
        </Row>
      </section>
    </div>
  );
}

/**
 * R-1182 (design D8): the desk may have added this person and sold them a plan by hand after they joined online
 * (`since`). Then the desk is asked before one more plan is sold. False: Cancel was tapped, so nothing may be saved.
 */
export function sellAlsoAfterDesk(o: { member: Member | null | undefined; since: number; memberships: readonly Membership[]; today: DateISO; ownRequestId: string | null }): boolean {
  const sold = o.member ? soldSinceJoin(o.member.id, o.since, o.memberships, o.today, o.ownRequestId) : null;
  if (!o.member || !sold) return true;
  return window.confirm(t(SOLD_SINCE_JOIN_ASK, { name: o.member.fullName, plan: sold.planName, day: formatDay(sold.endsOn) }));
}

/**
 * A membership request (app or web page) in the one member form, with Decline. `locked`: paid online (Approve
 * keeps the server's money path). Not paid: the person, the plan they picked and the payment are saved together.
 */
export function RequestSheet({
  enquiry,
  money,
  beforeDecline,
  locked,
  unchecked,
  onClose,
  onSaved,
  onDeclined,
}: {
  enquiry: Enquiry;
  /** `said`: they only say that they paid. */
  money: { amountP: number; said?: boolean } | null;
  beforeDecline?: () => Promise<void>;
  locked?: OneFormOptions['locked'];
  /** R-1360: they may have paid online (pay/useJoinMoneyCheck.tsx): no "not paid yet" here, and this is called after the save. */
  unchecked?: () => void;
  onClose: () => void;
  onSaved: (member: Member) => void;
  onDeclined?: () => void;
}) {
  const { snapshot, today, updateEnquiry } = useCrm();
  const [declining, setDeclining] = useState(false);
  const join = selfJoinOf(enquiry);
  const name = firstName(enquiry.name);
  if (declining) {
    return (
      <DeclineFlow
        enquiry={enquiry}
        money={money}
        beforeDecline={beforeDecline}
        onKeep={() => setDeclining(false)}
        onDone={() => {
          onDeclined?.();
          onClose();
        }}
      />
    );
  }
  // "paid online" only for real money that came in: not in test mode, and not when they only say that they paid.
  const intro = locked
    ? t(money && !money.said ? ONE_FORM_WORDS.requestPaid : ONE_FORM_WORDS.requestIntro, { name })
    : join?.paid || unchecked
      ? t(ONE_FORM_WORDS.requestIntro, { name })
      : t(ONE_FORM_WORDS.requestNotPaid, { name });
  return (
    <MemberFormSheet
      initial={memberPrefill(enquiry)}
      // F453: the photo she added on the join page (if any) starts as the member photo on the name step.
      enquiryId={enquiry.id}
      oneForm={{
        mode: 'request',
        intro,
        planId: sellPlanFor(join, snapshot.plans),
        startsOn: sellStartFor(join, today),
        phoneChecked: join?.phoneChecked === true,
        locked,
        footerLeft: <DeclineButton onClick={() => setDeclining(true)} data-testid="r978-decline" />,
        closeWords: 'Not now',
        // Two desks on one request: refused before anything is saved when another desk already handled it.
        // R-1182: first the question when the desk sold them a plan by hand already (paid online: asked at Approve).
        beforeSave: async ({ linked, sale }) => {
          const go = !sale || sellAlsoAfterDesk({ member: linked, since: joinSince(null, enquiry.createdAt), memberships: snapshot.memberships, today, ownRequestId: sale.requestId ?? null });
          if (!go) throw new Error(t('Nothing was saved.'));
          await updateEnquiry(enquiry.id, { onlyIfOpen: true });
        },
      }}
      onClose={onClose}
      onSaved={(member) => {
        unchecked?.();
        onSaved(member);
      }}
    />
  );
}

const quote: React.CSSProperties = {
  margin: `${space.md}px 0 0`,
  padding: `${space.md}px ${space.lg}px`,
  borderRadius: 14,
  border: `1px solid ${color.border}`,
  background: color.surfaceSunken,
  fontFamily: font.body,
  fontSize: 14,
  lineHeight: '21px',
  color: color.ink,
  overflowWrap: 'anywhere',
};

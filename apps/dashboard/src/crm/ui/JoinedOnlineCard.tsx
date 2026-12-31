/**
 * "Joined online" on Today (R-513 Join online): people who filled the gym's "Become a member" page on their own phone
 * (app.mettleup.fit/m/<code>). Each row: the name, the plan and start day they picked, and how they pay.
 *  - Paid on the page (R-528): "Paid online" and one "Approve" tap: the member, their plan and the receipt are made
 *    together (logic/joinPay.ts). A plain UPI payment nobody confirms says "Check your bank before approving".
 *  - Not paid (pay at the desk, or an online try that failed or was left half way): "Make member", as before: the
 *    usual Add member form filled in, then Sell membership on that plan (nothing collected until they pay).
 *  - F210 free trial (supabase 0088): "Free trial, 3 days · 20 Nov to 22 Nov" and "Let them in until 22 Nov · Nothing
 *    paid" (after the last day: "Trial ended on 22 Nov · Not a member yet"). They are not members, so the desk lets them
 *    in; "Make member" as for any request, and the desk picks the plan in Sell membership.
 * F592: a row with "Make member" also has "Call later" (the row is away until that day; logic/selfJoin.ts waitsOnToday) and
 * "Decline" (the same question as in Enquiries).
 * Hidden when nobody is waiting. Owner and desk (both may add members and sell plans). Rules: logic/selfJoin.ts,
 * logic/joinPay.ts. The join page's payments are asked every 2 minutes while Today is in view and a row is waiting.
 */

import { oneOrMany } from '../logic/plural';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { usePanelRefresh } from './usePanelRefresh';

import { useAuth } from '../auth/AuthProvider';
import { useJoinPayHeld, useJoinPayOn } from '../gympage/pagesOpen';
import { takerOf } from '../auth/permissions';
import { t } from '../lang/lang';
import { formatDay, formatDayShort } from '../logic/dates';
import { ENQUIRY_PAY_WORDS, approveQuestion, approveSale, canApprove, isRealMoney, joinMoneyKnown, joinPayFor, joinSince, rowKnown, type JoinPayState } from '../logic/joinPay';
import { findDuplicatePhone, formatPhone } from '../logic/members';
import { formatINR } from '../logic/money';
import { onListAlready, selfJoinOf, trialState, waitingOnlineJoins, waitsOnToday, type OnlineJoin } from '../logic/selfJoin';
import { startRenewLooks } from '../logic/renewLooks';
import { checkBeforeApprove, claimReceipt, joinPays, markRecorded, type JoinPay } from '../pay/payApi';
import { payStateKnown, useDeskPay } from '../pay/useDeskPay';
import { useJoinMoneyCheck, type Unchecked } from '../pay/useJoinMoneyCheck';
import { useCrm } from '../store';
import type { Enquiry, EnquirySelfJoin, Member, MemberDraft } from '../types';
import { journeySale, saveMemberJourney, type JourneyResult } from '../logic/memberJourney';
import { Button, Card, ErrorBanner, Row, SectionTitle, UndoBar, color, font, space } from './kit';
import { navigate } from './router';
import { joinOpenStep } from '../logic/openRequest';
import { HANDS } from './landOn';
import { useOffline } from './offlineContext';
import { formIsOpen, type JoinToOpen } from './openRequest';
import { closeJoinPays, DeclineFlow, PaidSummary, RequestSheet, sellAlsoAfterDesk } from './forms/MemberSheet';
import { FollowUpSheet, MakeMemberFlow } from './screens/Enquiries';
import { DECLINE_WORDS, firstName, isAlreadyDone, moneyToGiveBack } from '../logic/decline';

const EVERY_MS = 2 * 60_000;
/** R-1124: after this long a form no longer opens by itself. */
const OPEN_MS = 8_000;
/** F592: "Undo" after "Call later" stays this long, as on Enquiries. */
const UNDO_MS = 8_000;

/**
 * The row's money line. Payment sweep (R-542): a paid row says what was REALLY paid (the server's paid amount), never
 * the plan's total in its place; a test-mode payment says plainly that no money came in.
 * R-1360: `known`: while nobody knows if they paid online, it never says "Not paid".
 */
export function payLine(total: number, s: JoinPayState, known: 'known' | 'checking' | 'unknown' = 'known'): { text: string; tone: 'good' | 'warn' | 'quiet' } {
  const amount = formatINR(total);
  if (s.kind === 'paid') {
    const paid = formatINR(s.pay.paidP || s.pay.amountP);
    if (!isRealMoney(s.pay)) return { text: t('{total} paid in test mode · No real money came in · Collect it at the desk', { total: paid }), tone: 'warn' };
    if ((s.pay.paidP || s.pay.amountP) !== total) return { text: t('{paid} paid online, but the plan is {total} · Check before approving', { paid, total: amount }), tone: 'warn' };
    return { text: t('{total} paid online', { total: paid }), tone: 'good' };
  }
  if (s.kind === 'said') return { text: t('{total} paid by UPI, they say · Check your bank before approving', { total: amount }), tone: 'warn' };
  if (known !== 'known') return { text: t(ENQUIRY_PAY_WORDS[known], { total: amount }), tone: known === 'checking' ? 'quiet' : 'warn' };
  if (s.kind === 'failed') return { text: t('{total} · The online payment did not go through · Not paid', { total: amount }), tone: 'warn' };
  if (s.kind === 'started') return { text: t('{total} · Started paying online, did not finish · Not paid', { total: amount }), tone: 'warn' };
  return { text: t('{total} to pay at the desk · Not paid yet', { total: amount }), tone: 'warn' };
}

/** F210: the row's plan line for a free trial: its length and days. */
export function trialDays(startsOn: string, trial: { days: number; endsOn: string }): string {
  if (trial.days === 1) return t('Free trial, 1 day · {from}', { from: formatDay(startsOn) });
  const from = formatDayShort(startsOn);
  const to = formatDay(trial.endsOn);
  return oneOrMany(trial.days, t('Free trial, 1 day · {from} to {to}', { from, to }), t('Free trial, {n} days · {from} to {to}', { n: trial.days, from, to }));
}

/** F210: the row's second line for a free trial: until when the desk lets them in, or that it has ended. */
export function trialLine(s: NonNullable<ReturnType<typeof trialState>>): { text: string; tone: 'good' | 'warn' } {
  if (s.kind === 'ended') return { text: t('Trial ended on {date} · Not a member yet', { date: formatDay(s.trial.endsOn) }), tone: 'warn' };
  return { text: t('Let them in until {date} · Nothing paid', { date: formatDay(s.trial.endsOn) }), tone: 'good' };
}

/** The question Approve asks first (approveQuestion). */
export function approveWords(ask: NonNullable<ReturnType<typeof approveQuestion>>, name: string): string {
  if (ask.kind === 'bank') return t('Can you see {amount} from {name} in your bank or UPI app? Approve saves it as paid.', { amount: formatINR(ask.askedP), name });
  if (ask.kind === 'more') {
    return t('{name} paid {paid}. The plan is {total}. Approve saves {total} as paid. The other {extra} is not on the receipt: it can be the fee of the payment company.', {
      name,
      paid: formatINR(ask.paidP),
      total: formatINR(ask.askedP),
      extra: formatINR(ask.paidP - ask.askedP),
    });
  }
  return t('{name} paid {paid}, but the plan is {total}. Approve saves {paid} as paid; the rest stays due.', { name, paid: formatINR(ask.paidP), total: formatINR(ask.askedP) });
}

/**
 * `open`: the request a tap on its alert opened (RequestLander.tsx); its form opens as if its button were tapped.
 * `show` (F592): the request an alert asks for: its row is drawn whatever its day is, before the page goes to it.
 */
export function JoinedOnlineCard({ open = null, show = null }: { open?: JoinToOpen | null; show?: JoinToOpen | null } = {}) {
  const crm = useCrm();
  const { snapshot } = crm;
  const session = useAuth().session;
  const { state, key } = useDeskPay();
  /** Every open request, also one that was moved to a later day: its payment is still read, and its alert still opens it. */
  const all = useMemo(() => waitingOnlineJoins(snapshot.enquiries), [snapshot.enquiries]);
  // Kept while the flow runs: the row itself goes away as soon as the member is saved.
  const [making, setMaking] = useState<Enquiry | null>(null);
  const [unchecked, setUnchecked] = useState<Unchecked>(undefined);
  // R-978: a paid request opens the one member form with Plan and Payment locked (Approve keeps the money path).
  const [paidRequest, setPaidRequest] = useState<{ row: OnlineJoin; s: JoinPayState } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pays, setPays] = useState<JoinPay[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  // F592: were the join payments read? Until then nobody knows who paid.
  const [paysRead, setPaysRead] = useState<{ key: string; ok: boolean } | null>(null);
  // R-1360: the gym whose newest reading failed. `paysRead` stays "ok" then, because it also brings "Call later" people back.
  const [failedFor, setFailedFor] = useState<string | null>(null);
  const [later, setLater] = useState<Enquiry | null>(null);
  const [declining, setDeclining] = useState<OnlineJoin | null>(null);
  const [moved, setMoved] = useState<{ enquiry: Enquiry; to: string | null } | null>(null); // `to` null: the request was closed (R-1369)
  // A request that an alert asks for shows whatever its day is, until the desk moves it to a later day here.
  const [sentAway, setSentAway] = useState<JoinToOpen | null>(null);
  // The payments could not be read: a request with a later day shows too, because it may be paid.
  const payOk = paysRead !== null && paysRead.key === key && paysRead.ok;
  const unread = key !== null && !payOk && state !== null && (state.on ? paysRead?.key === key : !payStateKnown(state));
  const rows = useMemo(
    () => all.filter((r) => unread || (r.enquiry.id === show?.id && show !== sentAway) || waitsOnToday(r, crm.today, canApprove(joinPayFor(r.enquiry.id, pays)))),
    [all, unread, show, sentAway, crm.today, pays],
  );
  const payOn = state?.on === true && Boolean(key);
  // R-555: while join payments are held (the Worker's JOIN_PAY off) nobody can pay on the join page, so the card does
  // not talk about approving online payments. One already paid (made while it was on) still says it, with Approve.
  const joinPay = useJoinPayOn();
  const held = useJoinPayHeld();
  // No online payments here for sure. While join payments are live our server has its tables, so "not ready" is a fault of a
  // moment there, and says nothing about this gym (R-1360).
  const off = key === null || (state !== null && !state.on && payStateKnown(state) && (held || state.why !== 'NOT_READY'));
  const known = joinMoneyKnown({ held, off, read: payOk, lastFailed: key !== null && failedFor === key });
  const anyPaid = pays.some((p) => p.status === 'paid');
  // F210: rows are trials only when the gym server has 0088 and the owner switched trials on.
  const anyTrial = rows.some((r) => r.join.trial);

  const load = useCallback(async (enquiryId?: string): Promise<JoinPay[] | null> => {
    if (!key) return null;
    try {
      const got = await joinPays(key, enquiryId);
      setPays(got);
      setPaysRead({ key, ok: true });
      setFailedFor(null);
      return got;
    } catch (e) {
      setFailedFor(key);
      setPaysRead((r) => (r?.key === key && r.ok ? r : { key, ok: false }));
      // An older server (no /api/pay/joins) or no internet: the rows show "pay at the desk", as before.
      console.warn('[join-pay] payments on the join page not read; trying again later', e instanceof Error ? e.message : e);
      return null;
    }
  }, [key]);

  // R-1124: open the form of the request the desk tapped in the bell. Opening saves nothing and closes no payment, so
  // this never goes through makeMember below (which first closes an open online payment): joinOpenStep says when only
  // the desk's own tap may go on. The desk's own touch, key or scroll, or another form, stops it.
  const { offline } = useOffline();
  const pay: 'on' | 'off' | 'unknown' = payOn ? 'on' : !state || (state.on === false && (state.why === 'OFFLINE' || state.why === 'FAILED')) || !key ? 'unknown' : off ? 'off' : 'unknown';
  const heard = { rows, pay, offline, load, today: crm.today, members: crm.snapshot.members, memberships: crm.snapshot.memberships };
  const live = useRef(heard);
  live.current = heard;
  useEffect(() => {
    if (!open) return undefined;
    let on = true;
    const stop = () => {
      on = false;
      window.clearTimeout(timer);
      for (const e of HANDS) window.removeEventListener(e, stop, true);
    };
    const timer = window.setTimeout(stop, OPEN_MS);
    for (const e of HANDS) window.addEventListener(e, stop, { capture: true, passive: true });
    void (async () => {
      while (on && live.current.pay === 'unknown' && !live.current.offline) await new Promise((r) => window.setTimeout(r, 100));
      const fresh = on && live.current.pay === 'on' ? await live.current.load(open.id) : null;
      if (!on || formIsOpen()) return stop();
      stop();
      const now = live.current;
      const row = now.rows.find((r) => r.enquiry.id === open.id);
      if (!row) return undefined;
      const step = joinOpenStep({
        enquiryId: open.id,
        trial: trialState(row.join, now.today)?.kind ?? null,
        paid: row.join.paid,
        pay: now.pay,
        pays: fresh,
        offline: now.offline,
        listed: Boolean(onListAlready(row.enquiry, now.members, now.memberships, now.today)?.plan),
      });
      setError(null);
      if (step === 'approve' && fresh) setPaidRequest({ row, s: joinPayFor(open.id, fresh) });
      if (step === 'make') {
        setUnchecked(undefined);
        setMaking(row.enquiry);
      }
      return undefined;
    })();
    return stop;
  }, [open]);

  // R-1264: again and again only while people can pay on the join page, or a payment of one is still open; else until one
  // answer came. The owner's own switch does not count: makeMember trusts this list, and an older payment can still come in.
  // R-1360: while join payments are live also when the gym's payment state could not be read.
  const askAgain = joinPay || pays.some((p) => p.status === 'open');
  const reads = payOn || (!held && !off && state !== null);
  useEffect(() => {
    if (!reads || all.length === 0) return;
    return startRenewLooks(async () => (await load()) !== null, askAgain, EVERY_MS);
  }, [reads, all.length, load, askAgain]);
  // R-561: the top bar's Refresh reads the join payments again too.
  usePanelRefresh(async () => {
    await load();
  }, reads && all.length > 0);

  useEffect(() => {
    if (!moved) return undefined;
    const timer = window.setTimeout(() => setMoved(null), UNDO_MS);
    return () => window.clearTimeout(timer);
  }, [moved]);
  /** This gym may take online payments: the server says so, or it did not answer. */
  const mayPay = !off;
  /** The money that came in for a request. On the page itself (`join.paid`), or a payment as it was read last. */
  const moneyOf = ({ enquiry, join }: OnlineJoin, list: readonly JoinPay[]) => moneyToGiveBack(join, join.paid || join.trial ? { kind: 'desk' } : joinPayFor(enquiry.id, list));
  /** The online payments, read now; the row's buttons wait. Null: they could not be read. */
  const readPays = async (id: string) => {
    setBusy(id);
    try {
      return await load(id);
    } finally {
      setBusy(null);
    }
  };
  /**
   * "Call later" and "Decline" start only when it is known who paid: a person who paid must not leave the page as "not
   * paid". `fresh`: read again now (a Decline), because the last reading can be 2 minutes old.
   */
  const whenPaysKnown = async ({ enquiry, join }: OnlineJoin, fresh: boolean, go: () => void) => {
    setError(null);
    let known: readonly JoinPay[] = pays;
    if (mayPay && (fresh || !payOk)) {
      const got = await readPays(enquiry.id);
      if (!got) {
        setError(t('Could not check their online payment. Check your internet and try again.'));
        return;
      }
      known = got;
    }
    if (!join.paid && !join.trial && canApprove(joinPayFor(enquiry.id, known))) return; // they paid: the row shows "Approve" now
    go();
  };
  /** R-1415: the payments were read first, and the desk may have opened another form by then: that form is not covered. */
  const openIfFree = (show: () => void) => {
    if (!formIsOpen()) show();
  };
  /** At "Yes, decline": read once more, so money that came in while the box was open is never declined unseen. */
  const beforeDecline = async (row: OnlineJoin, shown: boolean, paidWords: string = DECLINE_WORDS.paidJustNow) => {
    if (!mayPay) return;
    const got = await load(row.enquiry.id);
    if (!got) throw new Error(t('Could not check their online payment. Check your internet and try again.'));
    if (!shown && moneyOf(row, got)) throw new Error(t(paidWords, { name: firstName(row.enquiry.name) }));
    await closeJoinPays(key, row.enquiry, got);
  };
  /**
   * R-1369 (D-10): the desk added this person and their plan another way. After one question (families share a number) the
   * request closes: no member, plan or receipt is made. Its open payment link is closed first; money that came in stops it.
   */
  const closeRequest = async (row: OnlineJoin, member: Member) => {
    if (!window.confirm(t('Is {name} the same person as {member} on your list? Then tap OK. The request closes. No plan and no payment is added.', { name: row.enquiry.name, member: member.fullName }))) return;
    setBusy(row.enquiry.id);
    setError(null);
    try {
      await beforeDecline(row, false, '{name} has just paid online. Tap Approve instead.');
      await crm.updateEnquiry(row.enquiry.id, { status: 'joined', memberId: member.id, onlyIfOpen: true });
      setMoved({ enquiry: row.enquiry, to: null });
    } catch (e) {
      setError(isAlreadyDone(e) ? t(DECLINE_WORDS.already) : e instanceof Error ? e.message : t('Could not save. Check your internet and try again.'));
    } finally {
      setBusy(null);
    }
  };
  const undoLater = async (m: { enquiry: Enquiry; to: string | null }) => {
    setMoved(null);
    if (show?.id === m.enquiry.id) setSentAway(null);
    setError(null);
    const was = m.enquiry.followUpOn;
    try {
      if (m.to === null) await crm.updateEnquiry(m.enquiry.id, { status: 'open', memberId: null });
      else await crm.updateEnquiry(m.enquiry.id, { followUpOn: was && was > crm.today ? was : crm.today, onlyIfOpen: true });
    } catch (e) {
      setError(isAlreadyDone(e) ? t(DECLINE_WORDS.already) : e instanceof Error ? e.message : t('Could not save. Check your internet and try again.'));
    }
  };

  /**
   * R-978: Approve in the one member form (the person may be edited; Plan and Payment are locked). Errors go back to
   * the form, which shows them. `linked`: the member the desk said is the same person.
   */
  const approve = async ({ enquiry, join }: OnlineJoin, s: JoinPayState, person: MemberDraft, linked: Member | null): Promise<JourneyResult> => {
    if (!key || !canApprove(s)) throw new Error(t('Could not approve. Check your internet and try again.'));
    // Payment sweep (R-542): a UPI payment nobody confirmed, or a payment that is not the plan's amount, is asked first.
    const ask = approveQuestion(s, join.totalP);
    if (ask && !window.confirm(approveWords(ask, enquiry.name))) throw new Error(t('Nothing was saved.'));
    // R-1182: the desk added them and sold a plan by hand after they joined: asked before one more plan is sold.
    const member = linked ?? findDuplicatePhone(snapshot.members, person.phone);
    if (!sellAlsoAfterDesk({ member, since: joinSince(s.pay.createdAt, enquiry.createdAt), memberships: snapshot.memberships, today: crm.today, ownRequestId: `pay-${s.pay.id}` })) {
      throw new Error(t('Nothing was saved.'));
    }
    setError(null);
    try {
      return await approveJoin(crm, key, takerOf(session), enquiry, s.pay, join, person, linked);
    } catch (e) {
      console.warn('[join-pay] approve failed', e instanceof Error ? e.message : e);
      throw new Error(approveProblem(e));
    } finally {
      void load();
    }
  };

  // Review round 2 (R-542): before Make member, the join page's open payment is closed (the server asks the company
  // first and cancels the link there too), so nobody pays online after paying at the desk. Paid a moment ago: Approve.
  // R-1360: the payments are read first, and when nobody could check, one sheet asks.
  const money = useJoinMoneyCheck({ place: 'today', key: off ? null : key, held, pays, load, tell: setError, leave: () => setMaking(null) });
  const makeMember = ({ enquiry, join }: OnlineJoin) => {
    const go = (next: Unchecked) => {
      setUnchecked(() => next);
      setMaking(enquiry);
    };
    if (!join.trial && !join.paid) return money.tap(enquiry, go);
    setError(null);
    return go(undefined);
  };
  const waits = busy ?? money.busyId;

  if (rows.length === 0 && !making && !paidRequest && !error && !later && !declining && !moved && !money.sheet) return null;
  const ap = paidRequest && canApprove(paidRequest.s) ? { row: paidRequest.row, s: paidRequest.s } : null;
  const makingJoin = making ? selfJoinOf(making) : null;

  return (
    <>
      {rows.length > 0 || error ? (
        <Card pad={space.lg} style={{ marginBottom: space.md }}>
          <SectionTitle>{t('Joined online')}</SectionTitle>
          <p style={{ margin: `0 0 ${space.md}px`, fontFamily: font.body, fontSize: 13, color: color.inkSecondary, overflowWrap: 'anywhere' }}>
            {joinPay || anyPaid
              ? t('They filled your "Become a member" page. Approve the ones who paid online. Make the others members when they come in and pay.')
              : t('They filled your "Become a member" page. Make them members when they come in and pay.')}
            {anyTrial ? ` ${t('People on a free trial may visit until the day shown. Make them members when they join.')}` : null}
          </p>
          {error ? <ErrorBanner>{error}</ErrorBanner> : null}
          <div style={{ display: 'flex', flexDirection: 'column', gap: space.md }}>
            {rows.map((row) => {
              const { enquiry, join } = row;
              // F210: a free trial is never paid for online, so it never has Approve.
              const trial = trialState(join, crm.today);
              const s = join.paid || trial ? ({ kind: 'desk' } as JoinPayState) : joinPayFor(enquiry.id, pays);
              const line = trial
                ? trialLine(trial)
                : join.paid
                  ? { text: t('{total} paid', { total: formatINR(join.totalP) }), tone: 'good' as const }
                  : payLine(join.totalP, s, rowKnown(known, pays, enquiry.id));
              const one = canApprove(s);
              // R-1369: said on every row; "Close the request" only when they have a plan and no money came in for the request.
              const listed = onListAlready(enquiry, snapshot.members, snapshot.memberships, crm.today);
              const closable = !one && !join.paid && listed?.plan ? listed.member : null;
              return (
                <div key={enquiry.id} data-testid="join-row" data-request-row={enquiry.id} tabIndex={-1}>
                <Row gap={space.md}>
                  <div style={{ flex: 1, minWidth: 200 }}>
                    <div style={{ fontFamily: font.body, fontSize: 14, fontWeight: 600, color: color.ink, overflowWrap: 'anywhere' }}>{enquiry.name}</div>
                    <div style={{ fontFamily: font.mono, fontSize: 12, color: color.inkSecondary }}>{formatPhone(enquiry.phone)}</div>
                    <div style={{ fontFamily: font.body, fontSize: 13, color: color.ink, overflowWrap: 'anywhere' }}>
                      {trial ? trialDays(join.startsOn, trial.trial) : t('{plan} · starts {date}', { plan: join.planName, date: formatDay(join.startsOn) })}
                    </div>
                    <div style={{ fontFamily: font.body, fontSize: 13, fontWeight: 600, color: line.tone === 'good' ? color.goodText : line.tone === 'quiet' ? color.inkSecondary : color.warning, overflowWrap: 'anywhere' }}>
                      {line.text}
                    </div>
                    {listed ? (
                      <div data-testid="join-on-list" style={{ fontFamily: font.body, fontSize: 13, color: color.ink, overflowWrap: 'anywhere' }}>
                        {listed.plan
                          ? t(listed.named ? 'Already on your list: {name}. {plan} until {day}.' : 'This number is on your list: {name}. {plan} until {day}.', {
                              name: listed.member.fullName,
                              plan: listed.plan.planName,
                              day: formatDay(listed.plan.endsOn),
                            })
                          : t(listed.named ? 'Already on your list: {name}. No plan now.' : 'This number is on your list: {name}. No plan now.', { name: listed.member.fullName })}
                      </div>
                    ) : null}
                    {s.kind === 'paid' ? (
                      <div style={{ fontFamily: font.body, fontSize: 12, color: color.inkMuted }}>
                        {isRealMoney(s.pay) ? t('Approve makes them a member, with their plan and receipt.') : t('Approve makes them a member with their plan. Nothing is saved as paid.')}
                      </div>
                    ) : null}
                  </div>
                  {one ? (
                    <Button
                      needsInternet
                      disabled={waits !== null}
                      onClick={() => {
                        setError(null);
                        setPaidRequest({ row, s });
                      }}
                      data-testid="join-approve"
                      ariaLabel={t('Approve {name}', { name: enquiry.name })}
                    >
                      {t('Approve')}
                    </Button>
                  ) : (
                    <Button
                      // They are a member with a plan already: "Close the request" is then the step to take.
                      variant={closable ? 'ghost' : 'primary'}
                      needsInternet
                      disabled={waits !== null}
                      onClick={() => makeMember(row)}
                      data-testid="join-make-member"
                      ariaLabel={t('Make {name} a member', { name: enquiry.name })}
                    >
                      {waits === enquiry.id ? t('Checking…') : t('Make member')}
                    </Button>
                  )}
                </Row>
                {/* F592: a person who never came, or said no. A trial that still runs has only "let them in". */}
                {!one && (closable || !trial || trial.kind === 'ended') ? (
                  <div style={{ marginTop: space.sm }}>
                  <Row gap={space.sm}>
                    {closable ? (
                      <Button
                        needsInternet
                        disabled={waits !== null}
                        onClick={() => void whenPaysKnown(row, true, () => openIfFree(() => void closeRequest(row, closable)))}
                        data-testid="join-close"
                        ariaLabel={t('Close the request of {name}', { name: enquiry.name })}
                      >
                        {t('Close the request')}
                      </Button>
                    ) : null}
                    {join.paid || (trial && trial.kind !== 'ended') ? null : (
                      <Button
                        variant="ghost"
                        needsInternet
                        disabled={waits !== null}
                        onClick={() => void whenPaysKnown(row, false, () => openIfFree(() => setLater(enquiry)))}
                        data-testid="join-later"
                        ariaLabel={t('Call {name} later', { name: enquiry.name })}
                      >
                        {t('Call later')}
                      </Button>
                    )}
                    {trial && trial.kind !== 'ended' ? null : (
                      <Button
                        variant="ghost"
                        tone="danger"
                        needsInternet
                        disabled={waits !== null}
                        onClick={() => void whenPaysKnown(row, true, () => openIfFree(() => setDeclining(row)))}
                        data-testid="join-decline"
                        ariaLabel={t('Decline {name}’s request', { name: enquiry.name })}
                      >
                        {t(DECLINE_WORDS.button)}
                      </Button>
                    )}
                  </Row>
                  </div>
                ) : null}
                </div>
              );
            })}
          </div>
        </Card>
      ) : null}
      {ap ? (
        <RequestSheet
          enquiry={ap.row.enquiry}
          money={moneyToGiveBack(ap.row.join, ap.s)}
          beforeDecline={() => closeJoinPays(key, ap.row.enquiry, pays)}
          locked={{
            summary: <PaidSummary join={ap.row.join} pay={ap.s.pay} />,
            paid: ap.s.pay.status === 'paid' && isRealMoney(ap.s.pay),
            approve: (person, linked) => approve(ap.row, ap.s, person, linked),
          }}
          onClose={() => {
            setPaidRequest(null);
            void load();
          }}
          onSaved={(member) => navigate(`/members/${member.id}`)}
        />
      ) : null}
      {making ? (
        <MakeMemberFlow
          enquiry={making}
          unchecked={unchecked}
          money={makingJoin ? moneyToGiveBack(makingJoin, { kind: 'desk' }) : null}
          beforeDecline={() => closeJoinPays(key, making, pays)}
          onClose={() => {
            setMaking(null);
            void load();
          }}
          onError={(m) => {
            setError(m);
            setMaking(null);
          }}
        />
      ) : null}
      {money.sheet}
      {later ? (
        <FollowUpSheet
          enquiry={later}
          note={t('Until that day, {name} is not on Today. The request stays in Enquiries.', { name: later.name })}
          onSaved={(to) => {
            // Money that came in while the box was open keeps the row on Today, so nothing says that it is away.
            const away = to > crm.today && !canApprove(joinPayFor(later.id, pays));
            setMoved(away ? { enquiry: later, to } : null);
            if (away && show?.id === later.id) setSentAway(show);
          }}
          onlyIfOpen
          onClose={() => setLater(null)}
        />
      ) : null}
      {declining ? (
        <DeclineFlow
          enquiry={declining.enquiry}
          money={moneyOf(declining, pays)}
          beforeDecline={() => beforeDecline(declining, moneyOf(declining, pays) !== null)}
          onKeep={() => setDeclining(null)}
          onDone={() => {
            setDeclining(null);
            void load();
          }}
        />
      ) : null}
      {moved ? (
        <UndoBar
          message={
            moved.to === null
              ? t('The request of {name} is closed.', { name: moved.enquiry.name })
              : t('{name} is back on Today on {date}.', { name: moved.enquiry.name, date: formatDay(moved.to) })
          }
          onUndo={() => void undoLater(moved)}
        />
      ) : null}
    </>
  );
}

class ApproveError extends Error {
  constructor(readonly code: 'PLAN_GONE' | 'TAKEN' | 'BAD_DETAILS' | 'REFUNDED' | 'DECLINED' | 'DONE') {
    super(code);
    this.name = 'ApproveError';
  }
}

function approveProblem(e: unknown): string {
  if (e instanceof ApproveError && e.code === 'PLAN_GONE') return t('The plan they picked is no longer sold. Open Enquiries, tap Add as member and pick a plan.');
  if (e instanceof ApproveError && e.code === 'TAKEN') return t('Someone else at the desk is approving this person now. Wait a minute and look again.');
  if (e instanceof ApproveError && e.code === 'BAD_DETAILS') return t('Their name or number could not be saved. Tap Make member to check them.');
  if (e instanceof ApproveError && e.code === 'REFUNDED') return t('This online payment was refunded, so nothing was saved. Ask them how they will pay.');
  if (e instanceof ApproveError && e.code === 'DECLINED') return t(DECLINE_WORDS.declinedElsewhere);
  if (e instanceof ApproveError && e.code === 'DONE') return t(DECLINE_WORDS.already);
  return t('Could not approve. Check your internet and try again.');
}

/**
 * Approve: the member (or the one the desk said is the same person), their plan and the receipt for what was paid,
 * then the request marked joined. One desk at a time (claimReceipt is a 5-minute hold), and the receipt is saved once
 * however often this runs (approveSale's requestId). R-978: the request is read again first (another desk may have
 * declined or approved it), and a number already on the list is never attached silently: the one member form asked.
 */
async function approveJoin(
  crm: ReturnType<typeof useCrm>,
  key: string,
  taker: { id: string | null; name: string | null },
  enquiry: Enquiry,
  pay: JoinPay,
  join: EnquirySelfJoin,
  person: MemberDraft,
  linked: Member | null,
): Promise<JourneyResult> {
  const { snapshot, today, createMember, setMemberArchived, sellMembership, updateEnquiry } = crm;
  const fresh = (snapshot.enquiries ?? []).find((x) => x.id === enquiry.id);
  if (fresh && fresh.status !== 'open') throw new ApproveError(fresh.declined ? 'DECLINED' : 'DONE');
  const draftSale = approveSale({ memberId: '-', join, pay, plans: snapshot.plans, today, taker });
  if (!draftSale) throw new ApproveError('PLAN_GONE');
  // Review round 2 (R-542): the company is asked once more right now. Refunded since (or reversed): nothing is saved
  // as paid. No answer (an older server, no internet): Approve goes on as before; the claim below needs the server too.
  if (pay.status === 'paid' && pay.provider) {
    const fresh = await checkBeforeApprove(key, pay.id).catch((e: unknown) => {
      console.warn('[join-pay] the check before Approve did not answer', e instanceof Error ? e.message : e);
      return null;
    });
    if (fresh?.refunded) throw new ApproveError('REFUNDED');
  }
  const { token, request } = await claimReceipt(key, pay.id);
  const earlier = linked ?? findDuplicatePhone(snapshot.members, person.phone);
  if (!token && request.recorded && earlier) {
    // An earlier Approve made the member and the receipt but stopped before the request was marked joined.
    await updateEnquiry(enquiry.id, { status: 'joined', memberId: earlier.id });
    return { member: earlier, created: false, sold: null };
  }
  if (!token) throw new ApproveError('TAKEN');
  // R-978 ask A: the SAME save as a person added by hand (steps 3 and 4: the person from the one form, every box,
  // then the plan and the receipt for what they paid). Only the money is locked to what the payment company says.
  const done = await saveMemberJourney({ createMember, setMemberArchived, sellMembership }, { person, linked, sale: journeySale(draftSale) });
  const payment = done.sold?.payment ?? null;
  try {
    await markRecorded(key, pay.id, pay.status === 'paid' ? { token, receiptNo: payment?.receiptNo ?? '' } : { token, receiptNo: payment?.receiptNo ?? '', method: draftSale.method, amountP: draftSale.collectNowP });
  } catch (e) {
    // The member, plan and receipt are saved; only the server's note that the receipt is made is missing.
    console.warn('[join-pay] receipt saved, but the server was not told', e instanceof Error ? e.message : e);
  }
  await updateEnquiry(enquiry.id, { status: 'joined', memberId: done.member.id });
  return done;
}

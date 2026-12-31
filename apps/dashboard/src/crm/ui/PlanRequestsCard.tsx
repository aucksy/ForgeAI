/**
 * "Requests from the app" on Today (F150): members' pause and renew requests, each with the member's
 * name, what they asked for, and Approve / Decline. Approve runs the desk's own freeze or sell tool
 * first (F81: extendMembership / sellMembership), then tells the server, which checks that plan is
 * there. Hidden until the gym server has 0044, when signed out of the cloud, and when there is
 * nothing to show. Rules and words: logic/planRequests.ts.
 * R-950: a renewal paid online from the member app shows its money ("Paid ₹4,500 online", "Said paid by UPI ₹4,500,
 * check it"), as Today's "Joined online" does; Approve then asks the receipts sweep to make that payment the new plan's
 * receipt. Money for a request taken back or declined is listed too, until the desk taps Done. Rules: logic/renewPay.ts.
 * R-950 B1 + B4 (code review, 10 Dec 2026): an approved renewal said paid by UPI is saved with one tap (Save payment),
 * with the payment's own once-only id, so a retry or a second desk never saves it twice; once saved by hand it only
 * offers Done. "Nothing to collect" is said only when the money covers what the sold plan costs now.
 * R-1203 (F384): a renewal also says what the member still owes on an old plan, as the renew form does.
 * R-1182: the desk may have done the request by hand on the member's page already. Approve and Decline first send and
 * read everything again; then the row asks before a second sale or a second pause ("Yes, close the request").
 * F402: a row says what the request is and who asks. A request that the member took back while the desk answered has no
 * row any more, so the card says it, with what was already saved for them.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useAuth, useCan, useRole } from '../auth/AuthProvider';
import { takerOf } from '../auth/permissions';
import { AlreadyRenewedError, type CrmSnapshot } from '../data/adapter';
import { useJoinPayOn } from '../gympage/pagesOpen';
import {
  addDaysAgainButton,
  approveErrorWords,
  closeErrorWords,
  decidedLine,
  decideErrorWords,
  doneByHand,
  pauseAskWords,
  pauseDays,
  planFreeze,
  planRenewal,
  PLAN_REQUEST_ASK_WORDS as ASK,
  PLAN_REQUEST_DESK_WORDS as W,
  renewAskWords,
  requestIsGone,
  requestKindWords,
  requestName,
  requestWhat,
  savedFromRequest,
  sortRequests,
  staffPause,
  type DoneByHand,
  type PlanRequestRow,
  PAUSE_OVER_DESK,
  PAUSE_OVER_WORDS,
  pauseIsOver,
} from '../logic/planRequests';
import {
  renewApproveNote,
  renewDoneAction,
  renewDoneNote,
  renewOldDues,
  renewPayFor,
  renewPayLine,
  saidReceipt,
  soldPlanOf,
  takenBackLine,
  takenBackPays,
  type RenewPayState,
} from '../logic/renewPay';
import { diffDays } from '../logic/dates';
import { oldDueTotalP } from '../logic/membership';
import { oldDueLine } from '../logic/oldDueWords';
import { boughtAfterArchive, bringBackAfterSale } from '../logic/selling';
import { asksRenewsAgain, startRenewLooks } from '../logic/renewLooks';
import { sweepSoon } from '../pay/paidOnlineJob';
import { claimReceipt, markRecorded, PayRefused, renewPays, type RenewPay } from '../pay/payApi';
import { SaveOnlinePayment } from '../pay/SaveOnlinePayment';
import { savedReceipt } from '../pay/saveOnline';
import { useDeskPay } from '../pay/useDeskPay';
import { decidePlanRequest } from '../shop/planRequestApi';
import { useNeedsYou } from './NeedsYou';
import { navigate } from './router';
import { useCrm } from '../store';
import { t } from '../lang/lang';
import type { Member } from '../types';
import { HeldMoneyLine } from './offline';
import { Button, Card, ErrorBanner, Row, SectionTitle, color, font, space } from './kit';

/** F402: a request that the member took back, and what this desk had already saved for it. */
interface GoneRequest {
  name: string;
  kind: 'renew' | 'freeze';
  memberId: string;
  saved: 'days' | 'plan' | null;
}

/** R-1182: the question a row shows in place of its buttons: what was done by hand, and which button was tapped. */
interface Question extends DoneByHand {
  id: string;
  how: 'approve' | 'decline';
}

export function PlanRequestsCard() {
  const { session } = useAuth();
  const key = session?.online ? (session.ownerKey ?? null) : null;
  const role = useRole();
  const taker = takerOf(session);
  const canFreeze = useCan()('freeze');
  const canCancel = useCan()('cancelMembership');
  const { snapshot, today, freshSnapshot, extendMembership, markPauseByHand, sellMembership, setMemberArchived, recordPayment } = useCrm();
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<{ id: string; text: string } | null>(null);
  const [question, setQuestion] = useState<Question | null>(null);
  // desk-day-fixes: the plan is saved from the request, but this member could not be brought back to the Members list.
  const [stillArchived, setStillArchived] = useState<{ id: string; name: string } | null>(null);
  const [gone, setGone] = useState<GoneRequest | null>(null);
  // The question takes the place of the button that was tapped, so the focus goes to its first button, once.
  const askBox = useRef<HTMLDivElement | null>(null);
  const focused = useRef<Question | null>(null);
  useEffect(() => {
    if (!question || busy !== null || focused.current === question) return;
    focused.current = question;
    askBox.current?.querySelector('button')?.focus();
  }, [question, busy]);
  // R-319 item 8a: Today's "Needs you" count drops at once after an answer.
  // R-522: the list itself comes from Needs you too (one read a minute for the whole panel, never with the tab
  // hidden), so this card no longer asks the server on its own timer.
  const needs = useNeedsYou();
  const { planRows, refresh } = needs;
  const rows = useMemo(() => (planRows ? sortRequests(planRows) : null), [planRows]);
  const load = useCallback(() => refresh(['plan']), [refresh]);

  // R-950: the renewal payments (an older server, no internet, or payments not set up: none, as before).
  // R-1264: asked again and again only in a gym that takes online payments; else one time (logic/renewLooks.ts).
  const payOn = asksRenewsAgain(useDeskPay().state, useJoinPayOn(), snapshot.gym.upiId);
  const [pays, setPays] = useState<RenewPay[]>([]);
  /** False: no answer came (no internet, or our server is ill). A refusal is an answer: nothing to show. */
  const loadPays = useCallback(async (): Promise<boolean> => {
    if (!key) return false;
    try {
      setPays(await renewPays(key));
      return true;
    } catch (e) {
      console.warn('[renew-pay] renewal payments not read', e instanceof Error ? e.message : e);
      return e instanceof PayRefused && !/^HTTP_(429|5\d\d)$/.test(e.code);
    }
  }, [key]);
  useEffect(() => {
    if (!key) return;
    return startRenewLooks(loadPays, payOn);
  }, [key, loadPays, payOn]);
  const { members } = snapshot;
  const left = useMemo(() => takenBackPays(pays, rows ?? []), [pays, rows]);
  const nameOf = (p: RenewPay): string => members.find((m) => m.id === p.memberId)?.fullName ?? 'A member';

  const done = async (p: RenewPay): Promise<void> => {
    if (!key) return;
    setBusy(p.id);
    try {
      if (p.status === 'paid') {
        const { token } = await claimReceipt(key, p.id);
        if (token) await markRecorded(key, p.id, { token, receiptNo: '' });
      } else {
        await markRecorded(key, p.id, { receiptNo: '', method: 'upi', amountP: p.amountP });
      }
      await loadPays();
    } catch (e) {
      console.warn('[renew-pay] could not mark a taken-back payment as done', e instanceof Error ? e.message : e);
      setProblem({ id: p.id, text: W.failed });
    } finally {
      setBusy(null);
    }
  };

  // R-950 B1: an approved renewal said paid by UPI. 'save': the receipt with the payment's own once-only id (a second
  // tap, a retry after a lost answer, or a second desk gets the same receipt back), then the server is told it is
  // saved, so the line turns to paid for every desk. 'done': already saved by hand; only the server is told.
  const settleSaid = async (r: PlanRequestRow, p: RenewPay, action: 'save' | 'done'): Promise<void> => {
    if (!key || !r.membershipId) return;
    setBusy(p.id);
    setProblem(null);
    try {
      // 'done' after a lost answer: the receipt Save payment made (found by its once-only id) is named to the server.
      let receiptNo = snapshot.payments.find((x) => !x.voided && x.requestId === `pay-${p.id}`)?.receiptNo ?? '';
      if (action === 'save') {
        const saved = await recordPayment(saidReceipt({ pay: p, memberId: r.rosterId, membershipId: r.membershipId, today, taker }));
        receiptNo = saved.receiptNo;
      }
      await markRecorded(key, p.id, { receiptNo, method: 'upi', amountP: p.amountP });
      await loadPays();
    } catch (e) {
      console.warn('[renew-pay] could not save a renewal said paid by UPI', e instanceof Error ? e.message : e);
      // The store's own plain words (already saved, more than is due) are shown; a server code never is.
      setProblem({ id: r.id, text: !(e instanceof PayRefused) && e instanceof Error && /already|saved|due/i.test(e.message) ? e.message : W.failed });
    } finally {
      setBusy(null);
    }
  };

  if (!key || ((!rows || rows.length === 0) && left.length === 0 && stillArchived === null && gone === null)) return null;

  // R-950 B4: what the plan Approve would sell costs now (price + joining fee), for the note before Approve.
  const dueNow = (r: PlanRequestRow): number | null => {
    if (r.kind !== 'renew' || r.status !== 'pending') return null;
    const plan = planRenewal(r, snapshot, today, role === 'staff' ? 'staff' : 'owner', taker);
    return plan.ok && !plan.alreadyDone ? plan.input.priceP + plan.input.joiningFeeP : null;
  };
  const payOf = (m: RenewPayState): RenewPay | null => (m.kind === 'none' ? null : m.pay);

  // R-1182 (D4): before any answer, what waits on this desk is sent, and the records and the requests are read again.
  // null: nothing may be saved now, and the row says why.
  const readAgain = async (r: PlanRequestRow): Promise<{ row: PlanRequestRow; now: CrmSnapshot } | null> => {
    let now: CrmSnapshot;
    try {
      now = await freshSnapshot();
    } catch (e) {
      console.warn('[ForgeErr] plan requests: reading again before an answer', e);
      setProblem({ id: r.id, text: decideErrorWords(e) });
      return null;
    }
    const list = await refresh(['plan']);
    if (list === 'failed' || list === null) {
      setProblem({ id: r.id, text: W.failed });
      return null;
    }
    const row = list.find((x) => x.id === r.id);
    if (!row) {
      // An answered request stays in the server's list for 14 days; one that was taken back is deleted.
      setGone({ name: requestName(r), kind: r.kind, memberId: r.rosterId, saved: savedFromRequest(r, now.memberships) });
      return null;
    }
    if (row.status !== 'pending') {
      setProblem({ id: r.id, text: ASK.answered });
      return null;
    }
    return { row, now };
  };

  /** An archived member with a new plan is back on the Members list; when that fails, the card says what to tap. */
  const backOnList = async (member: Member): Promise<void> => {
    if ((await bringBackAfterSale(member, setMemberArchived)) === 'still-archived') setStillArchived({ id: member.id, name: member.fullName });
  };

  const approve = async (r: PlanRequestRow, now: CrmSnapshot, sellAnyway: boolean): Promise<void> => {
    try {
      let membershipId: string;
      let back: Member | undefined;
      if (r.kind === 'freeze') {
        const plan = planFreeze(r, now.memberships);
        if (!plan.ok) return setProblem({ id: r.id, text: plan.problem });
        // F81's freeze tool: the same write as the member page's "Freeze / extra days".
        if (!plan.alreadyDone) await extendMembership(plan.membershipId, plan.days, plan.reason, plan.pause, now.memberships.find((m) => m.id === plan.membershipId)?.endsOn);
        membershipId = plan.membershipId;
      } else {
        const plan = planRenewal(r, now, today, role === 'staff' ? 'staff' : 'owner', taker);
        if (!plan.ok) return setProblem({ id: r.id, text: plan.problem });
        // F81's sell tool, nothing collected (paid at the desk); the request id makes it once only.
        membershipId = plan.alreadyDone ? plan.membershipId : (await sellMembership(sellAnyway ? { ...plan.input, sellAnyway: true } : plan.input)).membership.id;
        const member = now.members.find((m) => m.id === r.rosterId);
        // A plan sold earlier: somebody may have archived him on purpose since.
        if (member && (!plan.alreadyDone || boughtAfterArchive(member, now.memberships, today))) back = member;
      }
      await decidePlanRequest(key, r.id, 'approved', membershipId);
      if (back) await backOnList(back);
      // R-950: paid online: the receipts sweep makes that payment the new plan's receipt now, not in 5 minutes.
      if (r.kind === 'renew' && renewPayFor(r.id, pays).kind === 'paid') sweepSoon(0);
      await load();
    } catch (e) {
      // R-1182: another desk sold a plan in this same moment; nothing was sold here.
      if (e instanceof AlreadyRenewedError) return setQuestion({ id: r.id, how: 'approve', plan: e.membership, days: null });
      console.warn('[ForgeErr] plan requests: approve', e);
      // The days or the plan are saved before the server is told, so the card says that too.
      if (requestIsGone(e)) setGone({ name: requestName(r), kind: r.kind, memberId: r.rosterId, saved: r.kind === 'freeze' ? 'days' : 'plan' });
      else setProblem({ id: r.id, text: approveErrorWords(e) });
      await load();
    }
  };

  const decline = async (r: PlanRequestRow, now: CrmSnapshot): Promise<void> => {
    try {
      await decidePlanRequest(key, r.id, 'declined', null);
      await load();
    } catch (e) {
      console.warn('[ForgeErr] plan requests: decline', e);
      if (requestIsGone(e)) setGone({ name: requestName(r), kind: r.kind, memberId: r.rosterId, saved: savedFromRequest(r, now.memberships) });
      else setProblem({ id: r.id, text: decideErrorWords(e) });
      await load();
    }
  };

  /** Approve or Decline was tapped. `asked`: the "No" button of the question, so it is not asked again. */
  const answer = async (r: PlanRequestRow, how: 'approve' | 'decline', asked = false): Promise<void> => {
    setBusy(r.id);
    setProblem(null);
    setStillArchived(null);
    setGone(null);
    try {
      const read = await readAgain(r);
      if (!read) return setQuestion(null);
      const { row, now } = read;
      const done = asked ? null : doneByHand(row, now.memberships, today);
      if (done) {
        // Front desk staff cannot close a pause that the owner gave by hand: the row now says so, with no buttons.
        return setQuestion(done.days !== null && !canFreeze ? null : { ...done, id: row.id, how });
      }
      setQuestion(null);
      await (how === 'approve' ? approve(row, now, asked) : decline(row, now));
    } finally {
      setBusy(null);
    }
  };

  /** "Yes, close the request": approved with what was done by hand; nothing is sold and no day is added. */
  const closeDone = async (r: PlanRequestRow, q: Question): Promise<void> => {
    setBusy(r.id);
    setProblem(null);
    setStillArchived(null);
    setGone(null);
    try {
      if (r.kind === 'freeze') await markPauseByHand(q.plan.id, r.id, r.from && r.to ? { from: r.from, to: r.to } : undefined);
      await decidePlanRequest(key, r.id, 'approved', q.plan.id);
      const member = r.kind === 'renew' ? snapshot.members.find((m) => m.id === r.rosterId) : undefined;
      if (member && boughtAfterArchive(member, snapshot.memberships, today)) await backOnList(member);
      setQuestion(null);
      await load();
      // R-1182 (D7): the list now names the plan sold by hand, so money paid online becomes that plan's receipt.
      if (r.kind === 'renew' && renewPayFor(r.id, pays).kind === 'paid') sweepSoon(0);
    } catch (e) {
      console.warn('[ForgeErr] plan requests: close, done by hand', e);
      // The question goes, so the row has its Approve and Decline again; the words say why the request is still open.
      setQuestion(null);
      if (requestIsGone(e)) setGone({ name: requestName(r), kind: r.kind, memberId: r.rosterId, saved: null });
      else setProblem({ id: r.id, text: closeErrorWords(r.kind, e) });
      await load();
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card pad={space.lg} style={{ marginBottom: space.md }}>
      <SectionTitle>{W.title}</SectionTitle>
      <div style={{ display: 'flex', flexDirection: 'column', gap: space.md }}>
        {stillArchived !== null && (
          <div role="status" data-testid="request-still-archived" style={{ fontFamily: font.body, fontSize: 14, color: color.ink, overflowWrap: 'anywhere' }}>
            {t('The plan is saved, but {name} is still archived. Open their page and tap “Restore member”.', { name: stillArchived.name })}
            <div style={{ marginTop: space.sm }}>
              <Button variant="ghost" onClick={() => navigate(`/members/${stillArchived.id}`)} data-testid="request-still-archived-open">
                {t('Open member')}
              </Button>
            </div>
          </div>
        )}
        {gone !== null && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: space.sm, alignItems: 'flex-start' }}>
          <div role="status" data-testid="plan-request-gone" style={{ fontFamily: font.body, fontSize: 14, color: color.ink, overflowWrap: 'anywhere' }}>
            {gone.kind === 'freeze'
              ? t('The pause request from {name} is no longer there. They may have taken it back.', { name: gone.name })
              : t('The renewal request from {name} is no longer there. They may have taken it back.', { name: gone.name })}
            {gone.saved === 'days' ? ` ${t('Their plan is changed already. Open their page and look at the last day.')}` : null}
            {gone.saved === 'plan'
              ? ` ${
                  canCancel
                    ? t('A new plan is already saved for them, and its fee is due. If they do not want it, open their page and cancel that plan.')
                    : t('A new plan is already saved for them, and its fee is due. If they do not want it, ask the owner to cancel that plan.')
                }`
              : null}
          </div>
          {gone.saved !== null ? (
            <Button variant="ghost" onClick={() => navigate(`/members/${gone.memberId}`)} data-testid="plan-request-gone-open">
              {t('Open member')}
            </Button>
          ) : null}
          </div>
        )}
        {(rows ?? []).map((r, i) => {
          const money = r.kind === 'renew' ? renewPayFor(r.id, pays) : ({ kind: 'none' } as const);
          const moneyLine = renewPayLine(money);
          const approveNote = r.status === 'pending' ? renewApproveNote(money, dueNow(r)) : null;
          const sold = r.status === 'approved' ? soldPlanOf(payOf(money), r.membershipId, snapshot.memberships, snapshot.payments) : null;
          const doneAction = r.status === 'approved' ? renewDoneAction(money, sold) : null;
          const saidPay = payOf(money);
          const oldDues = renewOldDues(r, snapshot.memberships, snapshot.payments, today);
          const oldLine = oldDueLine(oldDues, r.planName);
          const pending = r.status === 'pending';
          const q = pending && question?.id === r.id ? question : null;
          // A few days (a day pass) seldom answers a request for another plan: the bright button is then the sale.
          const short = q !== null && q.how === 'approve' && q.days === null && q.plan.planName !== r.planName && diffDays(q.plan.startsOn, q.plan.endsOn) < 7;
          // R-1182 (D5): only the owner may give free days, so the front desk sees its own line on a pause.
          const staff = pending && r.kind === 'freeze' && !canFreeze ? staffPause(r, snapshot.memberships) : 'open';
          return (
          <div key={r.id} data-request-row={r.id} tabIndex={-1} style={{ display: 'flex', flexDirection: 'column', gap: 6, ...(i > 0 ? { borderTop: `1px solid ${color.border}`, paddingTop: space.md } : null) }}>
            <Row gap={space.md}>
              <div style={{ flex: 1, minWidth: 200 }}>
                <div style={{ fontFamily: font.body, fontSize: 14, fontWeight: 600, color: color.ink }}>
                  {requestKindWords(r.kind)} from <span data-testid="plan-request-name">{requestName(r)}</span>
                </div>
                <div style={{ fontFamily: font.body, fontSize: 13, color: color.inkSecondary }}>{requestWhat(r)}</div>
                {moneyLine ? (
                  <div style={{ fontFamily: font.body, fontSize: 13, fontWeight: 600, color: moneyLine.tone === 'good' ? color.goodText : color.inkSecondary }}>{moneyLine.text}</div>
                ) : null}
                {pending && !q && r.kind === 'renew' ? (
                  <div style={{ fontFamily: font.body, fontSize: 12, color: color.inkSecondary }}>{approveNote ?? W.renewNote}</div>
                ) : null}
                {r.kind === 'renew' ? <HeldMoneyLine memberId={r.rosterId} /> : null}
                {pauseIsOver(r, today) && staff !== 'given' ? (
                  <div data-testid="plan-request-over" style={{ fontFamily: font.body, fontSize: 13, fontWeight: 600, color: color.warning, overflowWrap: 'anywhere' }}>{staff === 'open' ? PAUSE_OVER_WORDS : PAUSE_OVER_DESK}</div>
                ) : null}
                {staff !== 'open' ? (
                  <div style={{ fontFamily: font.body, fontSize: 12, color: color.inkSecondary }}>{staff === 'given' ? ASK.pauseStaffGiven : ASK.pauseStaff}</div>
                ) : null}
                {r.status !== 'pending' ? (
                  <div style={{ fontFamily: font.body, fontSize: 12, color: r.status === 'approved' ? color.goodText : color.inkSecondary }}>{decidedLine(r, renewDoneNote(money, sold, oldDueTotalP(oldDues)))}</div>
                ) : null}
                {/* R-1203: the last line, because the line above can say "look at what they still owe below". */}
                {oldLine ? (
                  <div data-testid="plan-request-old-due" style={{ fontFamily: font.body, fontSize: 13, fontWeight: 600, color: color.warning, overflowWrap: 'anywhere' }}>{oldLine}</div>
                ) : null}
              </div>
              {doneAction && saidPay ? (
                <Button
                  variant={doneAction === 'save' ? 'primary' : 'ghost'}
                  disabled={busy !== null}
                  onClick={() => settleSaid(r, saidPay, doneAction)}
                  ariaLabel={`${doneAction === 'save' ? W.savePayment : W.done}: ${r.memberName}`}
                  data-testid="plan-requests-said-upi"
                >
                  {busy === saidPay.id ? W.working : doneAction === 'save' ? W.savePayment : W.done}
                </Button>
              ) : null}
              {pending && !q && staff !== 'given' ? (
                <Row gap={space.sm} wrap={false}>
                  <Button variant="ghost" needsInternet disabled={busy !== null} onClick={() => answer(r, 'decline')} ariaLabel={`${W.decline}: ${r.memberName}, ${requestWhat(r)}`} data-testid="plan-request-decline">
                    {staff === 'owner' && busy === r.id ? W.working : W.decline}
                  </Button>
                  {staff === 'open' ? (
                    <Button needsInternet disabled={busy !== null} onClick={() => answer(r, 'approve')} ariaLabel={`${W.approve}: ${r.memberName}, ${requestWhat(r)}`} data-testid="plan-request-approve">
                      {busy === r.id ? W.working : W.approve}
                    </Button>
                  ) : null}
                </Row>
              ) : null}
            </Row>
            {q ? (
              <div
                ref={askBox}
                role="group"
                aria-label={q.days === null ? renewAskWords(r.memberName, q.plan) : pauseAskWords(r.memberName, q.days)}
                data-testid="plan-request-ask"
                style={{ display: 'flex', flexDirection: 'column', gap: space.sm }}
              >
                <div style={{ fontFamily: font.body, fontSize: 14, color: color.ink, overflowWrap: 'anywhere' }}>
                  {q.days === null ? renewAskWords(r.memberName, q.plan) : pauseAskWords(r.memberName, q.days)}
                </div>
                <Row gap={space.sm}>
                  <Button variant={short ? 'ghost' : 'primary'} needsInternet disabled={busy !== null} onClick={() => closeDone(r, q)} wrap data-testid="plan-request-close">
                    {busy === r.id ? W.working : ASK.yes}
                  </Button>
                  <Button variant={short ? 'primary' : 'ghost'} needsInternet disabled={busy !== null} onClick={() => answer(r, q.how, true)} wrap data-testid="plan-request-again">
                    {q.how === 'decline' ? ASK.declineAnyway : q.days === null ? ASK.sellAgain : addDaysAgainButton(pauseDays(r.from!, r.to!))}
                  </Button>
                </Row>
              </div>
            ) : null}
            {problem?.id === r.id ? <ErrorBanner>{problem.text}</ErrorBanner> : null}
          </div>
          );
        })}
        {left.map((p) => (
          <div key={p.id} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <Row gap={space.md}>
              <div style={{ flex: 1, minWidth: 200, fontFamily: font.body, fontSize: 13, color: color.inkSecondary }}>{takenBackLine(p, nameOf(p))}</div>
              {/* R-950 B1 family: once saved with Save here, only that row's own Done (it tells the server) is offered. */}
              {savedReceipt(p, snapshot.payments) ? null : (
                <Button variant="ghost" disabled={busy !== null} onClick={() => done(p)} ariaLabel={`${W.done}: ${nameOf(p)}`} data-testid="plan-requests-renew-pay-done">
                  {busy === p.id ? W.working : W.done}
                </Button>
              )}
            </Row>
            {/* R-950 B1 family: sold a plan for it? Save it there in one tap, with the payment's own once-only id. */}
            <SaveOnlinePayment payKey={key} r={p} memberId={p.memberId} onDone={() => void loadPays()} />
            {problem?.id === p.id ? <ErrorBanner>{problem.text}</ErrorBanner> : null}
          </div>
        ))}
      </div>
    </Card>
  );
}

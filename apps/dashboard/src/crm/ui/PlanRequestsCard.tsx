/**
 * "Requests from the app" on Today (F150): members' pause and renew requests, each with the member's
 * name, what they asked for, and Approve / Decline. Approve runs the desk's own freeze or sell tool
 * first (F81: extendMembership / sellMembership), then tells the server, which checks that plan is
 * there. Hidden until the gym server has 0044, when signed out of the cloud, and when there is
 * nothing to show. Rules and words: logic/planRequests.ts.
 * R-950: a renewal paid online from the member app shows its money ("Paid ₹4,500 online", "Said paid by UPI ₹4,500,
 * check it"), as Today's "Joined online" does; Approve then asks the receipts sweep to make that payment the new plan's
 * receipt. Money for a request taken back or declined is listed too, until the desk taps Done. Rules: logic/renewPay.ts.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';

import { useAuth, useRole } from '../auth/AuthProvider';
import { takerOf } from '../auth/permissions';
import {
  approveErrorWords,
  decidedLine,
  decideErrorWords,
  planFreeze,
  planRenewal,
  PLAN_REQUEST_DESK_WORDS as W,
  requestWhat,
  sortRequests,
  type PlanRequestRow,
} from '../logic/planRequests';
import { renewApproveNote, renewDoneNote, renewPayFor, renewPayLine, takenBackLine, takenBackPays } from '../logic/renewPay';
import { startVisiblePoll } from '../logic/visiblePoll';
import { sweepSoon } from '../pay/paidOnlineJob';
import { claimReceipt, markRecorded, renewPays, type RenewPay } from '../pay/payApi';
import { decidePlanRequest } from '../shop/planRequestApi';
import { useNeedsYou } from './NeedsYou';
import { useCrm } from '../store';
import { Button, Card, ErrorBanner, Row, SectionTitle, color, font, space } from './kit';

// R-950: how often the renewal payments are read while the panel is in view (as Today's "Joined online").
const PAYS_EVERY_MS = 2 * 60_000;

export function PlanRequestsCard() {
  const { session } = useAuth();
  const key = session?.online ? (session.ownerKey ?? null) : null;
  const role = useRole();
  const taker = takerOf(session);
  const { snapshot, today, extendMembership, sellMembership } = useCrm();
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<{ id: string; text: string } | null>(null);
  // R-319 item 8a: Today's "Needs you" count drops at once after an answer.
  // R-522: the list itself comes from Needs you too (one read a minute for the whole panel, never with the tab
  // hidden), so this card no longer asks the server on its own timer.
  const needs = useNeedsYou();
  const { planRows, refresh } = needs;
  const rows = useMemo(() => (planRows ? sortRequests(planRows) : null), [planRows]);
  const load = useCallback(() => refresh(['plan']), [refresh]);

  // R-950: the renewal payments (an older server, no internet, or payments not set up: none, as before).
  const [pays, setPays] = useState<RenewPay[]>([]);
  const loadPays = useCallback(async () => {
    if (!key) return;
    try {
      setPays(await renewPays(key));
    } catch (e) {
      console.warn('[renew-pay] renewal payments not read; trying again later', e instanceof Error ? e.message : e);
    }
  }, [key]);
  useEffect(() => {
    if (!key) return;
    return startVisiblePoll(loadPays, PAYS_EVERY_MS);
  }, [key, loadPays]);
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

  if (!key || ((!rows || rows.length === 0) && left.length === 0)) return null;

  const approve = async (r: PlanRequestRow): Promise<void> => {
    setBusy(r.id);
    setProblem(null);
    try {
      let membershipId: string;
      if (r.kind === 'freeze') {
        const plan = planFreeze(r, snapshot.memberships);
        if (!plan.ok) return setProblem({ id: r.id, text: plan.problem });
        // F81's freeze tool: the same write as the member page's "Freeze / extra days".
        if (!plan.alreadyDone) await extendMembership(plan.membershipId, plan.days, plan.reason);
        membershipId = plan.membershipId;
      } else {
        const plan = planRenewal(r, snapshot, today, role === 'staff' ? 'staff' : 'owner', taker);
        if (!plan.ok) return setProblem({ id: r.id, text: plan.problem });
        // F81's sell tool, nothing collected (paid at the desk); the request id makes it once only.
        membershipId = plan.alreadyDone ? plan.membershipId : (await sellMembership(plan.input)).membership.id;
      }
      await decidePlanRequest(key, r.id, 'approved', membershipId);
      // R-950: paid online: the receipts sweep makes that payment the new plan's receipt now, not in 5 minutes.
      if (r.kind === 'renew' && renewPayFor(r.id, pays).kind === 'paid') sweepSoon(0);
      await load();
    } catch (e) {
      console.warn('[ForgeErr] plan requests: approve', e);
      setProblem({ id: r.id, text: approveErrorWords(e) });
      await load();
    } finally {
      setBusy(null);
    }
  };

  const decline = async (r: PlanRequestRow): Promise<void> => {
    setBusy(r.id);
    setProblem(null);
    try {
      await decidePlanRequest(key, r.id, 'declined', null);
      await load();
    } catch (e) {
      console.warn('[ForgeErr] plan requests: decline', e);
      setProblem({ id: r.id, text: decideErrorWords(e) });
      await load();
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card pad={space.lg} style={{ marginBottom: space.md }}>
      <SectionTitle>{W.title}</SectionTitle>
      <div style={{ display: 'flex', flexDirection: 'column', gap: space.md }}>
        {(rows ?? []).map((r) => {
          const money = r.kind === 'renew' ? renewPayFor(r.id, pays) : ({ kind: 'none' } as const);
          const moneyLine = renewPayLine(money);
          const approveNote = r.status === 'pending' ? renewApproveNote(money) : null;
          return (
          <div key={r.id} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <Row gap={space.md}>
              <div style={{ flex: 1, minWidth: 200 }}>
                <div style={{ fontFamily: font.body, fontSize: 14, fontWeight: 600, color: color.ink }}>{r.memberName}</div>
                <div style={{ fontFamily: font.body, fontSize: 13, color: color.inkSecondary }}>{requestWhat(r)}</div>
                {moneyLine ? (
                  <div style={{ fontFamily: font.body, fontSize: 13, fontWeight: 600, color: moneyLine.tone === 'good' ? color.goodText : color.inkSecondary }}>{moneyLine.text}</div>
                ) : null}
                {r.status === 'pending' && r.kind === 'renew' ? (
                  <div style={{ fontFamily: font.body, fontSize: 12, color: color.inkSecondary }}>{approveNote ?? W.renewNote}</div>
                ) : null}
                {r.status !== 'pending' ? (
                  <div style={{ fontFamily: font.body, fontSize: 12, color: r.status === 'approved' ? color.goodText : color.inkSecondary }}>{decidedLine(r, renewDoneNote(money))}</div>
                ) : null}
              </div>
              {r.status === 'pending' ? (
                <Row gap={space.sm} wrap={false}>
                  <Button variant="ghost" disabled={busy !== null} onClick={() => decline(r)} ariaLabel={`${W.decline}: ${r.memberName}, ${requestWhat(r)}`}>
                    {W.decline}
                  </Button>
                  <Button disabled={busy !== null} onClick={() => approve(r)} ariaLabel={`${W.approve}: ${r.memberName}, ${requestWhat(r)}`}>
                    {busy === r.id ? W.working : W.approve}
                  </Button>
                </Row>
              ) : null}
            </Row>
            {problem?.id === r.id ? <ErrorBanner>{problem.text}</ErrorBanner> : null}
          </div>
          );
        })}
        {left.map((p) => (
          <div key={p.id} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <Row gap={space.md}>
              <div style={{ flex: 1, minWidth: 200, fontFamily: font.body, fontSize: 13, color: color.inkSecondary }}>{takenBackLine(p, nameOf(p))}</div>
              <Button variant="ghost" disabled={busy !== null} onClick={() => done(p)} ariaLabel={`${W.done}: ${nameOf(p)}`} data-testid="plan-requests-renew-pay-done">
                {busy === p.id ? W.working : W.done}
              </Button>
            </Row>
            {problem?.id === p.id ? <ErrorBanner>{problem.text}</ErrorBanner> : null}
          </div>
        ))}
      </div>
    </Card>
  );
}

/**
 * "Pause my plan" / "Renew my plan" on the member's plan card (F150). The two buttons, the pause
 * calendar, the plan list, "Request sent. The desk will confirm." and the desk's answer. Read on every
 * visit to the card. Hidden until the server has 0044 (`missing`), on an answer it can't read, and
 * when the member's identity has a problem (the card already explains that). Words: planRequest.ts.
 * R-950: when the gym can take money online (the panel Worker's renew-info), the renew sheet shows prices and "How you
 * pay"; "Send and pay" SENDS the request first, then opens the payment (the company's page or the UPI app). A waiting
 * renewal then says "Paid ₹X online" or "You paid ₹X by UPI", or offers to pay again (renewPay.ts).
 * R-1206 (F401, F403): the newest read wins; a waiting request is read again while the card is on screen; "Take back my
 * request" asks first and says what happened. The line of an approved pause is on MembershipCard, which gets it here.
 */
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentProps } from 'react';
import { AppState, Linking, Pressable, Text, View } from 'react-native';

import { askConfirm, GhostButton, Icon, PrimaryButton, Sheet, SheetRow } from '@/components/ui';
import { fromISO, monthTitle } from '@/lib/date';
import { holdAtLeast, runGuarded } from '@/lib/guardedAction';
import { color, radius, space, type } from '@/theme/tokens';

import { monthGrid } from '@/tracker/lib/calendar';

import { apiAskPlanChange, apiCancelPlanRequest, apiPlanRequests, apiSawPlanRequests } from './gymApi';
import { beginGymJob } from './gymJob';
import { useGymTalk } from './gymTalkStore';
import { PAY_WORDS, upiLink } from './memberPay';
import { apiPayRenew, apiRenewCancel, apiRenewInfo, apiRenewSaid } from './memberPayApi';
import { newestOnly } from './membershipRecheck';
import {
  answeredSince,
  decidedIds,
  lastStartDay,
  pauseMessageText,
  pauseNow,
  pauseProblem,
  planRequestButtons,
  PLAN_REQUEST_WORDS as W,
  refusedWords,
  renewPayButton,
  renewPlanValue,
  renewSheetOnline,
  renewSheetWords,
  renewWords,
  requestLine,
  requestWhat,
  takeBackLine,
  takeBackQuestion,
  takeBackResult,
  tapPauseDay,
  type PlanPause,
  type PlanRequest,
  type PlanRequestsAnswer,
  type TakeBackResult,
} from './planRequest';
import { bumpPlanRequestNews, watchWaiting } from './planRequestNews';
import { qaPlanRequestsAnswer, qaSawAnswer, qaTakeBack } from './membershipQa';
import { renewPayFor, renewPayNext, withRenewPay, type RenewInfo, type RenewPay } from './renewPay';
import { takeRenewRequest, useRenewRequest } from './renewRequest';
import { setTalkDraft } from './talkDraft';
import type { GymLink } from './types';

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

/** GhostButton and SheetRow (frozen files) take no test name, so the name sits on a wrapper (as VerifyMembership.tsx). */
function NamedGhost({ testID, ...rest }: ComponentProps<typeof GhostButton> & { testID: string }) {
  return (
    <View testID={testID}>
      <GhostButton {...rest} />
    </View>
  );
}

function NamedRow({ testID, ...rest }: ComponentProps<typeof SheetRow> & { testID: string }) {
  return (
    <View testID={testID}>
      <SheetRow {...rest} />
    </View>
  );
}

/** `day` = the gym's date of that answer; `stillMine` = taken before the gym was asked (gymJob.beginGymJob). */
export type OnPause = (pause: PlanPause | null, day: string, stillMine: () => Promise<void>) => void;

/**
 * `refreshKey`: a new number reads the requests again (a pull, a return to the app, an answer of the desk). `onPause`
 * gets the pause of each good answer that is the newest (the card keeps no made-up one).
 */
export function PlanRequestPanel({
  link,
  hasCurrentPlan,
  noPlanYet = false,
  refreshKey = 0,
  onPause,
}: {
  link: GymLink;
  hasCurrentPlan: boolean;
  noPlanYet?: boolean;
  refreshKey?: number;
  onPause?: OnPause;
}) {
  const renew = renewWords(noPlanYet);
  const router = useRouter();
  const [answer, setAnswer] = useState<PlanRequestsAnswer | null>(null);
  const [open, setOpen] = useState<'pause' | 'renew' | null>(null);
  const [from, setFrom] = useState<string | null>(null);
  const [to, setTo] = useState<string | null>(null);
  const [planId, setPlanId] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [cursor, setCursor] = useState<{ y: number; m: number } | null>(null);
  // R-950: pay online (null = an older server, no internet, or nothing online: the sheet is as before).
  const [renewInfo, setRenewInfo] = useState<RenewInfo | null>(null);
  const [payNow, setPayNow] = useState(true);
  const [payProblem, setPayProblem] = useState<{ id: string; text: string } | null>(null);
  // R-1141: paying and taking back share one guard, so two quick taps start one payment, and no payment page opens for a
  // request that was taken back. `asking` = the one that runs now: its request's buttons are greyed.
  const payTap = useRef(false);
  const [asking, setAsking] = useState<{ id: string; what: 'pay' | 'back' } | null>(null);

  // R-1206: reads overlap (focus, a pull, a pop-up, every 30 seconds). Only the newest is drawn, and a change that the
  // member made meanwhile takes a number too, so a read from before it never brings a request back.
  const latest = useRef(newestOnly());
  const shownNow = useRef<PlanRequestsAnswer | null>(null);
  shownNow.current = answer;
  const [backLine, setBackLine] = useState<{ id: string; result: TakeBackResult; text: string } | null>(null);
  const pauseSaid = useRef(onPause);
  pauseSaid.current = onPause;

  /** Reads the requests (and the online payment, unless `only`). Returns the fresh list; null = none came. */
  const load = useCallback(async (isLive: () => boolean, only = false): Promise<PlanRequest[] | null> => {
    const mine = latest.current.next();
    const stillMine = beginGymJob(link.memberKey);
    // R-1014, R-1206, QA builds only: the phone tests' made-up list (membershipQa); never in a store build.
    const qa = qaPlanRequestsAnswer();
    if (qa) setRenewInfo(null);
    const [r, info] = qa ? [{ ok: true as const, data: qa }, null] : await Promise.all([apiPlanRequests(link.memberKey), only ? null : apiRenewInfo(link.memberKey)]);
    const fresh = r.ok && r.data.ok ? r.data.requests : null;
    if (!isLive() || !latest.current.isNewest(mine)) return fresh;
    // No answer about the payment: what shows stays (no internet takes no pay button away).
    if (info) setRenewInfo(info);
    if (r.ok) {
      const before = shownNow.current;
      setAnswer(r.data);
      if (r.data.ok) {
        const waiting = new Set(r.data.requests.filter((q) => q.status === 'pending').map((q) => q.id));
        // "We could not take it back" is about a request that waits; answered or gone, the line goes too.
        setBackLine((l) => (l?.result === 'failed' && !waiting.has(l.id) ? null : l));
        pauseSaid.current?.(r.data.pause, r.data.day, stillMine);
        // The desk answered: the plan has a new last day, so the card reads the plan again.
        for (const key of answeredSince(before?.ok ? before.requests : [], r.data.requests)) bumpPlanRequestNews(key);
      }
      return fresh;
    }
    if (!('missing' in r) && 'error' in r) {
      // A fault of the server says nothing about her requests: what shows stays, and the next read asks again.
      if (r.error.kind !== 'offline' && r.error.kind !== 'timeout') console.warn('[ForgeErr] plan requests', r.error);
      return null;
    }
    // The gym's server does not have requests: the part goes.
    setAnswer(null);
    return null;
  }, [link.memberKey]);

  useFocusEffect(
    useCallback(() => {
      let live = true;
      void load(() => live);
      return () => {
        live = false;
      };
      // refreshKey is not read here: a new number is a new read.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [load, refreshKey]),
  );
  // Only a new visit takes the line about a take back away; a pull or a read while it shows does not.
  useFocusEffect(useCallback(() => setBackLine(null), []));
  const waits = answer?.ok === true && asking === null && answer.requests.some((q) => q.status === 'pending');
  useFocusEffect(
    useCallback(() => {
      if (!waits) return undefined;
      let live = true;
      const stop = watchWaiting({ read: () => load(() => live, true), inFront: () => AppState.currentState === 'active' });
      return () => {
        live = false;
        stop();
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [waits, load, refreshKey]),
  );

  // R-950: back from the payment page or the UPI app: ask again, so "Paid" shows without a refresh.
  const openPays = (renewInfo?.pays ?? []).some((p) => p.status === 'open');
  useEffect(() => {
    if (!openPays) return;
    const sub = AppState.addEventListener('change', (st) => {
      if (st !== 'active') return;
      void apiRenewInfo(link.memberKey).then((info) => {
        if (info) setRenewInfo(info);
      });
    });
    return () => sub.remove();
  }, [openPays, link.memberKey]);

  // R-505: "Renew my plan" under a locked "Ask a trainer" opens this card's own plan list (once, when it can).
  const renewAsked = useRenewRequest((s) => s.at);
  useEffect(() => {
    if (renewAsked == null || !answer || !answer.ok) return;
    if (takeRenewRequest() && planRequestButtons(answer, hasCurrentPlan).renew) {
      setPlanId(null);
      setProblem(null);
      setOpen('renew');
    }
  }, [renewAsked, answer, hasCurrentPlan]);

  // "Message your gym" only where the Gym tab offers it too (0069).
  const canMessage = useGymTalk((s) => s.memberId === link.memberId && s.mode != null);

  if (!answer || !answer.ok) return null;
  const today = answer.day;
  const buttons = planRequestButtons(answer, hasCurrentPlan);
  const pausedNow = canMessage ? pauseNow(answer, hasCurrentPlan) : null;

  const close = (): void => {
    setOpen(null);
    setProblem(null);
  };

  const openPause = (): void => {
    const t = fromISO(today);
    setCursor({ y: t.getFullYear(), m: t.getMonth() });
    setFrom(null);
    setTo(null);
    setProblem(null);
    setOpen('pause');
  };

  const openRenew = (): void => {
    setPlanId(null);
    setPayNow(true);
    setProblem(null);
    setOpen('renew');
  };

  // R-950: open the payment (the company's page, or the UPI app with the amount filled in).
  const openPayNow = async (requestId: string, p: RenewPay): Promise<void> => {
    const url = p.url ?? (p.upiId ? upiLink({ upiId: p.upiId, payee: p.payee, amountP: p.amountP, note: `Renew ${p.label}` }) : null);
    if (!url) return setPayProblem({ id: requestId, text: W.payNotStarted });
    try {
      await Linking.openURL(url);
    } catch (e) {
      console.warn('[pay] renewal: could not open', url.startsWith('upi:') ? 'a UPI app' : 'the payment page', e instanceof Error ? e.message : e);
      setPayProblem({ id: requestId, text: url.startsWith('upi:') ? PAY_WORDS.noUpiApp : PAY_WORDS.linkProblem });
    }
  };

  // R-950: the request is already SENT; this only starts (or restarts) its payment. A failure leaves it as sent.
  const startPayNow = async (requestId: string): Promise<void> => {
    setPayProblem(null);
    const r = await apiPayRenew(link.memberKey, requestId);
    if ('why' in r) {
      console.warn('[pay] renewal payment not started', r.why);
      setPayProblem({ id: requestId, text: W.payNotStarted });
      return;
    }
    setRenewInfo((i) => (i ? { ...i, pays: withRenewPay(i.pays, r.pay) } : i));
    if (r.pay.status === 'open') await openPayNow(requestId, r.pay);
  };

  const payOnce = (id: string, run: () => Promise<void>): Promise<unknown> =>
    runGuarded(
      payTap,
      async () => {
        setAsking({ id, what: 'pay' });
        await holdAtLeast(1000, run().finally(() => setAsking(null)));
      },
      () => setPayProblem({ id, text: W.payNotStarted }),
    );
  const startPay = (id: string): Promise<unknown> => payOnce(id, () => startPayNow(id));
  const openPay = (id: string, p: RenewPay): Promise<unknown> => payOnce(id, () => openPayNow(id, p));

  const saidPaid = async (requestId: string, p: RenewPay): Promise<void> => {
    const fresh = await apiRenewSaid(link.memberKey, p.id);
    if (!fresh) return setPayProblem({ id: requestId, text: W.failed });
    setRenewInfo((i) => (i ? { ...i, pays: withRenewPay(i.pays, fresh) } : i));
  };

  const send = async (): Promise<void> => {
    if (sending) return;
    let ask: Parameters<typeof apiAskPlanChange>[1];
    let paying = false;
    if (open === 'pause') {
      const p = pauseProblem(from, to, today);
      if (p || !from || !to) {
        setProblem(p);
        return;
      }
      ask = { kind: 'freeze', from, to };
    } else {
      if (!planId) return;
      ask = { kind: 'renew', planId };
      paying = renewSheetWords(renewSheetOnline(renewInfo, answer.plans), renewInfo?.how ?? null, answer.plans.find((p) => p.id === planId) ?? null, payNow).paying;
    }
    setSending(true);
    setProblem(null);
    const r = await apiAskPlanChange(link.memberKey, ask);
    setSending(false);
    if (r.ok) {
      close();
      setBackLine(null);
      latest.current.next();
      setAnswer((a) => (a && a.ok ? { ...a, requests: [r.data, ...a.requests.filter((q) => q.id !== r.data.id)] } : a));
      // R-950: sent first; now the payment. A payment that does not start leaves the request sent, for the desk.
      if (paying) await startPay(r.data.id);
      return;
    }
    if ('refused' in r) {
      setProblem(refusedWords(r.refused));
      return;
    }
    if ('missing' in r) {
      close();
      setAnswer(null);
      return;
    }
    if (r.error.kind !== 'offline' && r.error.kind !== 'timeout') console.warn('[ForgeErr] plan request: send', r.error);
    setProblem(W.failed);
  };

  const takeBackNow = async (id: string): Promise<void> => {
    // R-950: an open payment for it is closed first (a paid one stays: the desk sees that money).
    if (answer && answer.ok && answer.requests.some((q) => q.id === id && q.kind === 'renew') && renewInfo) await apiRenewCancel(link.memberKey, id);
    const r = (await qaTakeBack()) ?? (await apiCancelPlanRequest(link.memberKey, id));
    const why = !r.ok && 'error' in r ? r.error : null;
    const noSignal = why?.kind === 'offline' || why?.kind === 'timeout';
    if (why && !noSignal) console.warn('[ForgeErr] plan request: take back', why);
    // Either way, read again: the desk may have answered in the meantime, and a lost answer can still have worked.
    const fresh = await load(() => true);
    const result = takeBackResult(id, fresh, r.ok ? r.data : null);
    // Taken back, but the list did not come: the request goes from the card all the same.
    if (result === 'taken') setAnswer((a) => (a && a.ok ? { ...a, requests: a.requests.filter((q) => q.id !== id) } : a));
    setBackLine({ id, result, text: takeBackLine(result, noSignal) });
  };
  const takeBack = async (id: string, paid: boolean): Promise<void> => {
    if (!(await askConfirm(takeBackQuestion(paid)))) return;
    setBackLine(null);
    await runGuarded(
      payTap,
      async () => {
        setAsking({ id, what: 'back' });
        await takeBackNow(id).finally(() => setAsking(null));
      },
      () => setBackLine({ id, result: 'failed', text: W.takeBackRefused }),
    );
  };

  const gotIt = async (): Promise<void> => {
    const ids = decidedIds(answer);
    latest.current.next();
    // The line under it ("The desk already answered this request.") spoke of the answer that goes now.
    setBackLine(null);
    setAnswer((a) => (a && a.ok ? { ...a, requests: a.requests.filter((q) => q.status === 'pending') } : a));
    if (ids.length === 0 || qaSawAnswer()) return;
    const r = await apiSawPlanRequests(link.memberKey, ids);
    // quiet: not being able to tell the gym only means the answer shows once more next time.
    if (!r.ok && 'error' in r && r.error.kind !== 'offline' && r.error.kind !== 'timeout') console.warn('[ForgeErr] plan request: seen', r.error);
  };

  const small = { fontFamily: type.body, fontSize: type.size.sub, color: color.inkSecondary, lineHeight: 20 } as const;
  const pending = answer.requests.filter((r) => r.status === 'pending');
  const decided = answer.requests.filter((r) => r.status !== 'pending');
  const plan = answer.plans.find((p) => p.id === planId) ?? null;
  const sheetOnline = renewSheetOnline(renewInfo, answer.plans);
  const renewSay = renewSheetWords(sheetOnline, renewInfo?.how ?? null, plan, payNow);
  const pays = renewInfo?.pays ?? [];
  const priceOf = (id: string | null | undefined): number | null => answer.plans.find((p) => p.id === id)?.priceP ?? null;

  const cells = cursor ? monthGrid(cursor.y, cursor.m) : [];
  const lastStart = lastStartDay(today);
  const t = fromISO(today);
  const atFirstMonth = cursor != null && cursor.y === t.getFullYear() && cursor.m === t.getMonth();
  const step = (delta: number): void => {
    if (!cursor) return;
    const d = new Date(cursor.y, cursor.m + delta, 1);
    setCursor({ y: d.getFullYear(), m: d.getMonth() });
  };
  const pauseHint = from && to ? null : from ? W.pickEnd : W.pickStart;

  return (
    <View style={{ gap: space.sm, marginTop: space.sm }}>
      {decided.map((r) => (
        <Text key={r.id} style={{ ...small, color: r.status === 'approved' ? color.goodText : color.inkSecondary }}>
          {requestLine(r, today)}
        </Text>
      ))}
      {decided.length > 0 ? <GhostButton label={W.gotIt} onPress={() => void gotIt()} /> : null}
      {pending.map((r) => {
        const pay = r.kind === 'renew' ? renewPayFor(r.id, pays) : null;
        const next = r.kind === 'renew' ? renewPayNext(pay, renewInfo, priceOf(r.planId)) : ({ kind: 'none' } as const);
        return (
        <View key={r.id} style={{ gap: space.xs }}>
          <Text style={small}>{requestLine(r, today, pay)}</Text>
          {next.kind === 'link' && pay ? <NamedGhost testID="plan-request-panel-pay-online" label={renewPayButton('link', pay.amountP)} onPress={() => void openPay(r.id, pay)} disabled={asking !== null} /> : null}
          {next.kind === 'upi' ? (
            <>
              <NamedGhost testID="plan-request-panel-pay-upi" label={renewPayButton('upi', next.pay.amountP)} onPress={() => void openPay(r.id, next.pay)} disabled={asking !== null} />
              <NamedGhost testID="plan-request-panel-i-paid" label={W.iPaid} onPress={() => void saidPaid(r.id, next.pay)} />
            </>
          ) : null}
          {next.kind === 'start' && renewInfo?.how ? (
            <NamedGhost
              testID="plan-request-panel-pay-start"
              label={asking?.id === r.id && asking.what === 'pay' ? 'Opening…' : renewPayButton(renewInfo.how, priceOf(r.planId) ?? 0)}
              onPress={() => void startPay(r.id)}
              disabled={asking !== null}
            />
          ) : null}
          {payProblem?.id === r.id ? <Text style={{ ...small, color: color.criticalText }}>{payProblem.text}</Text> : null}
          <NamedGhost
            testID="plan-request-panel-take-back"
            label={asking?.id === r.id && asking.what === 'back' ? W.takingBack : W.takeBack}
            onPress={() => void takeBack(r.id, pay != null && (pay.status === 'paid' || pay.said))}
            disabled={asking !== null}
          />
        </View>
        );
      })}
      {backLine ? (
        <Text
          accessibilityLiveRegion="polite"
          style={{ ...small, color: backLine.result === 'failed' ? color.criticalText : color.ink }}
          testID="plan-request-panel-taken-back"
        >
          {backLine.text}
        </Text>
      ) : null}
      {buttons.pause ? <GhostButton label={W.pauseButton} onPress={openPause} /> : null}
      {pausedNow && !buttons.pause ? (
        <NamedGhost
          testID="plan-paused-message"
          label={W.pauseMessage}
          onPress={() => {
            setTalkDraft(pauseMessageText(pausedNow, today));
            router.push('/shop/message');
          }}
        />
      ) : null}
      {buttons.renew ? <GhostButton label={renew.button} onPress={openRenew} /> : null}

      <Sheet
        visible={open === 'pause'}
        title={W.pauseTitle}
        subtitle={W.pauseHelp}
        onClose={close}
        footer={<PrimaryButton label={W.send} onPress={() => void send()} loading={sending} disabled={!from || !to} testID="plan-request-panel-send" />}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Pressable onPress={() => !atFirstMonth && step(-1)} disabled={atFirstMonth} hitSlop={10} accessibilityRole="button" accessibilityLabel="Previous month" style={{ padding: space.sm }} testID="plan-request-panel-previous-month">
            <Icon name="chevron-left" size={20} color={atFirstMonth ? color.inkFaint : color.ink} />
          </Pressable>
          <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink }}>
            {cursor ? monthTitle(`${cursor.y}-${String(cursor.m + 1).padStart(2, '0')}`) : ''}
          </Text>
          <Pressable onPress={() => step(1)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Next month" style={{ padding: space.sm }} testID="plan-request-panel-next-month">
            <Icon name="chevron-right" size={20} color={color.ink} />
          </Pressable>
        </View>
        <View style={{ flexDirection: 'row' }}>
          {WEEKDAYS.map((w, i) => (
            <Text key={i} style={{ flex: 1, textAlign: 'center', fontFamily: type.bodySemi, fontSize: type.size.caption, color: color.inkMuted }}>
              {w}
            </Text>
          ))}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {cells.map((iso, i) => {
            if (!iso) return <View key={i} style={{ width: `${100 / 7}%`, height: 44 }} />;
            // A start must be today..today+90; an end may run later (up to the server's 365 days).
            const disabled = iso < today || (!from || to ? iso > lastStart : false);
            const ends = iso === from || iso === to;
            const inside = from != null && to != null && iso > from && iso < to;
            return (
              <View key={iso} style={{ width: `${100 / 7}%`, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                <Pressable
                  onPress={() => {
                    const next = tapPauseDay(from, to, iso);
                    setFrom(next.from);
                    setTo(next.to);
                    setProblem(null);
                  }}
                  disabled={disabled}
                  accessibilityRole="button"
                  accessibilityState={{ selected: ends || inside, disabled }}
                  accessibilityLabel={iso}
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: radius.pill,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: ends ? color.accent : inside ? color.surfaceSunken : 'transparent',
                    borderWidth: iso === today && !ends ? 1 : 0,
                    borderColor: color.borderStrong,
                  }}
                  testID="plan-request-panel-button"
                >
                  <Text style={{ fontFamily: ends ? type.bodyBold : type.bodyMedium, fontSize: type.size.sub, color: ends ? color.onAccent : disabled ? color.inkFaint : color.ink }}>
                    {Number(iso.slice(8, 10))}
                  </Text>
                </Pressable>
              </View>
            );
          })}
        </View>
        {from && to ? (
          <Text style={{ ...small, color: color.ink }}>
            {requestWhat({ id: '', kind: 'freeze', from, to, planName: null, status: 'pending', startsOn: null, endsOn: null }, today)}
          </Text>
        ) : null}
        {problem ? <Text style={{ ...small, color: color.criticalText }}>{problem}</Text> : pauseHint ? <Text style={small}>{pauseHint}</Text> : null}
      </Sheet>

      <Sheet
        visible={open === 'renew'}
        title={renew.title}
        subtitle={renewSay.help}
        onClose={close}
        footer={answer.plans.length > 0 ? <PrimaryButton label={renewSay.button} onPress={() => void send()} loading={sending} disabled={!plan} testID="plan-request-panel-send-2" /> : undefined}
      >
        {answer.plans.length === 0 ? <Text style={small}>{W.noPlans}</Text> : null}
        {answer.plans.map((p) => (
          <NamedRow key={p.id} testID={`plan-request-panel-plan-${p.id}`} label={p.name} value={renewPlanValue(p, sheetOnline)} selected={p.id === planId} onPress={() => setPlanId(p.id)} />
        ))}
        {renewSay.payNowLabel ? (
          <View style={{ gap: space.xs, marginTop: space.sm }}>
            <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.caption, color: color.inkMuted, letterSpacing: 0.6, textTransform: 'uppercase' }}>{W.howYouPay}</Text>
            <NamedRow testID="plan-request-panel-pay-now" label={renewSay.payNowLabel} selected={payNow} onPress={() => setPayNow(true)} />
            <NamedRow testID="plan-request-panel-pay-at-desk" label={W.payAtDesk} selected={!payNow} onPress={() => setPayNow(false)} />
            <Text style={small}>{W.noJoiningFee}</Text>
          </View>
        ) : null}
        {problem ? <Text style={{ ...small, color: color.criticalText }}>{problem}</Text> : null}
      </Sheet>
    </View>
  );
}

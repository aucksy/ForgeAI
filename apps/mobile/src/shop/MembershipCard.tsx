/**
 * "My membership" (OWNER-INBOX #6): the member's plan from the gym's own records, at the top of the
 * gym's Shop and in Settings → Your gym. Read on every visit; the last answer is kept on the phone
 * so it still shows at the gym with no signal. Hidden until the server has 0023 (and on any answer
 * it can't read), so nothing half-working is ever on screen. Words: membership.ts (tested).
 * "Show my workouts to the desk" (#49 step 1) was removed 2 Nov 2026 (R-279): the workout offer (#49 step 2,
 * offerActions.ts) adds the free days by itself, so the desk code was not needed any more.
 */
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, Pressable, Text, View } from 'react-native';

import { Card, PrimaryButton, Skeleton } from '@/components/ui';
import { HelpVideoRow } from '@/components/HelpVideoRow';
import { JoinGymCard } from '@/components/settings/JoinGymCard';
import { NamedGhost } from './VerifyMembership';
import { TextLink } from '@/onboarding/components/WelcomeParts';
import { GYM_FIRST_WORDS } from '@/onboarding/gymFirst';
import { pendingGymWords } from '@/onboarding/pendingGym';
import { adultHere, askDeskFromTab, askWhenDrawn, forgetJoinedHeld, tryAnotherNumber } from '@/onboarding/gymFirstApi';
import { clockTime } from '@/lib/date';
import { FRESH, isFresh } from '@/lib/freshness';
import { joinVideoOnMembership, joinWordsOnMembership } from '@/lib/helpVideos';
import { color, radius, space, type } from '@/theme/tokens';

import { deskLink, deskMessage, FRONT_DESK_WORDS, type Desk, type DeskWhy } from './frontDesk';
import { COME_BACK_WORDS } from './comeBack';
import { DESK_DECLINED_WORDS, deskAskLines, deskAskOffered, deskAskStep, deskAskWaiting, deskDeclinedButtons, deskTryAgainStep } from './deskAskCard';
import { gymLetGo } from './gymActions';
import { apiDeskRead, apiMembership, apiPlanRequests, apiRelink, apiReportRequests } from './gymApi';
import { askEarly } from './gymEarly';
import { beginGymJob } from './gymJob';
import { refreshGymReminders } from './gymReminders';
import { GymReportPanel } from './GymReportPanel';
import { keptLine, membershipView, staleAfterVerify, type MembershipAnswer, type MembershipTone } from './membership';
import { apiPayMine, apiRenewInfo } from './memberPayApi';
import { keepMembership, keepPlanRoom, readKeptMembership } from './membershipKept';
import { AGE_LINE_MS, MEMBERSHIP_WAIT_HEIGHT, ageRoom, membershipPanels, membershipPlace } from './membershipPlace';
import { membershipShown } from './membershipShown';
import { QA_MEMBERSHIP_NOTE, qaMembershipAnswer, qaMembershipOn } from './membershipQa';
import { newestOnly, watchComeBack } from './membershipRecheck';
import { PlanRequestPanel } from './PlanRequestPanel';
import { PlanRoom } from './PlanRoom';
import { useGymLook, useGymPageShown, useReportReady } from './gymSectionReady';
import { isNoPlanYet } from './planRequest';
import { MembershipPayPanel } from './PayPanel';
import type { GymLink } from './types';
import { WholeWordsText } from '@/components/WholeWordsText';

type Shown = { answer: MembershipAnswer; keptAt: number | null } | null;

/**
 * R-950 (G): "My membership", and when the gym's list does not know her number yet, one try to link the number she
 * proved on "not on the list" (member_relink: the desk may have added it since). Linked = read once more. So she never
 * sends a second WhatsApp message. Only for those two answers: a linked member never writes here.
 */
async function readMembership(key: string): ReturnType<typeof apiMembership> {
  const r = await apiMembership(key);
  if (!r.ok || r.data.ok || (r.data.problem !== 'NO_PHONE' && r.data.problem !== 'NOT_ON_ROSTER')) return r;
  return (await apiRelink(key)) ? apiMembership(key) : r;
}

/**
 * R-950: "Contact the front desk" (WhatsApp, the ready message) or "Call the front desk" (the dialer). R-1014: the
 * message matches the card (plan ended: renew; declined; no plan yet: join).
 */
function openDesk(desk: Desk, gymName: string, name: string, why: DeskWhy): void {
  Linking.openURL(deskLink(desk, deskMessage(why, gymName, name, ''))).catch((e: unknown) => console.warn('[gym] the front desk link did not open', e));
}

/** TF-121: what kind of answer is kept, for the offline log line (never a name, number or date). */
function answerKind(a: MembershipAnswer): string {
  if (a.ok) return a.current ? 'plan' : 'no plan';
  if (a.joinDeclined) return 'declined';
  if (a.joinWaiting) return 'waiting';
  return a.problem;
}

/** R-1287: the parts of a member's card ask together with the plan. A pass has no plan to renew. */
function askMoneyEarly(key: string, pass: boolean): void {
  if (!pass) {
    askEarly('plan', key, () => apiPlanRequests(key));
    askEarly('renewInfo', key, () => apiRenewInfo(key));
  }
  askEarly('report', key, () => apiReportRequests(key));
  askEarly('pay', key, () => apiPayMine(key));
}

const toneColor =(t: MembershipTone): string => (t === 'good' ? color.goodText : t === 'soon' ? color.warning : t === 'ended' ? color.criticalText : color.inkSecondary);

/**
 * `refreshKey`: R-966 (F359) the Gym tab's pull counter: each pull re-reads the plan (and R-950's relink try), so a
 * plan the desk just sold shows without leaving the tab. Coming back to the app also re-reads (watchComeBack).
 */
export function MembershipCard({ link, refreshKey = 0 }: { link: GymLink; refreshKey?: number }) {
  const router = useRouter();
  const [shown, setShown] = useState<Shown>(null);
  // R-966: a come-back from the background (WhatsApp, the home screen) while the Gym tab is open re-reads too.
  const [comeBacks, setComeBacks] = useState(0);
  // R-966 G2: a pull, a come-back and the tab focus can overlap; only the newest read is drawn.
  const latest = useRef(newestOnly());
  // 1b (design E9, E12): the desk-request card's "Try again" (one at a time) and the line its answer shows; an answer
  // that changes the card ('in', declined, closed) reads the card again, counted like a pull.
  const [tries, setTries] = useState(0);
  const [deskReading, setDeskReading] = useState(false);
  const [deskLine, setDeskLine] = useState<string | null>(null);
  const deskBusy = useRef(false);
  // join-one-journey B5 (S15): "Ask the desk to add me" on the plain "not on the list" card: adults only (no ask until
  // the age is read), one at a time, and the words of an answer that leaves this card up.
  const [adult, setAdult] = useState(false);
  const [deskSending, setDeskSending] = useState(false);
  const [askNote, setAskNote] = useState<{ line: string; blocked: boolean } | null>(null);
  const deskSendBusy = useRef(false);
  // 1b (E11 build): "Join a different gym" under the closed-request card opens the join card there (as the door does).
  const [otherOpen, setOtherOpen] = useState(false);
  // R-966 G5: a pull or a come-back is a re-check, not a new visit: what shows stays up while it re-reads.
  const asked = useRef({ refreshKey, comeBacks, tries });
  // D9: the Gym part waits for the first answer (an answer, a kept copy, hidden or failed all count).
  const [answered, setAnswered] = useState(false);
  // R-1287: the page opens with "Renew my plan" and a fee in this card: with a kept plan they are asked at once, and the
  // picture waits for them (gymEarly.ts). Reported before 'membership', so the page never opens between the two.
  // With the place of the plan's buttons known (`planRoom`, from the visit before) nothing moves when they come, so the
  // page does not wait.
  const [moneyAsked, setMoneyAsked] = useState(false);
  const [planRoom, setPlanRoom] = useState(0);
  useReportReady('money', !moneyAsked);
  useReportReady('membership', answered);
  // R-1287: a visit without a new focus (back from Leaderboard, a tap on a push of the gym) reads again, like a pull.
  const look = useGymLook();
  useEffect(() => {
    if (look > 0) setTries((n) => n + 1);
  }, [look]);
  // R-1287: the gym has not answered this read: there is no internet, or it takes longer than AGE_LINE_MS.
  const [noAnswer, setNoAnswer] = useState<'offline' | 'slow' | null>(null);
  const firstRead = useRef(true);
  // R-1287: the read before this one ended with no card: no grey card for it now. / The place of the age line (its
  // empty lines) once a kept copy was drawn. / The grey card was here in this visit: its place keeps its height.
  const noCard = useRef(false);
  const lineRoom = useRef<string | null>(null);
  const greyHere = useRef(false);
  // Another gym (or a rejoin) on a screen that stays open: never keep the last member's plan.
  const [forMember, setForMember] = useState(link.memberId);
  if (forMember !== link.memberId) {
    setForMember(link.memberId);
    setAnswered(false);
    setNoAnswer(null);
    setShown(null);
    setOtherOpen(false);
    setAskNote(null);
    setPlanRoom(0);
    lineRoom.current = null;
  }

  useFocusEffect(
    useCallback(() => {
      let live = true;
      const recheck = asked.current.refreshKey !== refreshKey || asked.current.comeBacks !== comeBacks || asked.current.tries !== tries;
      asked.current = { refreshKey, comeBacks, tries };
      const first = firstRead.current;
      firstRead.current = false;
      if (!recheck) greyHere.current = false;
      setAnswered(false);
      const slow = setTimeout(() => setNoAnswer((n) => n ?? 'slow'), AGE_LINE_MS);
      // 1b: a fresh read replaces the last "Try again" line.
      setDeskLine(null);
      setAskNote(null);
      // R-917: back from the verify screen, a "Verify your membership" from before never stays up (staleAfterVerify).
      // R-966 G5: not on a pull or a come-back (the card would blink off, and stay off with no signal).
      if (!recheck) setShown((s) => (s && staleAfterVerify(s.answer) ? null : s));
      const mine = latest.current.next();
      const stillMine = beginGymJob(link.memberKey); // R-1132: the answer is kept only for this phone, account and gym
      roomMine.current = stillMine;
      void (async () => {
        const kept = await readKeptMembership(link.memberId);
        const keptOk = kept && !staleAfterVerify(kept.answer) ? kept : null;
        if (live && keptOk) {
          setShown((s) => s ?? { answer: keptOk.answer, keptAt: keptOk.at });
          if (first) {
            setAnswered(true); // R-1287: the page opens from the phone's copy; a later visit waits for the gym
            if (keptOk.answer.ok) {
              if (keptOk.planRoom > 0 && !keptOk.answer.pass) setPlanRoom(keptOk.planRoom);
              else setMoneyAsked(true);
              askMoneyEarly(link.memberKey, !!keptOk.answer.pass);
            }
          }
        }
        const r = await readMembership(link.memberKey);
        if (!live || !latest.current.isNewest(mine)) return;
        // D9: the answer below (shown, hidden or failed) is the first answer; drawn in the same update.
        setAnswered(true);
        setMoneyAsked(false);
        // R-1014, QA builds only: the phone tests' made-up answer (declined, waiting, no plan). Kept like a real one,
        // so the offline test sees the real kept path ("No internet. As of ..."); with no signal the kept copy shows.
        // The next real answer online (after mship=off) replaces it.
        const qaAnswer = qaMembershipAnswer(link.gymName);
        const noSignal = !r.ok && !('missing' in r) && (r.error.kind === 'offline' || r.error.kind === 'timeout');
        clearTimeout(slow);
        setNoAnswer(noSignal ? 'offline' : null);
        if (qaAnswer && !noSignal) {
          setShown({ answer: qaAnswer, keptAt: null });
          void keepMembership(link.memberId, qaAnswer, { quiet: true, stillMine });
          return;
        }
        if (r.ok) {
          // F123: QA builds only - the device UAT's stand-in pass until the server has 0055 (membership.ts).
          // R-917: QA builds only - after the made-up "found" verify, a stand-in plan (the server never heard of it).
          // TF-121: the same rule as every other writer of the kept copy (membershipShown.ts).
          const answer = membershipShown(r.data, link);
          setShown({ answer, keptAt: null });
          // F477: the tab shows her plan, so a later scan of the QR is a check-in.
          if (answer.ok) void forgetJoinedHeld(link.joinCode);
          // R-86: the gym reminders follow the plan (a renewal cancels "ends soon").
          // R-1099 F445 (design W6, W9): read on the Gym tab itself, so no Workout tab card (quiet).
          void keepMembership(link.memberId, answer, { quiet: true, stillMine }).then(() => refreshGymReminders());
        } else if ('missing' in r) {
          setShown(null);
        } else if (r.error.kind === 'BAD_KEY') {
          // join-one-journey F475: the gym removed this join: the phone lets it go, and the tab shows its join screen
          // with the reason.
          console.log('[gym] membership: the gym no longer knows this phone');
          setShown(null);
          gymLetGo(link.memberKey);
        } else if (keptOk && (r.error.kind === 'offline' || r.error.kind === 'timeout')) {
          // TF-121: one line a no-signal read, so a phone test's log says which branch ran (no member data).
          console.log(`[gym] membership offline: kept line shown (kept ${answerKind(keptOk.answer)})`);
          setShown({ answer: keptOk.answer, keptAt: keptOk.at });
        } else if (recheck && (r.error.kind === 'offline' || r.error.kind === 'timeout')) {
          // R-966 G5: a re-check with no signal leaves what shows (the last answer) as it is.
          console.log(`[gym] membership offline: left as it is (kept ${kept ? answerKind(kept.answer) : 'none'})`);
          return;
        } else {
          if (r.error.kind === 'offline' || r.error.kind === 'timeout') console.log('[gym] membership offline: nothing (none kept)');
          // Not a network problem (an answer it can't read): a kept
          // plan would be wrong under "No internet", so nothing shows.
          if (r.error.kind !== 'offline' && r.error.kind !== 'timeout') console.warn('[ForgeErr] membership', r.error);
          setShown(null);
        }
      })();
      return () => {
        live = false;
        clearTimeout(slow);
      };
    }, [link.memberId, link.memberKey, refreshKey, comeBacks, tries]),
  );
  // Read on every visit: Profile may have changed the age.
  useFocusEffect(
    useCallback(() => {
      let live = true;
      void adultHere().then((yes) => {
        if (live) setAdult(yes);
      });
      return () => {
        live = false;
      };
    }, []),
  );
  useFocusEffect(
    useCallback(() => watchComeBack(AppState, () => setComeBacks((n) => n + 1)), []),
  );

  /**
   * 1b (design E9, E12, W9): "Try again" on the desk-request card: one fresh read of her request (apiDeskRead; a second
   * tap while it runs does nothing). In -> the card reads again and shows her plan here (no Workout tab card, W9);
   * declined or closed -> the card reads again; not yet or offline -> its line in place of the waiting line.
   */
  const deskTryAgain = async (): Promise<void> => {
    if (deskBusy.current) return;
    deskBusy.current = true;
    setDeskReading(true);
    setDeskLine(null);
    try {
      const step = deskTryAgainStep(await apiDeskRead(link.memberKey));
      // F475: the gym removed this join: the tab shows its join screen with the reason.
      if (step.gone) return gymLetGo(link.memberKey);
      if (step.reload) setTries((n) => n + 1);
      else setDeskLine(step.line);
    } finally {
      deskBusy.current = false;
      setDeskReading(false);
    }
  };
  /**
   * join-one-journey B5 (S15): "Ask the desk to add me": every answer shows (deskAskStep). A sent request takes the
   * card's place at once and is kept, so it shows also when the read after it finds no signal, and the next open can
   * say that the desk added her (deskAskFront). A second tap while it runs does nothing.
   */
  const askTheDesk = async (): Promise<void> => {
    if (deskSendBusy.current) return;
    deskSendBusy.current = true;
    setDeskSending(true);
    setAskNote(null);
    try {
      const r = await askDeskFromTab();
      if (!r) return;
      const step = deskAskStep(r, link.gymName, Date.now());
      if (step.gone) return gymLetGo(link.memberKey);
      if (step.line) setAskNote({ line: step.line, blocked: step.blocked });
      if (step.answer) {
        // A read that started before the request never puts the old card back.
        latest.current.next();
        setShown({ answer: step.answer, keptAt: null });
        await keepMembership(link.memberId, step.answer, { quiet: true });
      }
      if (step.reload) setTries((n) => n + 1);
      if (r.ok && !r.linked) askWhenDrawn();
    } finally {
      deskSendBusy.current = false;
      setDeskSending(false);
    }
  };
  // 1b (design E12): "Use a different number": the verify screen at its number step; found there -> back to this tab.
  const otherNumber = (): void => {
    tryAnotherNumber();
    router.push('/verify-gym?from=gym' as never);
  };

  const roomMine = useRef<ReturnType<typeof beginGymJob> | null>(null);
  const keepRoom = (height: number): void => {
    if (roomMine.current) void keepPlanRoom(link.memberId, height, roomMine.current);
  };

  const pageShown = useGymPageShown();
  const shownKind = shown == null ? 'nothing' : shown.keptAt != null ? 'kept' : 'fresh';
  if (answered) noCard.current = shown == null;
  const place = membershipPlace({
    shown: shownKind,
    answered: answered || noCard.current,
    gateOpen: pageShown,
    sinceAskMs: noAnswer === 'slow' ? AGE_LINE_MS : 0,
    offline: noAnswer === 'offline',
    freshCopy: isFresh(shown?.keptAt, Date.now(), FRESH.gymFacts),
    lineKept: lineRoom.current != null,
    buttonsKept: planRoom > 0,
  });
  // "No internet. As of ...": the words stand in the kept place of the plan's buttons. With no such place, an empty line
  // is there from the start, so "Check in" stays where it is when the words come.
  const ageWords = shown?.keptAt != null ? keptLine(shown.keptAt, Date.now(), clockTime) : null;
  if (ageWords != null && planRoom === 0) lineRoom.current = ageRoom(ageWords);
  const age = place.ageLine === 'words' ? ageWords : null;
  const panels = membershipPanels({
    shown: shownKind,
    member: shown != null && shown.answer.ok,
    pass: shown != null && shown.answer.ok && !!shown.answer.pass,
  });

  // R-1287: nothing kept and no answer yet: a grey card holds the place above "Check in".
  if (place.card === 'grey') {
    greyHere.current = true;
    return (
      <View testID="membership-wait" collapsable={false} style={{ marginBottom: space.md }}>
        <Skeleton width="100%" height={MEMBERSHIP_WAIT_HEIGHT} radius={radius.lg} />
      </View>
    );
  }
  if (!shown) return null;
  const v = membershipView(shown.answer);
  const deskWaiting = deskAskWaiting(shown.answer);
  const declined = deskDeclinedButtons(shown.answer);
  return (
    // 1b (design E12): the waiting card's test name sits on a wrapper (Card takes none); never folded away by Android.
    <View testID={deskWaiting ? 'gym-desk-ask-card' : undefined} collapsable={false} style={greyHere.current ? { minHeight: MEMBERSHIP_WAIT_HEIGHT + space.md } : undefined}>
    <Card style={{ gap: space.xs, marginBottom: space.md }}>
      <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.caption, color: color.accentBright, letterSpacing: 1.4, textTransform: 'uppercase' }}>
        My membership
      </Text>
      <WholeWordsText accessibilityRole="header" style={{ fontFamily: type.heading, fontSize: v.big ? type.size.h2 : type.size.h3, color: color.ink }}>
        {v.title}
      </WholeWordsText>
      {v.when ? <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: toneColor(v.tone) }}>{v.when}</Text> : null}
      <View style={{ gap: 2, marginTop: space.xs }}>
        {deskAskLines(shown.answer, v.lines, deskLine).map((line) => (
          <Text key={line} style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkSecondary, lineHeight: 20 }}>
            {line}
          </Text>
        ))}
        {qaMembershipOn() ? <Text style={{ fontFamily: type.body, fontSize: type.size.caption, color: color.inkMuted }}>{QA_MEMBERSHIP_NOTE}</Text> : null}
        {place.ageLine === 'words' || place.ageLine === 'empty' ? (
          <Text
            accessibilityElementsHidden={age == null}
            importantForAccessibility={age == null ? 'no-hide-descendants' : 'auto'}
            style={{ fontFamily: type.body, fontSize: type.size.caption, color: color.inkMuted, marginTop: space.xs }}
          >
            {age ?? lineRoom.current}
          </Text>
        ) : null}
      </View>
      {/* R-917 (D, F326): the gym has no number for this member yet: "Verify with WhatsApp" opens the verify screen. */}
      {/* R-872: the round help button no longer floats over this button: the tab bar keeps a clear strip for it. */}
      {v.action === 'verify' ? (
        <View style={{ marginTop: space.sm }}>
          <PrimaryButton label={GYM_FIRST_WORDS.verifyButton} onPress={() => router.push('/verify-gym?from=gym' as never)} testID="membership-verify" />
        </View>
      ) : null}
      {/* join-one-journey B5 (S15): the number is not on the list, or the list has another name for it: verify another
          number; under it, for adults, "Ask the desk to add me" with what it sends (the verify screen's words). */}
      {askNote ? (
        <Text accessibilityLiveRegion="polite" style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.ink, lineHeight: 20 }} testID="membership-ask-note">
          {askNote.line}
        </Text>
      ) : null}
      {v.action === 'verifyAgain' ? (
        <View style={{ marginTop: space.sm }}>
          <PrimaryButton label={GYM_FIRST_WORDS.verifyButton} onPress={() => router.push('/verify-gym?from=gym' as never)} testID="membership-verify-again" />
        </View>
      ) : null}
      {deskAskOffered(shown.answer, adult) && !askNote?.blocked ? (
        <View style={{ marginTop: space.xs, gap: space.xs }}>
          <NamedGhost label={deskSending ? FRONT_DESK_WORDS.sending : FRONT_DESK_WORDS.askDesk} disabled={deskSending} onPress={() => void askTheDesk()} testID="membership-ask-desk" />
          <Text style={{ fontFamily: type.body, fontSize: type.size.caption, color: color.inkMuted, textAlign: 'center' }}>{FRONT_DESK_WORDS.askWhat(shown.answer.gymName)}</Text>
        </View>
      ) : null}
      {/* 1b (design E12, F426): her desk request waits: ONE card, with "Refresh" (R-1103 #5) and the small "Use a different number". */}
      {deskWaiting ? (
        <View style={{ marginTop: space.sm, gap: space.xs }}>
          <PrimaryButton
            label={deskReading ? COME_BACK_WORDS.refreshing : COME_BACK_WORDS.refresh}
            disabled={deskReading}
            onPress={() => void deskTryAgain()}
            testID="gym-desk-ask-try-again"
          />
          <Pressable
            onPress={otherNumber}
            accessibilityRole="button"
            accessibilityLabel={FRONT_DESK_WORDS.useAnother}
            hitSlop={8}
            style={{ minHeight: 48, justifyContent: 'center', alignSelf: 'center' }}
            testID="gym-desk-ask-other-number"
          >
            <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.accent }}>{FRONT_DESK_WORDS.useAnother}</Text>
          </Pressable>
        </View>
      ) : null}
      {/* 1b (E11 build): the desk closed her request and the gym takes members online: "Become a member" opens the
          verify screen (a fresh WhatsApp proof), whose closed view then opens the join page; the small line says so. */}
      {declined.become ? (
        <View style={{ marginTop: space.sm, gap: space.xs }}>
          <PrimaryButton label={FRONT_DESK_WORDS.become} onPress={() => router.push('/verify-gym?from=gym' as never)} testID="gym-desk-declined-become" />
          <Text style={{ fontFamily: type.body, fontSize: type.size.caption, color: color.inkMuted, textAlign: 'center' }}>{DESK_DECLINED_WORDS.verifyFirst}</Text>
        </View>
      ) : null}
      {/* F150: "Pause my plan" / "Renew my plan" - only for a member the gym's list knows, and only
          once the server has 0044 (the panel hides itself until then). Not on a kept (offline) plan. */}
      {/* F123: not for a pass member (FITPASS, cultpass...): there is no plan to pause or renew. */}
      {shown.answer.ok && panels.plan ? <PlanRequestPanel link={link} hasCurrentPlan={shown.answer.current != null} noPlanYet={isNoPlanYet(shown.answer)} room={planRoom} onHeight={keepRoom} /> : null}
      {/* R-1287: until the gym answers, a grey place as high as the buttons of the visit before. */}
      {shownKind === 'kept' && shown.answer.ok && planRoom > 0 ? <PlanRoom height={planRoom} words={place.ageLine === 'inButtons' ? ageWords : null} /> : null}
      {/* R-950: the plan has ended: the front desk, under "Renew my plan" (the gym's own number; none when it saved none). */}
      {v.desk ? (
        <View style={{ marginTop: space.xs }}>
          <NamedGhost
            label={v.desk.whatsApp ? FRONT_DESK_WORDS.contact : FRONT_DESK_WORDS.call}
            onPress={() => v.desk && openDesk(v.desk, shown.answer.gymName, link.name, v.deskWhy ?? 'renew')}
            testID="membership-desk"
          />
        </View>
      ) : null}
      {/* R-1334: how to join, in Hindi, while she is not verified, not found or has no plan yet. */}
      {joinVideoOnMembership(shown.answer) ? (
        <View style={{ marginTop: space.sm }}>
          <HelpVideoRow kind="join" spot="membership" words={joinWordsOnMembership(shown.answer)} />
        </View>
      ) : null}
      {/* F121: "Send your report to the gym?" - only while this gym's desk has asked, and only once
          the server has 0045 (the panel hides itself until then). Not on a kept (offline) plan. */}
      {shown.answer.ok && panels.report ? <GymReportPanel link={link} /> : null}
      {/* F79 (R-328): fees the desk asked this member to pay online (hidden until the server has it). */}
      {shown.answer.ok && panels.pay ? <MembershipPayPanel link={link} /> : null}
      {/* 1b (E11 build): never a dead end: "Join a different gym" (1a's words and test name) opens the join card below. */}
      {declined.otherGym && !otherOpen ? (
        <TextLink label={pendingGymWords(shown.answer.gymName).otherGym} onPress={() => setOtherOpen(true)} testID="gym-door-other-gym" />
      ) : null}
    </Card>
    {/* The join card: a code, the poster or Find my gym all open the join screen's "Switch to / Stay at" choice. */}
    {declined.otherGym && otherOpen ? (
      <View style={{ marginBottom: space.md }}>
        <JoinGymCard scan />
      </View>
    ) : null}
    </View>
  );
}

/**
 * QR self check-in (15 Oct 2026): the screen the gym's check-in poster opens —
 * https://forgeai.aakashpahuja.in/c/RAMS01 scanned with the phone's camera (Android opens the app
 * straight here), or forgeai://c/RAMS01 from the poster link's web page.
 *  - in that gym     → one tap "Check in" (member_check_in, 0015/0016) → "You're checked in at 6:42 pm".
 *    A tap, not at once (review, 15 Oct 2026): a poster link forwarded into a WhatsApp group must
 *    not check in everyone who opens it at home;
 *  - the first time  → asks once for the mobile number the gym has, then one tap "Check in";
 *  - no plan covers today → still checked in, with "Please see the desk" under it;
 *  - not on the gym's list, gym not online, too many tries, offline → plain words, never a dead end;
 *  - in no gym, or another → "Join this gym" (the invite screen; the gym's name is the heading,
 *    audit C9-34), then scan again.
 *  - "You're checked in" then offers the workout (OWNER-INBOX #12 step 1, 18 Oct 2026): "Start <today's
 *    routine>" from the Workout tab's own Today answer, "Back to your workout" when one is open, or
 *    "Add Push Pull Legs" with no routines yet (opens the program, which asks follow or keep).
 *  - another gym's poster makes a new page, and a check-in of another day goes back to "Check in" when the app comes to
 *    the front (R-1142): the page shows only today's check-in at the gym of this poster.
 * The words are all in checkIn.ts (tested); this file only lays them out.
 */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { mobileInput } from '@forgeai/theme';
import { ActivityIndicator, AppState, Text, TextInput, View } from 'react-native';

import { Card, GhostButton, PrimaryButton, Screen } from '@/components/ui';
import { InlineError } from '@/components/ui/InlineError';
import { todayISO } from '@/lib/date';
import { FRESH, isFresh } from '@/lib/freshness';
import { runGuarded } from '@/lib/guardedAction';
import { tell } from '@/lib/tell';
import { color, space, type } from '@/theme/tokens';
import { getTodayPlan } from '@/tracker/services/todayService';
import { startMode, startShownWorkout } from '@/tracker/services/todayStart';
import { openActiveWorkout } from '@/tracker/services/workoutStart';
import { useActiveWorkout } from '@/tracker/store/activeWorkoutStore';

import {
  afterCheckIn,
  ASK_PHONE_TEXT,
  checkInCodeFromUrl,
  checkInErrorText,
  checkInIsOld,
  checkInStanding,
  checkInTitle,
  declinedCheckInText,
  doneDetail,
  doneHeadline,
  isRealFailure,
  mobileDigits,
  notMemberText,
  PLAN_ENDED_TEXT,
  problemText,
  READY_TEXT,
  type AfterCheckIn,
  type CheckInAnswer,
} from './checkIn';
import { joinPathFromCheckIn, previewErrorText, UNLINKED_TEXT, type GymPreview } from './gym';
import { checkInAtGym } from './gymActions';
import { apiMembership, apiPreview } from './gymApi';
import { isJoinDeclined } from './membership';
import { readKeptMembership } from './membershipKept';
import { qaMembershipAnswer } from './membershipQa';
import { useGymShop } from './gymStore';
import { GymNotFoundCard } from './GymNotFoundCard';
import { notePageTook, takePendingCheckIn } from './pendingInvite';
import { takeCheckInNow } from './checkInNow';
import { leave, shopInputStyle } from './ShopParts';
import { useGymHydrated } from './shopSource';
import { BubbleRoom } from '@/components/BubbleRoom';
import { WholeWordsText } from '@/components/WholeWordsText';
import { WithPadDone } from '@/components/NumberPadDone';
import { phoneBoxProps } from '@/components/phoneBox';

type Done = Extract<CheckInAnswer, { ok: true }>;
type Problem = Extract<CheckInAnswer, { ok: false }>;

type View_ =
  | { state: 'ready' }
  | { state: 'working' }
  | { state: 'done'; done: Done }
  | { state: 'ask-phone'; error: string | null }
  | { state: 'problem'; problem: Problem; typed: string | null; declined?: boolean }
  | { state: 'unlinked' }
  | { state: 'failed'; words: string };

type Look = { state: 'loading' } | { state: 'found'; gym: GymPreview } | { state: 'none' } | { state: 'failed'; words: string };

export function CheckInScreen() {
  const params = useLocalSearchParams<{ code?: string | string[]; go?: string | string[] }>();
  // Exactly 6 letters or digits (review, 15 Oct 2026): /c/RAMS01XYZ is not RAMS01's poster.
  const code = checkInCodeFromUrl(`forgeai://c/${Array.isArray(params.code) ? params.code[0] ?? '' : params.code ?? ''}`);
  // R-1142: a poster scanned with the phone's camera while this page is open comes to this same page. Another code makes a
  // new one, so nothing of the first gym stays, and a late answer for it reaches only the page that is gone.
  return <CheckInPage key={code ?? 'none'} code={code} go={params.go} />;
}

function CheckInPage(params: { code: string | null; go?: string | string[] }) {
  const router = useRouter();
  const { code } = params;
  const hydrated = useGymHydrated();
  const link = useGymShop((s) => s.link);
  const standing = code && hydrated ? checkInStanding(link, code) : null;

  const [view, setView] = useState<View_>({ state: 'ready' });
  const [look, setLook] = useState<Look>({ state: 'loading' });
  const [phone, setPhone] = useState('');
  const [next, setNext] = useState<AfterCheckIn>({ kind: 'none' });
  const startGuard = useRef(false);
  /** The phone's day at the tap that started the last check-in. */
  const dayOfRun = useRef('');

  // Checked in: what to do next, from the same Today answer as the Workout tab (#12 step 1).
  const checkedIn = view.state === 'done';
  useEffect(() => {
    if (!checkedIn) return undefined;
    let live = true;
    void (async () => {
      try {
        await useActiveWorkout.getState().hydrate();
        const today = await getTodayPlan(todayISO());
        if (!live) return;
        setNext(
          afterCheckIn({
            resumable: startMode(useActiveWorkout.getState()) === 'resume',
            status: today.status,
            nextId: today.next?.id ?? null,
            nextName: today.next?.name ?? null,
          }),
        );
      } catch (e) {
        // Only the extra button is missing; "Done" still works.
        console.warn('[ForgeErr] check-in: reading today’s workout', e);
      }
    })();
    return () => {
      live = false;
    };
  }, [checkedIn]);

  // R-1142: the page was left open and it is another day now: back to "Check in". The tap stays hers (goFired below).
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active' || !checkInIsOld(checkedIn, dayOfRun.current, todayISO())) return;
      setView({ state: 'ready' });
      setNext({ kind: 'none' });
      setLook({ state: 'loading' });
    });
    return () => sub.remove();
  }, [checkedIn]);

  const goNext = (): Promise<unknown> =>
    runGuarded(
      startGuard,
      async () => {
        // Pushed: opened cold from the poster, the check-in is the only screen, and Back must not close the app.
        if (next.kind === 'program') router.push({ pathname: '/programs/[key]', params: { key: next.programKey } });
        // The workout takes the check-in's place, so Back never shows a stale "Start Push".
        else if (next.kind === 'start' || next.kind === 'resume') {
          await startShownWorkout(router, next.kind === 'start' ? next.routineId : null, () => void openActiveWorkout(router, 'replace'));
        }
      },
      () => void tell('Couldn’t start the workout', 'Please try again.'),
    );

  // This screen is open: a code kept from the welcome flow (app/_layout.tsx) has done its job.
  useEffect(() => {
    notePageTook('c', takePendingCheckIn());
  }, []);

  // R-1014 (lead, 12 Dec 2026): "not on the list" for a person whose join request this gym declined. Her Gym tab's
  // answer (live, else the kept copy; the QA answer in QA builds) says so; then the screen says it kindly, never "Ask the
  // front desk to add it, then tap Check in". Any failure = today's words.
  const joinDeclinedNow = useCallback(async (): Promise<boolean> => {
    if (!link) return false;
    try {
      const qa = qaMembershipAnswer(link.gymName);
      if (qa) return isJoinDeclined(qa);
      const live = await apiMembership(link.memberKey);
      if (live.ok) return isJoinDeclined(live.data);
      // R-763: a kept copy counts only while it is fresh (48 h); an older one = today's words.
      const kept = await readKeptMembership(link.memberId);
      return !!kept && isFresh(kept.at, Date.now(), FRESH.gymFacts) && isJoinDeclined(kept.answer);
    } catch (e) {
      console.warn('[ForgeErr] check-in: reading the join answer', e);
      return false;
    }
  }, [link]);

  const run = useCallback(
    async (typed: string | null) => {
      if (!code) return;
      dayOfRun.current = todayISO();
      setView({ state: 'working' });
      const out = await checkInAtGym(code, typed);
      if (out.kind === 'not-joined' || out.kind === 'unlinked') {
        setView({ state: 'unlinked' });
        return;
      }
      if (out.kind === 'failed') {
        if (isRealFailure(out.error)) console.warn('[ForgeErr] check-in', out.error);
        setView({ state: 'failed', words: checkInErrorText(out.error) });
        return;
      }
      const a = out.answer;
      if (a.ok) setView({ state: 'done', done: a });
      else if (a.problem === 'NO_PHONE') setView({ state: 'ask-phone', error: null });
      else if (a.problem === 'BAD_PHONE') setView({ state: 'ask-phone', error: problemText(a) });
      else if (a.problem === 'TOO_MANY_NUMBERS' && typed !== null) setView({ state: 'ask-phone', error: problemText(a) });
      else if (a.problem === 'NOT_ON_ROSTER' && typed === null && (await joinDeclinedNow())) setView({ state: 'problem', problem: a, typed, declined: true });
      else setView({ state: 'problem', problem: a, typed });
    },
    [code, joinDeclinedNow],
  );

  // R-781: opened by the join screen's "Check in now" (go=1 plus the one-time ticket that tap armed): that tap was the
  // member's, so check in once, at once. A forwarded go=1 link has no ticket and waits for the tap (G5 review).
  const goTicket = useRef<boolean | null>(null);
  if (goTicket.current === null) goTicket.current = takeCheckInNow(code, params.go);
  const goNow = goTicket.current;
  const goFired = useRef(false);
  useEffect(() => {
    if (!goNow || goFired.current || standing !== 'same' || view.state !== 'ready') return;
    goFired.current = true;
    void run(null);
  }, [goNow, standing, view.state, run]);

  // Not in that gym: show which gym the poster is (gym_preview), and offer to join it.
  const ask = useCallback(async () => {
    if (!code) return;
    setLook({ state: 'loading' });
    const r = await apiPreview(code);
    if (!r.ok) setLook({ state: 'failed', words: previewErrorText(r.error) });
    else setLook(r.data ? { state: 'found', gym: r.data } : { state: 'none' });
  }, [code]);
  const needsPreview = standing === 'fresh' || standing === 'other' || view.state === 'unlinked' || (view.state === 'problem' && view.problem.problem === 'OTHER_GYM');
  useEffect(() => {
    if (needsPreview && look.state === 'loading') void ask();
  }, [needsPreview, look.state, ask]);

  // R-77: '/shop' is the gym's tab with a gym joined, Workout without one.
  const done = () => leave(router, '/shop');
  // C6-16: the join screen comes back here after the join, so the member is checked in at once.
  const toJoin = () => code && router.replace(joinPathFromCheckIn(code));
  const sendPhone = () => {
    const d = mobileDigits(phone);
    if (!d) {
      setView({ state: 'ask-phone', error: problemText({ problem: 'BAD_PHONE', gymName: null, phone: null }) });
      return;
    }
    void run(d);
  };

  const gymName = standing === 'same' && link ? link.gymName : look.state === 'found' ? look.gym.gymName : null;

  let body: ReactNode;
  if (!code) {
    body = <NotAGymLink code={null} onShop={done} />;
  } else if (!hydrated) {
    body = <Busy words="Finding your gym…" />;
  } else if (needsPreview) {
    body =
      look.state === 'loading' ? (
        <Busy words="Finding your gym…" />
      ) : look.state === 'failed' ? (
        <Card style={{ gap: space.md }}>
          <InlineError message={look.words} />
          <PrimaryButton label="Try again" onPress={() => void ask()} testID="check-in-screen-try-again" />
        </Card>
      ) : look.state === 'none' ? (
        <NotAGymLink code={code} onShop={done} />
      ) : (
        <Card style={{ gap: space.lg }}>
          <Text accessibilityRole="header" style={heading()}>
            {checkInTitle(look.gym.gymName)}
          </Text>
          <Text style={bodyText()}>
            {view.state === 'unlinked' ? `${UNLINKED_TEXT} ` : ''}
            {notMemberText(standing === 'same' ? 'fresh' : (standing ?? 'fresh'), look.gym.gymName, standing === 'other' && link ? link.gymName : null)}
          </Text>
          <PrimaryButton testID="join-this-gym" label="Join this gym" onPress={toJoin} />
          <GhostButton label="Not now" onPress={done} />
        </Card>
      );
  } else if (view.state === 'ready') {
    body = (
      <Card style={{ gap: space.md }}>
        <Text accessibilityRole="header" style={heading()}>
          {checkInTitle(gymName)}
        </Text>
        <Text style={bodyText()}>{READY_TEXT}</Text>
        <PrimaryButton testID="check-in" label="Check in" onPress={() => void run(null)} />
        <GhostButton label="Not now" onPress={done} />
      </Card>
    );
  } else if (view.state === 'working') {
    body = <Busy words={gymName ? `Checking you in at ${gymName}…` : 'Checking you in…'} />;
  } else if (view.state === 'done') {
    body = (
      <Card style={{ gap: space.md, alignItems: 'center', paddingVertical: space.xl }}>
        <WholeWordsText accessibilityRole="header" accessibilityLiveRegion="polite" style={[heading(), { fontSize: type.size.h2, color: color.good, textAlign: 'center' }]}>
          {doneHeadline(view.done)}
        </WholeWordsText>
        <Text style={[bodyText(), { textAlign: 'center' }]}>{doneDetail(view.done)}</Text>
        {view.done.planOk === false && <InlineError message={PLAN_ENDED_TEXT} />}
        {next.kind === 'program' ? <Text style={[bodyText(), { textAlign: 'center' }]}>{next.line}</Text> : null}
        <View style={{ alignSelf: 'stretch', gap: space.sm }}>
          {next.kind === 'none' ? (
            <PrimaryButton label="Done" onPress={done} testID="check-in-screen-done" />
          ) : (
            <>
              <PrimaryButton label={next.label} icon={next.kind === 'program' ? undefined : 'dumbbell'} onPress={() => void goNext()} testID="check-in-screen-go-next" />
              <GhostButton label="Done" onPress={done} />
            </>
          )}
        </View>
      </Card>
    );
  } else if (view.state === 'ask-phone') {
    body = (
      <Card style={{ gap: space.md }}>
        <Text accessibilityRole="header" style={heading()}>
          {checkInTitle(gymName)}
        </Text>
        <Text style={bodyText()}>{ASK_PHONE_TEXT}</Text>
        <View>
          <Text style={label()}>Your mobile number</Text>
          <WithPadDone screen="check-in">
            {(barId) => (
              <TextInput
                value={phone}
                onChangeText={(t) => {
                  // R-580: the 10 digits, whatever the keyboard or autofill put in (it was cut at 16 characters first).
                  setPhone(mobileInput(phone, t));
                  if (view.error) setView({ state: 'ask-phone', error: null });
                }}
                {...phoneBoxProps()}
                inputAccessoryViewID={barId}
                returnKeyType="go"
                onSubmitEditing={sendPhone}
                placeholder="98290 12345"
                placeholderTextColor={color.inkFaint}
                testID="checkin-phone"
                accessibilityLabel="Your mobile number"
                style={shopInputStyle()}
              />
            )}
          </WithPadDone>
        </View>
        <InlineError message={view.error} />
        <PrimaryButton testID="check-in" label="Check in" onPress={sendPhone} />
      </Card>
    );
  } else if (view.state === 'problem') {
    const p = view.problem;
    body = (
      <Card style={{ gap: space.md }}>
        <Text accessibilityRole="header" style={heading()}>
          {checkInTitle(p.gymName ?? gymName)}
        </Text>
        <Text style={bodyText()}>{view.declined ? declinedCheckInText(p.gymName ?? gymName) : problemText(p, view.typed)}</Text>
        {view.declined ? (
          <PrimaryButton label="Done" onPress={done} testID="check-in-screen-done-2" />
        ) : p.problem === 'NOT_ON_ROSTER' ? (
          <>
            <PrimaryButton testID="check-in" label="Check in" onPress={() => void run(view.typed)} />
            <GhostButton label="Change my number" onPress={() => setView({ state: 'ask-phone', error: null })} />
          </>
        ) : p.problem === 'DESK_CHECK' ? (
          // The same number again: before the desk's yes it waits again; after it, it checks in.
          <PrimaryButton testID="check-in" label="Check in" onPress={() => void run(view.typed)} />
        ) : p.problem === 'TOO_MANY' ? (
          <PrimaryButton testID="check-in" label="Check in" onPress={() => void run(null)} />
        ) : (
          <PrimaryButton label="Done" onPress={done} testID="check-in-screen-done-2" />
        )}
      </Card>
    );
  } else {
    // failed
    body = (
      <Card style={{ gap: space.md }}>
        <Text accessibilityRole="header" style={heading()}>
          {checkInTitle(gymName)}
        </Text>
        <InlineError message={view.state === 'failed' ? view.words : null} />
        <PrimaryButton testID="check-in" label="Check in" onPress={() => void run(null)} />
      </Card>
    );
  }

  return (
    <Screen title="Gym check-in" onBack={done}>
      {body}
      <BubbleRoom />
    </Screen>
  );
}

function Busy({ words }: { words: string }) {
  return (
    <View style={{ alignItems: 'center', gap: space.md, paddingVertical: space.xxl }}>
      <ActivityIndicator color={color.accent} />
      <Text style={quiet()}>{words}</Text>
    </View>
  );
}

// Launch audit 3 Nov 2026 (#8): the same "We couldn't find this gym" page as a join link.
function NotAGymLink({ code, onShop }: { code: string | null; onShop: () => void }) {
  return <GymNotFoundCard code={code} onClose={onShop} />;
}

/** Read when drawn: gym branding repaints the tokens. */
const heading = () => ({ fontFamily: type.heading, fontSize: type.size.h3, color: color.ink }) as const;
const bodyText = () => ({ fontFamily: type.body, fontSize: type.size.sub, color: color.inkSecondary, lineHeight: 20 }) as const;
const quiet = () => ({ fontFamily: type.body, fontSize: type.size.sub, color: color.inkMuted }) as const;
const label = () => ({ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.inkSecondary, marginBottom: space.xs }) as const;

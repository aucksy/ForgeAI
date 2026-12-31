/**
 * Profile → Your data — Phase O2 (W1), Phase 1 packet D.
 *
 * Owner decision D5 = A: "Load demo data" is NOT a member's button. It appears on the welcome
 * screen only. A real member's Profile shows:
 *   Remove demo data → only while the demo is loaded; the member's own workouts stay (DS-06)
 *   Erase all data   → back to a brand-new install (never reseeds), with a confirm that says
 *                      in one line what goes (DS-13) and that Health Connect copies stay (PH-05).
 *                      R-680 (owner, 29 Nov 2026): signed in to a MettleUp account, the member first chooses
 *                      "Start over on this phone" or "Delete my account", each with one plain line; Google
 *                      Drive used here adds "Your backup file in Google Drive stays" (eraseWords.ts).
 *                      Start over sends the latest changes first and says what does not come back.
 *                      A failure says only "Something went wrong." with a "Try again" button (circular arrow)
 *                      (owner: "do not explain to the user what you're doing"); the second failure goes on
 *                      to the welcome screen and the rest is finished at the next start (eraseDevice).
 *                      R-680 fix 1 and 2 (G5 pictures, 30 Nov 2026): one state at a time (eraseCardShows): while
 *                      erasing only "Erasing…", then only the done line; after a failure the two grey lines hide.
 *                      The phone's back button does nothing while the erase runs.
 *
 * HIDDEN SALES SWITCH (for gym sales demos — do not advertise to members): press and HOLD the
 * line "Your training is stored on this phone." under the buttons for 2 seconds. It offers "Load demo
 * data" behind a confirm that says exactly what will be replaced. It is deliberately not a
 * button: nothing on screen hints at it, so no member taps it by curiosity (DS-07 / SH-12).
 */
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { DangerLink, PlainLink } from '@/components/DangerLink';
import { ACCOUNT_WORDS, appleLeftLine, runningPlanStore, type PlanStore } from '@/cloud/accountWords';
import { Card, GhostButton, askConfirm } from '@/components/ui';
import { PressScale } from '@/components/ui/PressScale';
import { Badge } from '@/components/LookBadge';
import { LAST_USER_KEY } from '@/cloud/accountMeta';
import { getMeta } from '@/db';
import { FEATURES } from '@/lib/features';
import { success, thud, warn } from '@/lib/haptics';
import { onIphone } from '@/lib/onIphone';
import { tell } from '@/lib/tell';
import { countOwnWorkouts } from '@/onboarding/db/dataActions';
import { confirmAndRemoveDemo } from '@/onboarding/demoRemoval';
import { eraseGymNote, healthConnectWasUsed } from '@/onboarding/eraseDevice';
import { closeReferrer } from '@/shop/installReferrer';
import {
  ERASE_WORDS,
  eraseCardShows,
  eraseCardState,
  eraseConfirmBody,
  eraseDoneLine,
  eraseNeedsChoice,
  type EraseScope,
} from '@/onboarding/eraseWords';
import { useMemberPlan } from '@/plan/memberPlanStore';
import { buyingLiveHere } from '@/plan/playBilling';
import { useAccount } from '@/store/accountStore';
import { driveUsedOnThisPhone } from '@/store/backupStore';
import { useGymShop } from '@/shop/gymStore';
import { useOnboarding } from '@/onboarding/store/onboardingStore';
import { color, radius, space, type } from '@/theme/tokens';
import { sendFirst } from '@/components/settings/sendFirst';
import { useHoldLeave } from '@/components/settings/SettingsPage';

// Read when drawn: gym branding repaints the tokens.
const caption = () => ({
  fontFamily: type.body,
  fontSize: type.size.caption,
  color: color.inkMuted,
  lineHeight: 16,
  marginTop: space.sm,
}) as const;

/** How long the hidden demo switch must be held. */
export const DEMO_SWITCH_HOLD_MS = 2000;

/** R-680: how long the short done line stays before the welcome screen. */
export const DONE_LINE_MS = 1200;

/**
 * The erase confirm's body: what goes, in one line, plus the Drive file when Drive was used, plus
 * Health Connect when used, plus the gym the member leaves (C6-2: told now, or the next time the
 * app is online). `scope`: the signed-in member's choice (R-680), null when not signed in. PURE.
 */
export function eraseBody(
  healthConnectUsed: boolean,
  gymName: string | null = null,
  opts: { driveUsed?: boolean; scope?: EraseScope | null; hasMedia?: boolean; unsent?: boolean; neverSaved?: boolean; planStore?: PlanStore | null } = {},
): string {
  return eraseConfirmBody({
    scope: opts.scope ?? null,
    // C9-18: AI keys are named only while members can see the coach that uses them.
    withCoach: FEATURES.coach,
    driveUsed: opts.driveUsed === true,
    healthConnectUsed,
    gymNote: eraseGymNote(gymName),
    hasMedia: opts.hasMedia === true,
    unsent: opts.unsent === true,
    neverSaved: opts.neverSaved === true,
    planStore: opts.planStore ?? null,
  });
}

/**
 * R-630: an unfinished under-18 delete is kept in `meta`, which "Erase all data" and "Load demo data" empty; the
 * server would then keep the copy for ever. Try the delete once more. If a part is still to do, ask the member: the
 * reason, what going on means and where to ask later (fresh review 29 Nov 2026: never a refusal with no way on, since
 * the delete may never finish). go = erase or load the demo; else the status line to show for "Wait".
 */
async function under18AskFirst(action: 'erase' | 'demo'): Promise<{ go: true } | { go: false; waits: string }> {
  const { readUnder18Job, runUnder18Job } = await import('@/cloud/under18Run');
  const { eraseAnywayAsk, eraseWaitsForUnder18 } = await import('@/cloud/under18Job');
  const { thisPhoneOs } = await import('@/cloud/under18Ask');
  if (!eraseWaitsForUnder18(await readUnder18Job())) return { go: true };
  await runUnder18Job(useGymShop.getState().link ?? null);
  const ask = eraseAnywayAsk(await readUnder18Job(), action, thisPhoneOs());
  if (!ask) return { go: true };
  const ok = await askConfirm({ title: ask.title, body: ask.body, confirmLabel: ask.confirmLabel, cancelLabel: ask.cancelLabel, destructive: true });
  return ok ? { go: true } : { go: false, waits: ask.waits };
}

/** The hidden demo switch's confirm body: exactly what is replaced. PURE. */
export function loadDemoBody(ownWorkouts: number): string {
  const yours =
    ownWorkouts > 0
      ? `Your ${ownWorkouts} workout${ownWorkouts === 1 ? '' : 's'}, profile, routines, body weight, measurements and photos are deleted`
      : 'Your profile, routines, body weight, measurements and photos are deleted';
  return `Fills the app with a sample member and 13 weeks of made-up training. ${yours} and cannot be brought back.`;
}

export function DataCard() {
  const router = useRouter();
  const demo = useOnboarding((s) => s.demo);
  const loadDemo = useOnboarding((s) => s.loadDemo);
  const erase = useOnboarding((s) => s.erase);
  const refreshDemoFlag = useOnboarding((s) => s.refreshDemoFlag);
  const [working, setWorking] = useState<null | 'demo' | 'erase' | 'remove' | 'saving'>(null);
  // R-704 G5: "Removing…" shows only once the member said yes; behind the question the link keeps its name.
  const [removing, setRemoving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // R-680: after a failure, "Try again" runs the same erase once more (the choice is not asked again).
  // G5 code review fix 3: `phoneTouched` false = only the account delete failed and nothing on the phone was touched,
  // so the card keeps its grey lines and the hidden demo switch.
  const [retry, setRetry] = useState<{ scope: EraseScope | null; phoneTouched: boolean } | null>(null);
  // R-680: the short line shown for a moment once everything is gone, before the welcome screen.
  const [done, setDone] = useState<string | null>(null);
  // G5 code review fix 1: true only while the phone itself is erased, not while the account delete waits for the internet.
  const [erasingPhone, setErasingPhone] = useState(false);
  // R-319 item 5 / R-680: a signed-in member chooses what goes; what the confirm needs is read once, here.
  const [choosing, setChoosing] = useState<{ hc: boolean; driveUsed: boolean; gymName: string | null } | null>(null);
  // A fast double tap must not open two questions (A5 audit): set before the first await.
  const asking = useRef(false);
  // The account is deleted, but MettleUp's link at Apple is not: how she removes it. Kept over "Try again", because the
  // account is not deleted a second time.
  const appleLine = useRef<string | null>(null);

  // A Drive restore or a history import can have replaced demo data with real data
  // since boot; re-read so the badge and the buttons tell the truth.
  useEffect(() => {
    void refreshDemoFlag();
  }, [refreshDemoFlag]);

  // R-680 fix 1 and 2: one state at a time. The done line shows while the erase is still finishing, so it wins.
  const shows = eraseCardShows(eraseCardState({ erasing: working === 'erase', done: done != null, failed: retry != null && retry.phoneTouched }));

  // R-680 fix 1 (critic #11) and G5 code review fix 1: leaving half way is how a half-erased phone happens. While the
  // phone is erased (and while the done line shows, just before the welcome screen) the page holds: the header arrow,
  // the swipe back and the phone's back button do nothing (SettingsPage). The account delete before it is not held,
  // because it can wait long for the internet; the phone part still follows if the member left.
  const holdBack = erasingPhone || done != null;
  useHoldLeave(holdBack);

  const onRemoveDemo = async (): Promise<void> => {
    if (working) return;
    setWorking('remove');
    setProblem(null);
    try {
      // Leave Settings only once the demo is gone (before the navigator unmounts), so the member
      // lands on Workout afterwards — and a failure is said here, on the screen they are on.
      if (await confirmAndRemoveDemo(() => router.dismissTo('/workout'), () => setRemoving(true))) success();
    } catch (e) {
      console.warn('[ForgeErr] remove demo failed', e);
      thud();
      setProblem('Could not remove the demo. Nothing was changed. Please try again.');
    } finally {
      setWorking(null);
      setRemoving(false);
    }
  };

  /**
   * Erase the phone (on "Delete my account", the account is deleted first). `lastTry` = the member's "Try again":
   * what still fails then is finished at the next start, and the welcome screen follows.
   */
  const runErase = async (scope: EraseScope | null, opts: { lastTry?: boolean } = {}): Promise<void> => {
    const lastTry = opts.lastTry === true;
    if (!lastTry) appleLine.current = null;
    setWorking('erase');
    setProblem(null);
    setRetry(null);
    // G5 code review fix 2: a new try never starts in the done state.
    setDone(null);
    let phoneTouched = false;
    let doneScope = scope;
    try {
      // The under-18 question was answered before the first try; "Try again" does not ask it twice.
      if (!lastTry) {
        const first = await under18AskFirst('erase');
        if (!first.go) {
          setProblem(first.waits);
          return;
        }
      }
      if (scope === 'phone-and-account' && useAccount.getState().account != null) {
        // The same delete as Settings → Backup → "Delete my account". It needs the internet: if it
        // fails, nothing is erased, so the member never ends up with an empty phone and a full account.
        const said = await useAccount.getState().deleteAccount();
        if (useAccount.getState().account != null) {
          thud();
          // She closed Apple's screen: the line already says what to tap, so no "Try again".
          if (said === ACCOUNT_WORDS.appleClosed) {
            setProblem(said);
            return;
          }
          setProblem(ERASE_WORDS.accountNotDeleted);
          setRetry({ scope, phoneTouched: false });
          return;
        }
        // R-704 (G2): the server kept the sign-in because the gym also uses it, so "Your account is deleted."
        // would not be true; "This phone is cleared." is.
        // An Apple line can follow the kept words.
        if (said.startsWith(ACCOUNT_WORDS.deletedKeptSignIn)) doneScope = 'phone';
        appleLine.current = useAccount.getState().lastDeleteAppleLeft ? appleLeftLine(onIphone()) : null;
      }
      // Audit H1: leave Settings only once the erase is over (just before the navigator unmounts,
      // so a re-onboarded member lands on Workout, not here). All gone: the short done line first.
      const beforeWelcome = async (kept: readonly string[]): Promise<void> => {
        // join-one-journey A2: the erase removed the Play mark. Written again before the welcome shows (it asks Play at
        // once), so an old answer of Play never brings the erased gym back.
        await closeReferrer();
        if (kept.length === 0) {
          success();
          setDone(eraseDoneLine(doneScope));
        }
        // 40 words cannot be read in the short wait: a notice that she closes, before the welcome opens.
        if (appleLine.current) await tell(eraseDoneLine(doneScope), appleLine.current);
        else if (kept.length === 0) await new Promise((r) => setTimeout(r, DONE_LINE_MS));
        router.dismissTo('/workout');
      };
      phoneTouched = true;
      setErasingPhone(true);
      // R-704: the first screen repeats the done line in a short bar (only when nothing stayed).
      const failed = await erase({ beforeWelcome, lastTry, doneLine: eraseDoneLine(doneScope) });
      if (failed.length > 0 && !lastTry) {
        // Already tried twice inside; the screen never says what or why.
        thud();
        setProblem(ERASE_WORDS.failed);
        setRetry({ scope: doneScope, phoneTouched: true });
      }
    } catch (e) {
      console.warn('[ForgeErr] erase all data failed', e);
      thud();
      // G5 code review fix 2: a failure after the done line showed takes the done line away again.
      setDone(null);
      setProblem(ERASE_WORDS.failed);
      setRetry({ scope: doneScope, phoneTouched });
    } finally {
      setErasingPhone(false);
      setWorking(null);
    }
  };

  const onErase = async (): Promise<void> => {
    if (working || asking.current) return;
    asking.current = true;
    try {
      setProblem(null);
      setRetry(null);
      const hc = await healthConnectWasUsed();
      const driveUsed = await driveUsedOnThisPhone();
      const gymName = useGymShop.getState().link?.gymName ?? null;
      await useAccount
        .getState()
        .init()
        .catch((e: unknown) => console.warn('[ForgeErr] erase: could not read the MettleUp account', e));
      if (eraseNeedsChoice(useAccount.getState().account != null)) {
        setChoosing({ hc, driveUsed, gymName });
        return;
      }
      // Never signed in on this phone: nothing is saved in an account, so nothing can come back.
      const neverSaved = !(await getMeta(LAST_USER_KEY).catch(() => 'unknown'));
      const ok = await askConfirm({
        title: ERASE_WORDS.title,
        body: eraseBody(hc, gymName, { driveUsed, neverSaved }),
        confirmLabel: ERASE_WORDS.confirm,
        destructive: true,
      });
      if (ok) await runErase(null);
    } finally {
      asking.current = false;
    }
  };

  /** R-680: the signed-in member's choice, then one last question with exactly what goes. */
  const onChoose = async (scope: EraseScope): Promise<void> => {
    if (working || asking.current || !choosing) return;
    asking.current = true;
    try {
      let left = { unsent: false, hasMedia: false };
      if (scope === 'phone') {
        setWorking('saving');
        left = await sendFirst();
        setWorking(null);
      }
      const startOver = scope === 'phone';
      const planStore = runningPlanStore(useMemberPlan.getState().bought, buyingLiveHere());
      const body = eraseBody(choosing.hc, choosing.gymName, { driveUsed: choosing.driveUsed, scope, ...left, planStore });
      // Apple 5.1.1(v): an account made with Sign in with Apple: Apple's own screen comes after the tap.
      const appleAccount = scope === 'phone-and-account' && onIphone() && useAccount.getState().account?.way === 'apple';
      const ok = await askConfirm({
        title: startOver ? ERASE_WORDS.startOverTitle : ERASE_WORDS.deleteTitle,
        body: appleAccount ? `${body} ${ACCOUNT_WORDS.deleteAppleConfirmErase}` : body,
        confirmLabel: startOver ? ERASE_WORDS.startOverConfirm : ERASE_WORDS.deleteConfirm,
        destructive: true,
      });
      if (!ok) return;
      setChoosing(null);
      await runErase(scope);
    } finally {
      asking.current = false;
    }
  };

  /** R-680: the same erase once more, without asking again. */
  const onTryAgain = (): void => {
    if (working || !retry) return;
    void runErase(retry.scope, { lastTry: true });
  };

  // The hidden sales switch (see the header).
  const onHiddenDemo = async (): Promise<void> => {
    if (working) return;
    warn();
    const own = await countOwnWorkouts().catch(() => 0);
    const ok = await askConfirm({
      title: 'Load demo data?',
      body: loadDemoBody(own),
      confirmLabel: 'Replace with demo',
      destructive: true,
    });
    if (!ok) return;
    setWorking('demo');
    setProblem(null);
    try {
      const first = await under18AskFirst('demo');
      if (!first.go) {
        setProblem(first.waits);
        return;
      }
      await loadDemo();
      success();
    } catch {
      thud();
      setProblem("Couldn't load the demo. Please try again.");
    } finally {
      setWorking(null);
    }
  };

  const eraseLabel =
    working === 'erase' ? 'Erasing…' : working === 'saving' ? 'Saving your workouts…' : working === 'demo' ? 'Loading demo…' : 'Erase all data';

  return (
    <Card>
      {demo && shows.demo ? (
        <>
          <View style={{ flexDirection: 'row', marginBottom: space.md }}>
            <Badge label="Demo data loaded" tone="warn" />
          </View>
          <PlainLink label={removing ? 'Removing…' : 'Remove demo data'} onPress={() => void onRemoveDemo()} />
          <Text style={caption()}>
            This app is showing a sample member, not your training. Workouts you logged yourself stay.
          </Text>
          <View style={{ height: 1, backgroundColor: color.border, marginVertical: space.lg }} />
        </>
      ) : null}

      {shows.link ? <DangerLink label={eraseLabel} onPress={() => void onErase()} /> : null}
      {shows.captions ? (
        <Text style={caption()}>Deletes everything on this phone and starts over from the welcome screen.</Text>
      ) : null}
      {choosing ? (
        <View testID="erase-choice" style={{ marginTop: space.md, gap: space.sm }}>
          <Text accessibilityRole="header" style={{ fontFamily: type.heading, fontSize: type.size.h3, color: color.ink }}>
            {ERASE_WORDS.chooseTitle}
          </Text>
          <GhostButton label={ERASE_WORDS.startOver} onPress={() => void onChoose('phone')} />
          <Text style={{ ...caption(), marginTop: 0 }}>{ERASE_WORDS.startOverSub}</Text>
          <GhostButton label={ERASE_WORDS.deleteAccount} icon="trash" onPress={() => void onChoose('phone-and-account')} />
          <Text style={{ ...caption(), marginTop: 0 }}>{ERASE_WORDS.deleteAccountSub}</Text>
          {choosing.driveUsed ? <Text style={{ ...caption(), marginTop: 0 }}>{ERASE_WORDS.driveStays}</Text> : null}
          <GhostButton label={ERASE_WORDS.cancel} icon="close" onPress={() => setChoosing(null)} />
        </View>
      ) : null}
      {done ? (
        <Text accessibilityLiveRegion="polite" style={{ ...caption(), color: color.ink }}>
          {done}
        </Text>
      ) : null}
      {problem ? (
        <Text accessibilityLiveRegion="polite" style={{ ...caption(), color: color.criticalText }}>
          {problem}
        </Text>
      ) : null}
      {retry ? (
        // R-632 G5 (fresh-eyes, A): "Erase all data" above reads as a title, so the way to try again is a real button.
        <View style={{ marginTop: space.sm }}>
          <TryAgainButton onPress={onTryAgain} />
        </View>
      ) : null}

      {shows.captions ? (
        <Pressable
          onLongPress={() => void onHiddenDemo()}
          delayLongPress={DEMO_SWITCH_HOLD_MS}
          accessible={false}
          testID="data-card-your-training-is-stored-on-this-phone"
        >
          <Text style={caption()}>Your training is stored on this phone.</Text>
        </Pressable>
      ) : null}
    </Card>
  );
}

/**
 * R-680 G5 feel review round 2 (30 Nov 2026, main chat's pick): "Try again" after a failed erase carries a circular
 * arrow, never the bin (a bin on it read as "delete again"). The kit's icon set has no retry arrow and its files are
 * frozen, so the arrow is drawn here with the kit's icon stroke, size and colour, inside the kit's ghost-button look
 * (same pill, border and text as GhostButton). Move it into the kit as a "retry" icon when the kit is next opened.
 */
function TryAgainButton({ onPress }: { onPress: () => void }) {
  return (
    <PressScale
      onPress={onPress}
      accessibilityLabel={ERASE_WORDS.tryAgain}
      style={{
        minHeight: 50,
        paddingVertical: space.sm,
        borderRadius: radius.pill,
        borderWidth: 1,
        borderColor: color.borderStrong,
        backgroundColor: 'rgba(255, 255, 255, 0.03)',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: space.sm,
        paddingHorizontal: space.xl,
      }}
    >
      <Svg width={18} height={18} viewBox="0 0 24 24">
        <Path
          d="M19.8 12a7.8 7.8 0 1 1-2.3-5.5"
          stroke={color.accent}
          strokeWidth={1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        <Path d="M19.8 3.8v4.6h-4.6" stroke={color.accent} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </Svg>
      <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink, textAlign: 'center', flexShrink: 1 }}>
        {ERASE_WORDS.tryAgain}
      </Text>
    </PressScale>
  );
}

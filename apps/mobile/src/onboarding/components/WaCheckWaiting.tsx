/**
 * R-658 (F292): the one waiting view of the WhatsApp number check, used by every phone screen that runs it
 * (phone sign-in on the welcome screen, Find my gym, phone backup in Settings). The rule and the words are in
 * waCheckPhase.ts; design: docs/designs/R-658.md.
 *
 *  - 'opening':  R-1081 F422: the app just opened WhatsApp: a spinner and "Opening WhatsApp…" and a small "Start
 *                again", until the app leaves (or 4 seconds in front: then 'send', WhatsApp did not open);
 *  - 'send':     the screen's own title and line, the message to send, the big "Open WhatsApp", "Start again";
 *  - 'checking': back from WhatsApp, for 20 seconds: a spinner and "Verifying your number…", and a small "Start
 *                again" (a way out for someone who came back without sending);
 *  - 'slow':     still nothing 20 seconds after coming back: "We have not got your message yet", what to check,
 *                the message, the big "Open WhatsApp again", "Start again".
 *
 * ios-store-review: a check of the app-review number (`start.review`) has no WhatsApp message, so no phase: a code box, or
 * one line that says why there is none (findGym.waitingMode).
 */
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { Card, GhostButton, PrimaryButton } from '@/components/ui';
import { InlineError } from '@/components/ui/InlineError';
import { REVIEW_WORDS, showWaNumber, waitingMode, type CheckStart } from '@/shop/findGym';
import { useAccount } from '@/store/accountStore';
import { color, space, type } from '@/theme/tokens';

import { useGymFirst } from '../gymFirstApi';
import { CHECK_MS, OPENING_MS, WA_CHECK_WORDS, type WaCheckPhase } from '../waCheckPhase';
import { cardShown, checkView, dropTrack, subscribe, trackFor } from '../waCheckTrack';
import { ReviewCodeBox } from './ReviewCodeBox';

/**
 * verify-tap-answers (design D2): the phase of the running check, and `here` = the page with the button stays, because
 * WhatsApp is opening and the app has not left yet. `start`: the check that waits for the message; null = none. Every
 * page reads the same record (waCheckTrack.ts). `problem` and `openedAt`: as waCheckPhase.
 */
export function useWaCheck(start: CheckStart | null, problem: boolean, openedAt: number | null): { phase: WaCheckPhase; here: boolean } {
  const id = start?.id ?? null;
  const read = useCallback(() => (id === null ? null : trackFor(id)), [id]);
  const track = useSyncExternalStore(subscribe, read, read);
  const [now, setNow] = useState(() => Date.now());

  // While checking, wake once when the 20 seconds are up; while "Opening WhatsApp…", once when the 4 seconds are up.
  const backAt = track?.away.backAt ?? null;
  const opened = id === null ? null : openedAt;
  const wakeAt = backAt !== null ? backAt + CHECK_MS : opened !== null ? opened + OPENING_MS : null;
  useEffect(() => {
    if (wakeAt === null) return;
    const left = wakeAt - Date.now();
    if (left <= 0) return;
    const timer = setTimeout(() => setNow(Date.now()), left + 50);
    return () => clearTimeout(timer);
  }, [wakeAt]);

  // The check ended on this page, or another one took its place: its record goes. Not when the page only closes: the
  // gym's colours draw it afresh, and the check goes on.
  const was = useRef<string | null>(null);
  useEffect(() => {
    if (was.current !== null && was.current !== id) dropTrack(was.current);
    was.current = id;
  }, [id]);

  const view = checkView(track, Math.max(now, Date.now()), problem, opened);
  // The card was on the screen: it stays, also when "Open WhatsApp" on it is tapped.
  const card = id !== null && view.phase !== 'opening';
  useEffect(() => {
    if (card && id !== null) cardShown(id);
  }, [card, id]);
  return view;
}

/** `here` for the pages of the join store (the welcome, the join page, "Verify your gym membership"). */
export function useVerifyHere(): boolean {
  const start = useGymFirst((s) => (s.step === 'waiting' ? s.start : null));
  const problem = useGymFirst((s) => s.error !== null);
  const openedAt = useGymFirst((s) => s.openedAt);
  return useWaCheck(start, problem, openedAt).here;
}

type Props = {
  phase: WaCheckPhase;
  start: CheckStart;
  /** The screen's own words for the send look. */
  title: string;
  body: string;
  error: string | null;
  openLabel: string;
  startAgainLabel: string;
  onOpen: () => void;
  onStartAgain: () => void;
  /** The last check got no answer at all (no internet): phase 3 says so instead of "check that it was sent". */
  noAnswer?: boolean;
  /** After the message arrived, while the screen saves (phone backup): a spinner with this line beats every phase. */
  busyLine?: string | null;
  /** The gym's code, 'find' = Find my gym, null = a phone sign-in (waitingMode). Counts only for the app-review number. */
  reviewGym?: string | null;
  /** 'card' on the welcome and Find my gym screens; 'plain' inside Settings. */
  frame?: 'card' | 'plain';
  testID?: string;
};

export function WaCheckWaiting({ phase, start, title, body, error, openLabel, startAgainLabel, onOpen, onStartAgain, noAnswer, busyLine, reviewGym = null, frame = 'card', testID }: Props) {
  const signedIn = useAccount((s) => s.account != null);
  const mode = waitingMode({ review: start.review === true, reviewGym, signedIn });
  const heading = { fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink } as const;
  const line = { fontFamily: type.body, fontSize: type.size.sub, lineHeight: 20, color: color.inkSecondary } as const;
  const small = { fontFamily: type.body, fontSize: type.size.caption, lineHeight: 17, color: color.inkMuted } as const;

  const inside = busyLine ? (
    <View testID="wa-check-saving" accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
      <ActivityIndicator color={color.accent} />
      <Text style={{ ...line, flex: 1, color: color.ink }}>{busyLine}</Text>
    </View>
  ) : mode !== 'whatsapp' ? (
    <>
      {mode === 'reviewCode' ? (
        <ReviewCodeBox key={start.id} start={start} error={error} noAnswer={noAnswer === true} />
      ) : (
        <Text accessibilityLiveRegion="polite" style={{ ...line, color: color.ink }}>
          {mode === 'reviewSignIn' ? REVIEW_WORDS.signInFirst : REVIEW_WORDS.demoGymOnly}
        </Text>
      )}
      <GhostButton label={startAgainLabel} onPress={onStartAgain} testID="wa-check-review-start-again" />
    </>
  ) : phase === 'opening' ? (
      <>
        <View testID="wa-check-opening" accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <ActivityIndicator color={color.accent} />
          <Text style={{ ...heading, flex: 1 }}>{WA_CHECK_WORDS.opening}</Text>
        </View>
        <GhostButton label={startAgainLabel} onPress={onStartAgain} testID="wa-check-opening-start-again" />
      </>
    ) : phase === 'checking' ? (
      <>
        <View testID="wa-check-checking" accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <ActivityIndicator color={color.accent} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={heading}>{WA_CHECK_WORDS.checkingTitle}</Text>
            <Text style={line}>{WA_CHECK_WORDS.checkingBody}</Text>
          </View>
        </View>
        <GhostButton label={startAgainLabel} onPress={onStartAgain} />
      </>
    ) : (
      <>
        <Text accessibilityRole="header" style={heading} testID={phase === 'slow' ? 'wa-check-slow' : undefined}>
          {phase === 'slow' ? WA_CHECK_WORDS.slowTitle : title}
        </Text>
        <Text style={line}>{phase === 'slow' ? (noAnswer ? WA_CHECK_WORDS.offlineBody : WA_CHECK_WORDS.slowBody) : body}</Text>
        {phase === 'slow' && !noAnswer ? (
          <View testID="wa-check-still" style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
            <ActivityIndicator size="small" color={color.accent} />
            <Text style={small}>{WA_CHECK_WORDS.stillChecking}</Text>
          </View>
        ) : null}
        <Text style={small}>{`To ${showWaNumber(start.waNumber)}: MettleUp code ${start.code}`}</Text>
        <InlineError message={error} />
        <PrimaryButton label={phase === 'slow' ? WA_CHECK_WORDS.openAgain : openLabel} onPress={onOpen} testID="wa-check-waiting-open" />
        <GhostButton label={startAgainLabel} onPress={onStartAgain} />
      </>
    );

  // Card (frozen ui) takes no testID: the test id goes on a View around it.
  return frame === 'card' ? (
    <View testID={testID}>
      <Card style={{ gap: space.sm }}>{inside}</Card>
    </View>
  ) : (
    <View style={{ gap: space.sm }} testID={testID}>
      {inside}
    </View>
  );
}

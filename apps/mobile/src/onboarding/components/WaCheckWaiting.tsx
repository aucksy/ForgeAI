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
 */
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ActivityIndicator, AppState, Text, View } from 'react-native';

import { Card, GhostButton, PrimaryButton } from '@/components/ui';
import { InlineError } from '@/components/ui/InlineError';
import { showWaNumber, type CheckStart } from '@/shop/findGym';
import { color, space, type } from '@/theme/tokens';

import { useGymFirst } from '../gymFirstApi';
import { CHECK_MS, NOT_AWAY, OPENING_MS, WA_CHECK_WORDS, awayAfter, waCheckPhase, type Away, type WaCheckPhase } from '../waCheckPhase';
import { cardShown, checkView, dropTrack, subscribe, trackFor } from '../waCheckTrack';

/**
 * The phase of the check while `active` (a check is waiting for the message): notes when the app goes to the
 * background and comes back, and moves from 'checking' to 'slow' on time. `problem`: a line from the server is on
 * screen. A new check (active off and on) starts at 'send' again. `openedAt` (R-1081 F422): when the app last opened
 * WhatsApp; 'opening' until the app leaves, or 'send' 4 seconds later if it is still in front.
 */
export function useWaCheckPhase(active: boolean, problem: boolean, openedAt: number | null = null): WaCheckPhase {
  const [away, setAway] = useState<Away>(NOT_AWAY);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!active) {
      setAway(NOT_AWAY);
      return;
    }
    const sub = AppState.addEventListener('change', (st) => {
      const at = Date.now();
      setNow(at);
      setAway((s) => awayAfter(s, st, at));
    });
    // WhatsApp may already have covered the app before this listener started (it opens on the same tap): count that
    // as leaving too, or the return would be missed and the screen would keep its "send" look.
    if (AppState.currentState === 'background' || AppState.currentState === 'inactive') setAway((s) => awayAfter(s, AppState.currentState, Date.now()));
    return () => sub.remove();
  }, [active]);

  // While checking, wake once when the 20 seconds are up.
  const backAt = active ? away.backAt : null;
  useEffect(() => {
    if (backAt === null) return;
    const left = backAt + CHECK_MS - Date.now();
    if (left <= 0) return;
    const timer = setTimeout(() => setNow(Date.now()), left + 50);
    return () => clearTimeout(timer);
  }, [backAt]);

  // R-1081 F422: while "Opening WhatsApp…", wake once when the 4 seconds are up (still in front: the send look).
  const opened = active ? openedAt : null;
  useEffect(() => {
    if (opened === null) return;
    const left = opened + OPENING_MS - Date.now();
    if (left <= 0) return;
    const timer = setTimeout(() => setNow(Date.now()), left + 50);
    return () => clearTimeout(timer);
  }, [opened]);

  return waCheckPhase(backAt, Math.max(now, Date.now()), problem, opened, active && away.away && away.backAt === null);
}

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
  /** 'card' on the welcome and Find my gym screens; 'plain' inside Settings. */
  frame?: 'card' | 'plain';
  testID?: string;
};

export function WaCheckWaiting({ phase, start, title, body, error, openLabel, startAgainLabel, onOpen, onStartAgain, noAnswer, busyLine, frame = 'card', testID }: Props) {
  const heading = { fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink } as const;
  const line = { fontFamily: type.body, fontSize: type.size.sub, lineHeight: 20, color: color.inkSecondary } as const;
  const small = { fontFamily: type.body, fontSize: type.size.caption, lineHeight: 17, color: color.inkMuted } as const;

  const inside = busyLine ? (
    <View testID="wa-check-saving" accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
      <ActivityIndicator color={color.accent} />
      <Text style={{ ...line, flex: 1, color: color.ink }}>{busyLine}</Text>
    </View>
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

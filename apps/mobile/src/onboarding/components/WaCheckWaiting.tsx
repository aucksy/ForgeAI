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
 *                the message, the big "Open WhatsApp again", "Start again";
 *  - another number (F590, R-1138): the message came from a number that is not the typed one: the page says so, shows the
 *                typed number, and offers to send again or to use another number;
 *  - 'down':     R-1403: no message can reach MettleUp: the page says so and WhatsApp stays closed ("Try WhatsApp" opens it).
 *                Where she joins a gym and the desk can type it (`desk`): the code in big figures. 'offline': the same page,
 *                but the server gave no answer: the line about the internet takes the place of the one about WhatsApp;
 *  - `desk` with every other phase (messages do not come): the code stays, with one line more under it;
 *  - ended (row 8): the code is dead (checkEnded.ts): only the line that says so, and the big "Start again".
 */
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { Card, GhostButton, PrimaryButton } from '@/components/ui';
import { InlineError } from '@/components/ui/InlineError';
import { useAnnounce } from '@/components/ui/useAnnounce';
import { checkEnded } from '@/shop/checkEnded';
import { isOtherNumber, showWaNumber, type CheckStart } from '@/shop/findGym';
import { shownNumber } from '@/shop/verifyMembership';
import { color, radius, space, type } from '@/theme/tokens';

import { useGymFirst } from '../gymFirstApi';
import { GYM_FIRST_WORDS } from '../gymFirst';
import { CHECK_MS, codeInTwo, OPENING_MS, WA_CHECK_WORDS, type WaCheckPhase } from '../waCheckPhase';
import { backSince, cardShown, checkView, dropTrack, notFromWhatsApp, openedAgain, otherNumberShown, sentAgain, subscribe, trackFor } from '../waCheckTrack';

/**
 * verify-tap-answers (design D2): the phase of the running check, and `here` = the page with the button stays, because
 * WhatsApp is opening and the app has not left yet. `start`: the check that waits for the message; null = none. Every
 * page reads the same record (waCheckTrack.ts). `error`: the line of the page (any line is a problem; F590's line has its own
 * way). `openedAt`: as waCheckPhase. `desk` (R-1403): WhatsApp is down and the front desk can type the code now.
 */
export function useWaCheck(start: CheckStart | null, error: string | null, openedAt: number | null): { phase: WaCheckPhase; here: boolean; desk: boolean } {
  const id = start?.id ?? null;
  const read = useCallback(() => (id === null ? null : trackFor(id)), [id]);
  const track = useSyncExternalStore(subscribe, read, read);
  const [now, setNow] = useState(() => Date.now());

  // While checking, wake once when the 20 seconds are up; while "Opening WhatsApp…", once when the 4 seconds are up.
  const opened = id === null ? null : openedAt;
  const other = id !== null && isOtherNumber(error);
  // F590: a return from before she opened WhatsApp again does not count.
  const backAt = track === null ? null : other && sentAgain(track, opened) ? backSince(track, opened) : track.away.backAt;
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

  const view = checkView(track, Math.max(now, Date.now()), error !== null, opened, other);
  useEffect(() => {
    if (other && id !== null) otherNumberShown(id);
  }, [other, id]);
  const again = other && track !== null && sentAgain(track, opened);
  useEffect(() => {
    if (again && id !== null) openedAgain(id);
  }, [again, id]);
  // R-1403: she was away while the page said "down", and WhatsApp was never open: no "Verifying your number…" after it.
  const early = track?.down === 'number' && opened === null && track.away.backAt !== null;
  useEffect(() => {
    if (early && id !== null) notFromWhatsApp(id);
  }, [early, id]);
  // The card was on the screen: it stays, also when "Open WhatsApp" on it is tapped.
  const card = id !== null && view.phase !== 'opening';
  useEffect(() => {
    if (card && id !== null) cardShown(id);
  }, [card, id]);
  return { ...view, desk: track?.down !== undefined && track.desk === true };
}

/** `here` for the pages of the join store (the welcome, the join page, "Verify your gym membership"). */
export function useVerifyHere(): boolean {
  const start = useGymFirst((s) => (s.step === 'waiting' ? s.start : null));
  const error = useGymFirst((s) => s.error);
  const openedAt = useGymFirst((s) => s.openedAt);
  return useWaCheck(start, error, openedAt).here;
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
  /** F590: the 10 digits that she typed, for "The number in the app is ..."; null = not known. */
  typedNumber: string | null;
  /** F590: the number opens her account here (the welcome sign-in, the backup in Settings), and does not find a gym. */
  accountCheck?: boolean;
  /** F590: "Use another number": the page with the number box, empty, with the cursor in it. */
  onUseAnother: () => void;
  /** R-1403: she joins a gym here, and its front desk can type the code now. Never on a page with no gym. */
  desk?: boolean;
  /** R-1403: "Verify later" of the page, drawn while WhatsApp is down; the words name it only then. */
  onLater?: () => void;
  /** 'card' on the welcome and Find my gym screens; 'plain' inside Settings. */
  frame?: 'card' | 'plain';
  testID?: string;
};

/** One thing to copy by hand; only the value is copied, never its label. */
function CopyLine({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: space.sm }}>
      <Text style={{ fontFamily: type.body, fontSize: type.size.sub, lineHeight: 20, color: color.inkSecondary }}>{`${label}:`}</Text>
      <Text selectable style={{ flex: 1, fontFamily: type.bodySemi, fontSize: type.size.sub, lineHeight: 20, color: color.ink }}>
        {value}
      </Text>
    </View>
  );
}

export function WaCheckWaiting({ phase, start, title, body, error, openLabel, startAgainLabel, onOpen, onStartAgain, noAnswer, busyLine, typedNumber, accountCheck, onUseAnother, desk = false, onLater, frame = 'card', testID }: Props) {
  const heading = { fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink } as const;
  const line = { fontFamily: type.body, fontSize: type.size.sub, lineHeight: 20, color: color.inkSecondary } as const;
  const small = { fontFamily: type.body, fontSize: type.size.caption, lineHeight: 17, color: color.inkMuted } as const;

  const ended = checkEnded(error);
  const other = !busyLine && phase === 'send' && isOtherNumber(error);
  const otherWords = other && trackFor(start.id).again === true ? WA_CHECK_WORDS.otherStill : WA_CHECK_WORDS.otherTitle;
  useAnnounce(other ? otherWords : null);
  // R-1403: no message can reach MettleUp.
  const down = !busyLine && !ended && (phase === 'down' || phase === 'offline');
  useAnnounce(down ? (phase === 'down' ? WA_CHECK_WORDS.downTitle : WA_CHECK_WORDS.offlineBody) : null);
  const codeLine = <Text style={small}>{`To ${showWaNumber(start.waNumber)}: MettleUp code ${start.code}`}</Text>;
  // Under the code. Not with no internet: then the app cannot hear the desk's yes either.
  const deskLine =
    desk && !noAnswer ? (
      <Text style={{ ...line, color: color.ink }} testID="wa-check-desk-line">
        {WA_CHECK_WORDS.silentDesk}
      </Text>
    ) : null;
  const inside = busyLine ? (
    <View testID="wa-check-saving" accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
      <ActivityIndicator color={color.accent} />
      <Text style={{ ...line, flex: 1, color: color.ink }}>{busyLine}</Text>
    </View>
  ) : ended ? (
      <>
        <InlineError message={error} />
        <PrimaryButton label={startAgainLabel} onPress={onStartAgain} testID="wa-check-ended-start-again" />
      </>
  ) : down ? (
      <>
        {phase === 'down' ? (
          <>
            <Text accessibilityRole="header" style={heading} testID="wa-check-down">
              {WA_CHECK_WORDS.downTitle}
            </Text>
            <Text style={line}>{desk ? WA_CHECK_WORDS.downDesk : onLater ? WA_CHECK_WORDS.downClosed : WA_CHECK_WORDS.downNoLater}</Text>
          </>
        ) : (
          <Text style={{ ...line, color: color.ink }} testID="wa-check-down-offline">
            {WA_CHECK_WORDS.offlineBody}
          </Text>
        )}
        {desk ? (
          <>
            {/* The desk's card in the panel says that the 6 digits stand after "MettleUp code". */}
            <View style={{ alignItems: 'center', backgroundColor: color.surfaceSunken, borderRadius: radius.md, padding: space.md, gap: space.xs }}>
              <Text style={line}>MettleUp code</Text>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                accessibilityLabel={start.code.split('').join(' ')}
                testID="wa-check-desk-code"
                style={{ fontFamily: type.monoBold, fontSize: type.size.hero, lineHeight: 48, color: color.ink }}
              >
                {codeInTwo(start.code)}
              </Text>
            </View>
            {onLater ? <Text style={line}>{WA_CHECK_WORDS.downNotHere}</Text> : null}
          </>
        ) : (
          codeLine
        )}
        <PrimaryButton label={WA_CHECK_WORDS.tryWhatsApp} onPress={onOpen} testID="wa-check-waiting-open" />
        <GhostButton label={startAgainLabel} onPress={onStartAgain} testID="wa-check-down-start-again" />
        {onLater ? <GhostButton label={GYM_FIRST_WORDS.verifyLater} onPress={onLater} testID="wa-check-down-later" /> : null}
      </>
  ) : other ? (
      <>
        <Text accessibilityRole="header" style={heading} testID="wa-check-other-number">
          {otherWords}
        </Text>
        <Text style={{ ...line, color: color.ink }}>{WA_CHECK_WORDS.otherTyped(typedNumber ? shownNumber(typedNumber) : null)}</Text>
        <Text style={line}>{accountCheck ? WA_CHECK_WORDS.otherAccount : WA_CHECK_WORDS.otherGym}</Text>
        <Text style={line}>{WA_CHECK_WORDS.otherCopy}</Text>
        <View style={{ gap: space.xs }}>
          <CopyLine label={WA_CHECK_WORDS.copyTo} value={showWaNumber(start.waNumber)} />
          <CopyLine label={WA_CHECK_WORDS.copyMessage} value={`MettleUp code ${start.code}`} />
        </View>
        <PrimaryButton label={WA_CHECK_WORDS.openAgain} onPress={onOpen} testID="wa-check-waiting-open" />
        <GhostButton label={WA_CHECK_WORDS.useAnother} onPress={onUseAnother} testID="wa-check-use-another" />
      </>
  ) : phase === 'opening' ? (
      <>
        <View testID="wa-check-opening" accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <ActivityIndicator color={color.accent} />
          <Text style={{ ...heading, flex: 1 }}>{WA_CHECK_WORDS.opening}</Text>
        </View>
        {desk ? codeLine : null}
        {deskLine}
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
        {desk ? codeLine : null}
        {deskLine}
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
        {codeLine}
        {deskLine}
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

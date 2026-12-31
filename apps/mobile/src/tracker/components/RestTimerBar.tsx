/**
 * Rest-timer bar on the workout screen: countdown + progress + -15s / +15s / Skip.
 * Display only — the countdown, the bell and the lock-screen alert all live in
 * `restTimerStore` (Phase 1), so the timer keeps running when this bar is off screen.
 *
 * Phase 2, packet D:
 *  - RT-10: every button is at least 48 dp tall. (Oct 2026: the bar no longer wraps. It is ONE
 *    row at every text size, [−15] [Rest 0:20] [+15] [Skip]; labels and clock shrink to fit.)
 *  - RT-02: notifications blocked → a small "Alerts off" line under the bar, once per workout,
 *    that opens Android's notification settings. R-1136: only one rest alert blocked → "One rest alert is
 *    off in your phone's settings", and its tap opens that alert's own page.
 *  - D8: a rest on a phone whose alerts would come late (no "Alarms & reminders") asks
 *    "Hear "Rest is over" on time" — Allow opens that Android page; "Not now" waits 7 days before
 *    asking again (0.56.1: the app no longer gets exact alarms at install, Google Play policy).
 *    Settings → Rest timer and sounds keeps the fix meanwhile (RestAlertsStatusRow).
 *
 * R-298 (owner, 3 Nov 2026: he starts his next set without telling the app, so a count past the
 * rest looks like a longer rest): no red "Rest +0:30 over" row any more. When the rest ends the bar
 * hides, exactly as a skipped rest does. The quiet long-rest rule (F73, engine/restTaken) measures
 * tick to tick and never used that row, so it is unchanged.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';

import { MachineInUse, machineName, type InUseExercise } from './MachineInUse';
import { restBarStacked } from '../lib/narrowWindow';
import { POPUP_EXIT_MS, inUseAutoOn, inUseAutoStep, inUseClockHint, inUseHasOpenWorkingSet, inUseKit, inUseSetLines, setPopupUp } from '../lib/inUse';

import { ConfirmSheet, Icon } from '@/components/ui';
import { tap } from '@/lib/haptics';
import { onIphone } from '@/lib/onIphone';
import { displayUnits } from '@/lib/units';
import { color, radius, space, type } from '@/theme/tokens';

import { liveCardContent } from '../services/liveCard';
import { EXACT_ASK, IPHONE_ALERTS_OFF, ONE_REST_ALERT_OFF, openFixFor, readAlertAccess, restAlertStatus, shouldAskExact, type RestAlertStatus } from '../services/restAlertAccess';
import { rowFill } from '../services/restDoneRun';
import { useActiveWorkout } from '../store/activeWorkoutStore';
import { restAlertPrefsReady, useRestAlertPrefs } from '../store/restAlertPrefsStore';
import { restRemainingSec, useRestTimer } from '../store/restTimerStore';
import { useTrackerPrefs } from '../store/trackerPrefsStore';
import { useWorkoutUi } from '../store/workoutUiStore';

/**
 * The three pills share one width, so the row reads as a set. Fresh-eyes review (5 Nov 2026): at
 * 52 dp "Skip" filled its pill edge to edge at large text and looked crowded; 58 dp gave it air.
 * R-1047 (approved card layout, 13 Dec 2026): 56 dp, with a 6 dp gap and padding, so the clock between the
 * pills has room for its In use line under it.
 */
const PILL_W = 56;
/** R-1047: the gap between the bar's parts and its inner padding. */
const BAR_GAP = 6;

export function fmtClock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

/** Re-render ~4×/s while a rest runs; returns seconds left. */
export function useRestRemaining(): number {
  const endsAt = useRestTimer((s) => s.endsAt);
  const durationSec = useRestTimer((s) => s.durationSec);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (endsAt == null) return;
    setNow(Date.now()); // fresh baseline so a new timer doesn't flash a stale value
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [endsAt]);
  return restRemainingSec(endsAt, durationSec, now);
}

/** One of the bar's three pills: all the same width, 48 dp tall, the label never wraps. */
function TimerBtn({ label, onPress, a11y }: { label: string; onPress: () => void; a11y: string }) {
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      style={({ pressed }) => ({
        width: PILL_W,
        height: 48,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: space.xs,
        borderRadius: radius.pill,
        backgroundColor: color.surfaceSunken,
        borderWidth: 1,
        borderColor: color.border,
        opacity: pressed ? 0.7 : 1,
      })}
      testID="rest-timer-bar-button"
    >
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.6}
        style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.ink }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/** Why the line under the bar shows: every alert is off, or only one of the rest alerts. */
type AlertsOff = Extract<RestAlertStatus, 'off' | 'one-off'>;

/**
 * RT-02 + D8: read the two Android switches when a rest starts. Shows the "Alerts off" line (all off, or R-1136 one
 * rest alert off) at most once per workout, and asks about on-time alerts at most once every 7 days.
 */
function useAlertChecks(endsAt: number | null): {
  alertsOff: AlertsOff | null;
  dismissAlertsOff: () => void;
  asking: boolean;
  answer: (allow: boolean) => void;
} {
  const workoutStart = useActiveWorkout((s) => s.startedAt);
  const [alertsOff, setAlertsOff] = useState<AlertsOff | null>(null);
  const [asking, setAsking] = useState(false);
  const resting = endsAt != null;

  useEffect(() => {
    // R-720: iPhone too (no "Alarms & reminders" ask there: its `exact` is never false).
    if (!resting || (Platform.OS !== 'android' && !onIphone())) return;
    let live = true;
    void readAlertAccess().then((a) => {
      if (!live) return;
      const prefs = useRestAlertPrefs.getState();
      // R-1136: also when only the rest alert's own switch is off in the phone's settings.
      const status = restAlertStatus(a);
      if (status === 'off' || status === 'one-off') {
        // Once per workout: the first rest shows it; later rests of the same workout do not.
        const key = workoutStart ?? 0;
        const first = prefs.alertsHintFor !== key;
        if (first) prefs.markAlertsHint(key);
        setAlertsOff(first ? status : null);
        return;
      }
      setAlertsOff(null);
      if (restAlertPrefsReady() && shouldAskExact(a, prefs.exactAskedAt, Date.now())) setAsking(true);
    });
    return () => {
      live = false;
    };
  }, [resting, workoutStart]);

  return {
    alertsOff: resting ? alertsOff : null,
    dismissAlertsOff: () => setAlertsOff(null),
    asking,
    answer: (allow) => {
      setAsking(false);
      useRestAlertPrefs.getState().answerExact(allow ? 'allow' : 'later');
      // Android's "Alarms & reminders" page for MettleUp (the app's settings if that fails).
      if (allow) openFixFor('may-be-late');
    },
  };
}

/** The two lines under the bar on Android: what each says, and what a screen reader reads for the whole row. */
const ALERTS_OFF_WORDS: Record<AlertsOff, { text: string; a11y: string }> = {
  off: { text: "Alerts off — your phone won't buzz when rest is over.", a11y: 'Rest alerts are off. Turn on notifications' },
  'one-off': { text: ONE_REST_ALERT_OFF, a11y: `${ONE_REST_ALERT_OFF} Turn it on` },
};

const NO_LINES = { previous: null, next: null } as const;

/** R-70 review: how long after a rest starts "In use" opens by itself. */
const IN_USE_DELAY_MS = 300;

export function RestTimerBar() {
  const endsAt = useRestTimer((s) => s.endsAt);
  const durationSec = useRestTimer((s) => s.durationSec);
  const addSec = useRestTimer((s) => s.addSec);
  const skip = useRestTimer((s) => s.skip);
  const nextLabel = useRestTimer((s) => s.nextLabel);
  // "In use" names the lift whose tick started this rest (the machine the member is on), not the next one.
  const startedBy = useRestTimer((s) => s.source?.exKey ?? null);
  const startedEx = useActiveWorkout((s) => (startedBy ? s.exercises.find((e) => e.key === startedBy) ?? null : null));
  const machine = startedEx?.name ?? null;
  // R-304: the lift's own In use choice (remembered per exercise), else its equipment's default.
  const exId = startedEx?.exerciseId ?? null;
  const exName = startedEx?.name ?? '';
  const exEquipment = startedEx?.equipment ?? null;
  const inUseEx: InUseExercise | null = useMemo(() => (exId ? { id: exId, name: exName, equipment: exEquipment } : null), [exId, exName, exEquipment]);
  const master = useTrackerPrefs((s) => s.inUseAfterSet);
  const chosen = useTrackerPrefs((s) => (exId ? s.inUseByExercise[exId] : undefined));
  const autoInUse = inUseAutoOn(master, chosen, inUseEx ? { name: inUseEx.name, key: inUseEx.id, equipment: inUseEx.equipment } : null);
  // R-457 (owner, 12 Nov 2026): the kit the sign names ("BENCH" / "MACHINE" over "IN USE"); null = plain IN USE.
  const kit = inUseKit(inUseEx ? { name: inUseEx.name, key: inUseEx.id, equipment: inUseEx.equipment } : null);
  const remaining = useRestRemaining();
  const checks = useAlertChecks(endsAt);
  // 0.56.1: the "Alarms & reminders" ask now shows on many new phones; "In use" never opens over it.
  const askingRef = useRef(false);
  askingRef.current = checks.asking;
  const [inUse, setInUse] = useState(false);
  /** R-705 (19g): the bar's measured width; too narrow for the countdown between the pills = the stacked bar. */
  const [barW, setBarW] = useState(0);
  const stacked = restBarStacked(barW);
  /** R-357: In use is due to open by itself, once no set pop-up is on screen. */
  const [autoPending, setAutoPending] = useState(false);
  // R-346 (owner, 5 Nov 2026): the In use screen shows the watch's rest lines, from the very row the
  // phone sends the watch (liveCard `watch`), and only while that row is this lift's next set (after
  // its last set the next one belongs to another exercise: no lines, the name stays this machine's).
  const exercises = useActiveWorkout((s) => s.exercises);
  const setLines = useMemo(() => {
    if (!inUse) return NO_LINES;
    const card = liveCardContent({ startedAt: null, exercises }, rowFill, displayUnits());
    return startedBy && card.exKey === startedBy ? inUseSetLines(card.watch) : NO_LINES;
  }, [inUse, exercises, startedBy]);
  // The rest ended (or was skipped): the in-use screen closes and stays closed for the next rest.
  useEffect(() => {
    if (endsAt == null) {
      setInUse(false);
      setAutoPending(false);
    }
  }, [endsAt]);
  // R-70: with "Show after every set" on (R-304: for THIS exercise), a rest that starts now opens it by
  // itself. A rest already running when the screen opens (an app restart, coming back to the workout)
  // does not.
  const startedAt = useRestTimer((s) => s.startedAt);
  const seenStart = useRef(startedAt);
  useEffect(() => {
    if (startedAt == null || startedAt === seenStart.current) return;
    seenStart.current = startedAt;
    // Review: not after the last set (Finish comes next), and never over a question the tick asked
    // ("Is 1000 kg right?"). It opens a moment later, so a sheet closing in the same moment (a hold's
    // timer) never swallows it.
    if (!autoInUse || endsAt == null || !nextLabel) return undefined;
    // Owner decision (3 Nov 2026): not after the LAST set of this exercise (no open working set left
    // on its card): the member leaves that machine anyway. The clock still opens it by hand.
    const card = startedBy ? useActiveWorkout.getState().exercises.find((e) => e.key === startedBy) : undefined;
    if (!inUseHasOpenWorkingSet(card?.sets)) return undefined;
    const t = setTimeout(() => {
      if (useWorkoutUi.getState().typoAsk == null && !askingRef.current && useRestTimer.getState().endsAt != null) setAutoPending(true);
    }, IN_USE_DELAY_MS);
    return () => clearTimeout(t);
  }, [startedAt, endsAt, autoInUse, nextLabel, startedBy]);
  // R-357 (owner, 5 Nov 2026: "Let the banner start after the toast is done"): a set's pop-up (a new
  // record, "+2.5 kg on last time") shows its full time first; In use opens once it has faded out.
  const popupUp = useWorkoutUi((s) => setPopupUp(s));
  const sawPopup = useRef(false);
  useEffect(() => {
    if (!autoPending) return undefined;
    if (popupUp) {
      sawPopup.current = true;
      return undefined;
    }
    const t = setTimeout(
      () => {
        sawPopup.current = false;
        setAutoPending(false);
        const step = inUseAutoStep({
          restRunning: useRestTimer.getState().endsAt != null,
          question: useWorkoutUi.getState().typoAsk != null || askingRef.current,
          popup: setPopupUp(useWorkoutUi.getState()),
        });
        if (step === 'open') setInUse(true);
        else if (step === 'wait') setAutoPending(true);
      },
      sawPopup.current ? POPUP_EXIT_MS : 0,
    );
    return () => clearTimeout(t);
  }, [autoPending, popupUp]);

  const ask = (
    <ConfirmSheet
      visible={checks.asking}
      title={EXACT_ASK.title}
      body={EXACT_ASK.body}
      confirmLabel={EXACT_ASK.allow}
      cancelLabel={EXACT_ASK.notNow}
      onConfirm={() => checks.answer(true)}
      onCancel={() => checks.answer(false)}
    />
  );

  // R-298: no rest running = no bar (the red "over" row is gone).
  if (endsAt == null) return ask;
  const pct = durationSec > 0 ? Math.min(1, Math.max(0, remaining / durationSec)) : 0;
  const openInUse = (): void => {
    // Review: a screen Android dropped can't leave this tap dead: close, then open again.
    setInUse(false);
    setAutoPending(false);
    setTimeout(() => setInUse(true), 0);
  };

  // Backlog (21 Oct): tapping the clock shows "Machine in use" full screen (MachineInUse).
  const clock = (
    <Pressable
      onPress={openInUse}
      accessibilityRole="button"
      accessibilityLabel={`Rest, ${remaining} seconds left. Show machine in use`}
      accessibilityHint={inUseClockHint(autoInUse, kit)}
      style={stacked ? { minHeight: 48, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.sm } : { flex: 1, minWidth: 0, minHeight: 48, alignItems: 'center', justifyContent: 'center' }}
      testID="rest-timer-bar-rest-seconds-left-show-machine-in-use"
    >
      <Text
        accessible={false}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.5}
        style={{ fontFamily: type.monoBold, fontSize: type.size.h3, color: color.ink, textAlign: 'center' }}
      >
        <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.sub, color: color.inkSecondary }}>Resting </Text>
        {fmtClock(remaining)}
      </Text>
      {/* R-299 (owner, 3 Nov 2026): say the clock opens In use. R-345 (owner, 5 Nov 2026: the line
          "went away" after a touch on In use, because the tick there turned In use on for this
          exercise and the line was then hidden): it always shows and says what is true now,
          "Tap to show In use" or "In use opens after each set".
          R-637 G5 (f, feel review 30 Nov 2026): never shrunk to fit; it wraps to a second line instead.
          R-1047 (approved card layout, 13 Dec 2026): it sits under "Resting 1:14", inside the clock's own tap
          target (one row for the whole bar), so a tap on it does what a tap on the clock does.
          R-705 (19g): the stacked bar (a very narrow window) has no room for it; the clock still speaks it. */}
      {stacked ? null : (
        <Text
          accessible={false}
          numberOfLines={2}
          style={{
            fontFamily: type.bodyMedium,
            fontSize: type.size.sub,
            color: autoInUse ? color.inkSecondary : color.accent,
            textAlign: 'center',
          }}
        >
          {inUseClockHint(autoInUse, kit)}
        </Text>
      )}
    </Pressable>
  );

  return (
    <View style={{ marginBottom: space.sm }}>
      <View
        onLayout={(e) => setBarW(Math.round(e.nativeEvent.layout.width))}
        style={{
          borderRadius: radius.lg,
          backgroundColor: color.surfaceRaised,
          borderWidth: 1,
          borderColor: color.borderStrong,
          overflow: 'hidden',
        }}
      >
        {/* progress fill */}
        <View
          style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${pct * 100}%`, backgroundColor: color.accentSoft }}
        />
        {/* ONE row at every text size (design critique, Oct 2026): [−15] [Resting 0:20] [+15] [Skip].
            It used to wrap at large text: −15 and +15 on one line, Skip alone below, and the time
            pinned left over dead space. The pills keep one width; the clock shrinks to fit.
            The gap after the word is an en space, so this text never reads "Rest 0:30" (the rest
            picker's own option, which phone tests tap by that text).
            R-637 G5 (f, feel review 30 Nov 2026): the card's setting "Rest 0:30" and this countdown "Rest 0:11"
            read alike. The countdown now says "Resting 0:11" (as In use says "Resting · back in"). */}
        {/* R-705 (19g, run 46353334825): forced sideways the bar is ~211 dp wide, and the countdown between the
            pills got 0 dp and vanished. A bar that narrow stacks: the countdown on its own line, the three pills
            under it. The "In use opens after each set" line gives way to it there (no room for both; still spoken). */}
        {stacked ? clock : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: BAR_GAP, padding: BAR_GAP, paddingTop: stacked ? 0 : BAR_GAP }}>
          <TimerBtn label="−15" a11y="15 seconds less" onPress={() => addSec(-15)} />
          {stacked ? null : clock}
          <TimerBtn label="+15" a11y="15 seconds more" onPress={() => addSec(15)} />
          <TimerBtn label="Skip" a11y="Skip rest" onPress={() => skip()} />
        </View>
      </View>
      {checks.alertsOff ? (
        <Pressable
          onPress={() => {
            if (checks.alertsOff) openFixFor(checks.alertsOff);
            checks.dismissAlertsOff();
          }}
          accessibilityRole="button"
          accessibilityLabel={onIphone() ? `${IPHONE_ALERTS_OFF} Turn on notifications` : ALERTS_OFF_WORDS[checks.alertsOff].a11y}
          style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.md }}
          testID="rest-timer-bar-button-2"
        >
          <Icon name="volume" size={16} color={color.inkSecondary} />
          <Text style={{ flex: 1, fontFamily: type.bodyMedium, fontSize: type.size.sub, color: color.inkSecondary }}>
            {onIphone() ? IPHONE_ALERTS_OFF : ALERTS_OFF_WORDS[checks.alertsOff].text}{' '}
            <Text style={{ fontFamily: type.bodySemi, color: color.accent }}>Turn on</Text>
          </Text>
        </Pressable>
      ) : null}
      {ask}
      <MachineInUse visible={inUse} remaining={remaining} clock={fmtClock(remaining)} machine={machine ?? machineName(nextLabel)} kit={kit} previous={setLines.previous} next={setLines.next} exercise={inUseEx} onClose={() => setInUse(false)} />
    </View>
  );
}

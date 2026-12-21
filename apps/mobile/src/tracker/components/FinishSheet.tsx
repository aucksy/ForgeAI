/**
 * The calm Finish (Phase 2, LW-02 / -03 / -07 / -10 / -30). One stray tap no longer ends a
 * workout: Finish opens this sheet, which says in one glance what will be saved
 * ("5 exercises · 18 sets · 52 min") and asks only what matters:
 *  - rows that hold numbers but were never ticked — "Leave them out" (default) / "Save them";
 *  - a workout left open for hours — "Ended at 6:42 pm" (default) / "Now";
 *  - the workout's name — asked ONLY for a workout with no routine ("Evening workout" says
 *    nothing later); a routine's workout simply takes the routine's name, so names stay the same
 *    and become habit (owner, 13 Oct 2026: a name box on every finish read as renaming the
 *    routine). It can still be renamed later from the workout's page — and an optional note.
 * "Finish workout" saves; "Keep going", ×, back or a tap outside closes it and changes nothing.
 *
 * F438 part B (design D3): with `saveChoice` (a new set of exercises, not from a routine, worked out on the Finish
 * tap) the Name box holds the routine's name, a line says what a routine is for, and the footer reads
 * "Save as routine and finish" (sends saveRoutine true), "Just finish" (false) and "Keep going".
 */
import { useEffect, useMemo, useState } from 'react';
import { Pressable, Text, TextInput, useWindowDimensions, View } from 'react-native';

import { GhostButton, PrimaryButton, Sheet } from '@/components/ui';
import { buttonLabel, tightWindow } from '@/tracker/lib/narrowWindow';
import { color, radius, space, type } from '@/theme/tokens';

import {
  autoSpanText,
  clockTime,
  COUNT_IT,
  durationText,
  endDefault,
  finishOverview,
  lastActivity,
  overviewLine,
  suggestedEnd,
  untickedCounts,
  untickedQuestion,
  untickedWithNumbers,
} from '../services/finishCheck';
import { phoneUses24Hour } from '../services/restCard';
import { activeMs, type PauseState } from '../services/workoutPause';
import type { DraftExercise } from '../store/activeWorkoutStore';

export interface FinishChoice {
  keepUnticked: boolean;
  /** null = now. */
  endedAt: number | null;
  name: string;
  note: string;
  /** F438 part B: "Save as routine and finish" (true); "Just finish" and "Finish workout" send false. */
  saveRoutine: boolean;
}

/** F438 part B: the line under the Name box when the sheet offers the save. */
export const SAVE_CHOICE_LINE = 'Save these exercises as a routine to start them in one tap next time.';
export const SAVE_AND_FINISH = 'Save as routine and finish';
/**
 * TF-189 (run 50655137858, U705, 252 x 360 dp split window, his text size): the pinned "Save routine and finish"
 * wrapped to 3 lines (102 dp), the part that scrolls was left 72 dp tall and "Keep going" could not be reached.
 * In a tight window only, the pinned button reads one short line; the title "Finish?" says the rest, and the full
 * words stay spoken.
 */
export const SAVE_ROUTINE_TIGHT = 'Save routine';
export const JUST_FINISH = 'Just finish';

export interface FinishSheetProps {
  visible: boolean;
  exercises: DraftExercise[];
  startedAt: number;
  /** 15 Oct 2026: the workout timer's pauses — paused time never counts in the duration shown. */
  pause: PauseState;
  /** The routine's name, else "Evening workout". */
  defaultName: string;
  /** Show the Name box: only for a workout with no routine. */
  askName: boolean;
  /** The default rest, for "ended at the last tick + one rest". */
  defaultRestSec: number;
  saving: boolean;
  onFinish: (choice: FinishChoice) => void;
  onClose: () => void;
  /** Forgotten Finish: the time the app paused itself, which the member may still count. */
  autoSpan?: { from: number; to: number } | null;
  onCountAutoPause?: () => void;
  /** F438 part B: offer "Save as routine and finish". Read when the sheet opens; fixed while it is open. */
  saveChoice?: boolean;
}

/** One-of-many choice with a radio circle (DESIGN-LANGUAGE: Choices). 48 dp. */
function Choice({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={label}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.md,
        minHeight: 48,
        paddingHorizontal: space.md,
        borderRadius: radius.md,
        backgroundColor: selected ? color.accentSoft : pressed ? color.surface : 'transparent',
      })}
      testID="finish-sheet-press"
    >
      <View
        style={{
          width: 22,
          height: 22,
          borderRadius: 11,
          borderWidth: 2,
          borderColor: selected ? color.accent : color.borderStrong,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {selected ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: color.accent }} /> : null}
      </View>
      <Text style={{ flex: 1, fontFamily: type.bodySemi, fontSize: type.size.body, color: selected ? color.accent : color.ink }}>
        {label}
      </Text>
    </Pressable>
  );
}

function Question({ text }: { text: string }) {
  return <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.inkSecondary }}>{text}</Text>;
}

// Read when drawn: gym branding repaints the tokens.
const field = () => ({
  minHeight: 48,
  paddingHorizontal: space.md,
  paddingVertical: 10,
  borderRadius: radius.md,
  backgroundColor: color.surfaceSunken,
  borderWidth: 1,
  borderColor: color.borderStrong,
  fontFamily: type.body,
  fontSize: type.size.body,
  color: color.ink,
}) as const;

export function FinishSheet({
  visible,
  exercises,
  startedAt,
  pause,
  defaultName,
  askName,
  defaultRestSec,
  saving,
  onFinish,
  onClose,
  autoSpan,
  onCountAutoPause,
  saveChoice = false,
}: FinishSheetProps) {
  // Everything below is decided when the sheet opens, so the numbers stand still while it's up.
  const [openedAt, setOpenedAt] = useState(() => Date.now());
  const unticked = useMemo(() => untickedWithNumbers(exercises), [exercises]);
  // C1-11 (16 Oct 2026 audit): the question counts working sets and warm-ups apart.
  const untickedLine = useMemo(() => untickedQuestion(untickedCounts(exercises)), [exercises]);
  const tickedOnly = useMemo(() => finishOverview(exercises, false), [exercises]);
  const [keepUnticked, setKeepUnticked] = useState(false);
  // #6: from the member's last action — a tick (plus its rest) or a number typed after it.
  const suggested = useMemo(() => {
    const last = lastActivity(exercises, defaultRestSec);
    return suggestedEnd({ startedAt, lastTickAt: last.at, restSec: last.restSec, now: openedAt, pause });
  }, [exercises, startedAt, defaultRestSec, openedAt, pause]);
  const [useSuggested, setUseSuggested] = useState(true);
  const [name, setName] = useState(defaultName);
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!visible) return;
    const now = Date.now();
    setOpenedAt(now);
    // Leave unticked rows out — unless that would leave nothing at all to save.
    const keep = tickedOnly.sets === 0 && unticked > 0;
    setKeepUnticked(keep);
    setUseSuggested(endDefault({ keepUnticked: keep, startedAt, now, pause }) === 'suggested');
    setName(defaultName);
    setNote('');
    // Reset only when the sheet opens (or the default name arrives), not on every tick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, defaultName]);

  // #6: "Save them" means the member was still lifting after the last tick — the end moves to
  // Now (unless the workout has been open over 3 h). "Leave them out" goes back to the suggestion.
  const pickKeep = (keep: boolean): void => {
    setKeepUnticked(keep);
    // C1-11: warm-ups alone are no sign of lifting after the last tick — the end stays put.
    const working = keep && untickedCounts(exercises).sets > 0;
    setUseSuggested(endDefault({ keepUnticked: working, startedAt, now: openedAt, pause }) === 'suggested');
  };
  // #8: the phone's 12/24-hour setting (Android's own, else the locale's), read when it opens.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const h24 = useMemo(() => phoneUses24Hour(), [visible]);

  const overview = finishOverview(exercises, keepUnticked);
  const endedAt = suggested != null && useSuggested ? suggested : null;
  // The duration that will be saved: paused time left out (as the store saves it).
  const durationMs = activeMs(startedAt, pause, endedAt ?? openedAt);
  const nothing = overview.sets === 0;
  // R-705 (19g): one line in a narrow window ("Finish"), the long words spoken.
  const [footW, setFootW] = useState(0);
  const { fontScale, height: winH } = useWindowDimensions();
  const finishLong = nothing ? 'Tick a set to finish' : 'Finish workout';
  // R-705 (19g): forced sideways at large text the two pinned buttons did not fit and "Keep going" ran under the
  // system bar. There only Finish stays pinned; "Keep going" opens the part that scrolls, never hidden (a labelled
  // button is clearer than the x). U705 round 3 (run 50792008938, F438): at the end of that part it sat about 4 swipes
  // down a 120 dp strip, under "Just finish" and the routine line, so it now comes first, right after the facts line. The two-line title and the facts line then left that part 17 dp tall (run
  // 46368934650), too little to scroll, so the title is one line ("Finish?") and the facts line opens the body.
  const tight = tightWindow(winH, fontScale);
  const keepGoing = <GhostButton label="Keep going" onPress={onClose} />;
  const facts = overviewLine(overview, durationMs);
  const send = (saveRoutine: boolean): void => onFinish({ keepUnticked, endedAt, name, note, saveRoutine });
  // F438 part B: "Just finish" is today's plain finish (testID finish-save), so every test flow still finishes.
  const justFinish = (
    <GhostButton label={JUST_FINISH} testID="finish-save" disabled={nothing || saving} onPress={() => send(false)} />
  );
  const saveLong = nothing ? 'Tick a set to finish' : SAVE_AND_FINISH;

  return (
    <Sheet
      visible={visible}
      title={tight ? 'Finish?' : 'Finish workout?'}
      subtitle={tight ? undefined : facts}
      onClose={onClose}
      closeLabel="Keep going"
      footer={
        <View style={{ gap: space.sm }} onLayout={(e) => setFootW(Math.round(e.nativeEvent.layout.width))}>
          {/* TF-189 round 2 (run 50686836291): "Save routine" still wrapped to 2 lines (the button's wide side
              padding); in a tight window it is one line, so the part that scrolls keeps its room. */}
          {saveChoice ? (
            <PrimaryButton
              label={tight && !nothing ? SAVE_ROUTINE_TIGHT : buttonLabel(saveLong, footW, fontScale)}
              testID="finish-save-routine"
              accessibilityLabel={saveLong}
              oneLine={tight}
              icon="check"
              loading={saving}
              disabled={nothing || saving}
              onPress={() => send(true)}
            />
          ) : (
            <PrimaryButton
              label={buttonLabel(finishLong, footW, fontScale)}
              testID="finish-save"
              accessibilityLabel={finishLong}
              icon="check"
              loading={saving}
              disabled={nothing || saving}
              onPress={() => send(false)}
            />
          )}
          {saveChoice && !tight ? justFinish : null}
          {tight ? null : keepGoing}
        </View>
      }
    >
      {tight ? <Text style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkSecondary }}>{facts}</Text> : null}
      {tight ? keepGoing : null}
      {unticked > 0 ? (
        <View style={{ gap: space.xs }}>
          <Question text={untickedLine ?? ''} />
          <Choice label="Leave them out" selected={!keepUnticked} onPress={() => pickKeep(false)} />
          <Choice label="Save them" selected={keepUnticked} onPress={() => pickKeep(true)} />
        </View>
      ) : null}

      {autoSpan && onCountAutoPause ? (
        <View style={{ gap: space.xs }}>
          <Question text={autoSpanText(autoSpan, openedAt, h24)} />
          <GhostButton label={COUNT_IT} accessibilityLabel="Count the paused time in the workout" onPress={onCountAutoPause} />
        </View>
      ) : null}

      {suggested != null ? (
        <View style={{ gap: space.xs }}>
          <Question text={`Open for ${durationText(activeMs(startedAt, pause, openedAt))}. When did you finish?`} />
          <Choice label={`Ended at ${clockTime(suggested, openedAt, h24)}`} selected={useSuggested} onPress={() => setUseSuggested(true)} />
          <Choice label="Now" selected={!useSuggested} onPress={() => setUseSuggested(false)} />
        </View>
      ) : null}

      {askName ? (
      <View style={{ gap: space.xs }}>
        <Question text="Name" />
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder={defaultName}
          placeholderTextColor={color.inkFaint}
          maxLength={60}
          returnKeyType="done"
          accessibilityLabel="Workout name"
          style={[field(), { fontFamily: type.bodySemi }]}
        />
        {saveChoice ? (
          <Text style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkSecondary }}>{SAVE_CHOICE_LINE}</Text>
        ) : null}
      </View>
      ) : null}
      <View style={{ gap: space.xs, marginBottom: space.sm }}>
        <Question text="Note (optional)" />
        <TextInput
          value={note}
          onChangeText={setNote}
          placeholder="How did it go?"
          placeholderTextColor={color.inkFaint}
          multiline
          maxLength={500}
          accessibilityLabel="Workout note, optional"
          style={[field(), { textAlignVertical: 'top' }]}
        />
      </View>
      {tight && saveChoice ? justFinish : null}
    </Sheet>
  );
}

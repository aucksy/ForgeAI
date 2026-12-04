/**
 * Rest-length picker (Phase 1). Used three ways:
 *  - per exercise (from the exercise card) and per routine exercise: `defaultSec` given, its cell picks "the default";
 *  - for the default rest (Profile → Workout): no `defaultSec`.
 *
 * Phase 2, packet D:
 *  - RT-09: lengths up to 10:00, plus "Custom" (minutes and seconds typed in). A length that is
 *    not in the list (an old 1:15, a 7:00 from an import) shows as the selected Custom chip.
 *  - RT-11: `onChoose` may report that the choice could not be saved; the sheet then stays open
 *    with the parent's short message (`error`) instead of closing as if it were kept.
 *
 * R-637 round 2 (feel review, 30 Nov 2026): the times sit in an even grid, every row the same count (fewer per row
 * at large text). The line under the title runs under the title row (finding 23).
 * Round 3 (feel review and code review, 30 Nov 2026):
 *  - F7: "Off" has its own full-width row above the times, so nobody taps it for 0:30.
 *  - F5: the default's own time is in the grid (no hole between 1:00 and 2:00), marked "Default" under the time;
 *    its cell picks the default (null). A default of off marks the Off row instead.
 *  - F6: every cell (Custom too, the grid's last cell) has one width from the grid's measured width.
 *  - F1, F8: one filled look for the one choice in use (`restChoiceSelected`), and a line above the choices says
 *    which ("Now: 2:00", "Now: 1:30, the default").
 *  - F2: "Custom" swaps the grid for the entry: the range, two big boxes (the keyboard opens on the minutes), a
 *    filled "Use 2:45" button and "Back to the list". The sheet is short then, so it sits above the keyboard (the
 *    shared sheet pads by the keyboard and scrolls).
 *    Round 4 (item 19d): at the largest text the entry was taller than the room above the keyboard, and "Use 2:00"
 *    sat half under the sheet's lower edge. "Use 2:45" alone is now the sheet's footer, pinned under the
 *    scrolling body, so it always shows above the keyboard; the boxes, their error lines and "Back to the list"
 *    scroll (review: error lines in the footer would take room from the boxes).
 *  - C7: until the grid is measured for this window size (and again after a turn), it draws no chip, takes no
 *    touch and hides from TalkBack; round 2 only made it see-through.
 * R-700 (C-83): in a routine, the cell that picks "nothing set here" is the exercise's own saved rest when it has
 * one, so the routine editor passes that time with `defaultWord` "Usual": the cell is marked "Usual" (spoken
 * "Rest 2:30, usual") and the line says "Now: 2:30, this exercise's usual". Everywhere else it stays "Default".
 */
import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, TextInput, View, useWindowDimensions } from 'react-native';

import { InlineError } from '@/components/ui/InlineError';
import { color, radius, space, type } from '@/theme/tokens';

import { boxSelection, freshDigits, measuredWidth, restCellWidth, restChoiceSelected, restGridColumns, restGridRows, restGridTimes, restNowLine, restUsualNowLine } from '../lib/restButton';
import { fmtRest, parseCustomRest } from '../services/restRules';
import { TrackerSheet } from './TrackerSheet';

/** The gap between cells (space.sm), as `restCellWidth` counts it. */
const GAP = space.sm;

function Chip({
  label,
  caption,
  selected,
  a11y,
  width,
  onPress,
}: {
  label: string;
  /** A second, smaller line under the label ("Default"). */
  caption?: string;
  selected: boolean;
  a11y: string;
  /** Round 3 (F6): the cell's width, the same for every cell (a full-width row passes the grid's width). */
  width: number;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={a11y}
      style={{
        width,
        minHeight: 48,
        paddingHorizontal: space.sm,
        paddingVertical: space.xs,
        borderRadius: radius.pill,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        // F1: the one choice in use is filled; every other one is plain.
        borderColor: selected ? color.accent : color.border,
        backgroundColor: selected ? color.accent : color.surface,
      }}
      testID="rest-picker-sheet-press"
    >
      <Text style={{ fontFamily: type.monoBold, fontSize: type.size.sub, color: selected ? color.onAccent : color.ink }}>{label}</Text>
      {caption ? (
        <Text style={{ fontFamily: type.body, fontSize: type.size.caption, color: selected ? color.onAccent : color.inkSecondary }}>
          {caption}
        </Text>
      ) : null}
    </Pressable>
  );
}

function NumBox({
  value,
  onChange,
  label,
  a11y,
  autoFocus,
}: {
  value: string;
  onChange: (t: string) => void;
  label: string;
  a11y: string;
  autoFocus?: boolean;
}) {
  // Round 3 (H): true from a focus or a tap until the next key, which then replaces the number (freshDigits).
  const fresh = useRef(true);
  // Round 4 (Device QA 46354041076): the box selects the whole number itself while fresh; after a key it sets no
  // cursor (boxSelection). A ref decides each key (two quick keys arrive before a redraw); this state draws it.
  const [whole, setWhole] = useState(true);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
      <TextInput
        value={value}
        onChangeText={(t) => {
          const next = fresh.current ? freshDigits(value, t) : t.replace(/[^0-9]/g, '').slice(0, 2);
          fresh.current = false;
          setWhole(false);
          onChange(next);
        }}
        onFocus={() => {
          fresh.current = true;
          setWhole(true);
        }}
        onPressIn={() => {
          fresh.current = true;
          setWhole(true);
        }}
        keyboardType="number-pad"
        autoFocus={autoFocus}
        // R-637 round 2: a tap selects the number already there, so typing replaces it ("2" never becomes "22").
        // Round 4: set here, not by Android's select-on-focus, which selected the first key again after a redraw.
        selection={boxSelection(whole, value.length)}
        accessibilityLabel={a11y}
        placeholder="0"
        placeholderTextColor={color.inkFaint}
        style={{
          // Round 3 (F2): big boxes, a clear edge.
          minWidth: 72,
          minHeight: 56,
          paddingHorizontal: space.md,
          borderRadius: radius.md,
          borderWidth: 2,
          borderColor: color.accent,
          backgroundColor: color.surface,
          color: color.ink,
          fontFamily: type.monoBold,
          fontSize: type.size.h2,
          textAlign: 'center',
        }}
      />
      <Text style={{ fontFamily: type.body, fontSize: type.size.body, color: color.inkSecondary }}>{label}</Text>
    </View>
  );
}

export function RestPickerSheet({
  visible,
  title,
  subtitle,
  value,
  defaultSec,
  defaultWord = 'Default',
  error,
  onChoose,
  onClose,
}: {
  visible: boolean;
  title: string;
  subtitle?: string;
  /** Current choice: seconds, or null for "use default" (only when defaultSec is given). */
  value: number | null;
  /** When given, the default's cell (marked "Default") picks the default and maps to null. */
  defaultSec?: number;
  /** R-700: what that cell is called. "Usual" when it is the exercise's own saved rest (the routine editor). */
  defaultWord?: 'Default' | 'Usual';
  /** RT-11: a short line shown when the last choice could not be saved. */
  error?: string | null;
  onChoose: (sec: number | null) => void;
  onClose: () => void;
}) {
  // C7: the grid's own measured width (R-690: never the window's, which is wrong after a turn), stamped with the
  // window width it was measured at; the window only tells a stale measure apart.
  const win = useWindowDimensions();
  const [measure, setMeasure] = useState<{ w: number; win: number } | null>(null);
  const gridW = measuredWidth(measure, win.width);
  const ready = gridW > 0;
  const columns = restGridColumns(gridW, win.fontScale);
  const cellW = restCellWidth(gridW, columns, GAP);
  const [editing, setEditing] = useState(false);
  const [min, setMin] = useState('');
  const [sec, setSec] = useState('');
  const [bad, setBad] = useState(false);

  useEffect(() => {
    if (!visible) {
      setMeasure(null);
      return;
    }
    setEditing(false);
    setBad(false);
    const start = value != null && value > 0 ? value : 0;
    setMin(start ? String(Math.floor(start / 60)) : '');
    setSec(start ? String(start % 60).padStart(2, '0') : '');
  }, [visible, value]);

  const typed = parseCustomRest(min, sec);
  const useCustom = (): void => {
    if (typed == null) {
      setBad(true);
      return;
    }
    setBad(false);
    onChoose(typed);
  };
  const usual = defaultWord === 'Usual' && defaultSec != null;
  const nowLine = usual && defaultSec != null ? restUsualNowLine(value, defaultSec) : restNowLine(value, defaultSec);
  const customIn = restChoiceSelected('custom', value, defaultSec) && value != null;

  return (
    <TrackerSheet
      visible={visible}
      title={title}
      subtitle={subtitle}
      subtitleBelow
      onClose={onClose}
      // Round 4 (19d): while typing, the main button is pinned under the scrolling body, above the keyboard.
      footer={editing ? (
        <Pressable
          onPress={useCustom}
          accessibilityRole="button"
          accessibilityLabel="Use this rest"
          style={{
            minHeight: 48,
            paddingHorizontal: space.lg,
            borderRadius: radius.pill,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: color.accent,
          }}
          testID="rest-picker-sheet-use-this-rest"
        >
          <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.body, color: color.onAccent }}>
            {typed != null ? `Use ${fmtRest(typed)}` : 'Use'}
          </Text>
        </Pressable>
      ) : undefined}
    >
      {nowLine ? (
        <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.ink, marginBottom: space.md }}>{nowLine}</Text>
      ) : null}
      {editing ? (
        <View style={{ gap: space.md }}>
          <Text style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkSecondary }}>
            Type minutes and seconds. From 0:05 to 10:00.
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.lg }}>
            <NumBox autoFocus value={min} onChange={setMin} label="min" a11y="Minutes" />
            <NumBox value={sec} onChange={setSec} label="sec" a11y="Seconds" />
          </View>
          {bad ? <InlineError message="Pick a rest from 0:05 to 10:00." /> : null}
          <Pressable
            onPress={() => {
              setBad(false);
              setEditing(false);
            }}
            accessibilityRole="button"
            style={{ minHeight: 48, alignItems: 'center', justifyContent: 'center' }}
            testID="rest-picker-sheet-back-to-the-list"
          >
            <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.accent }}>Back to the list</Text>
          </Pressable>
        </View>
      ) : (
        <View
          // A new window size (a turn) draws a new grid, measured again before any chip shows.
          key={`grid-${win.width}`}
          onLayout={(e) => setMeasure({ w: e.nativeEvent.layout.width, win: win.width })}
          pointerEvents={ready ? 'auto' : 'none'}
          importantForAccessibility={ready ? 'auto' : 'no-hide-descendants'}
          accessibilityElementsHidden={!ready}
          style={{ gap: GAP }}
        >
          {ready ? (
            <>
              <View style={{ marginBottom: space.sm }}>
                <Chip
                  label="Off"
                  caption={defaultSec === 0 ? defaultWord : undefined}
                  selected={restChoiceSelected('off', value, defaultSec)}
                  a11y={defaultSec !== 0 ? 'Rest timer off' : usual ? 'Rest timer off, usual' : 'Rest timer off, default'}
                  width={gridW}
                  onPress={() => onChoose(defaultSec === 0 ? null : 0)}
                />
              </View>
              {restGridRows([...restGridTimes(defaultSec), 'custom' as const], columns).map((row, i) => (
                <View key={`row-${i}`} style={{ flexDirection: 'row', gap: GAP }}>
                  {row.map((s, j) =>
                    s == null ? (
                      <View key={`blank-${j}`} style={{ width: cellW }} />
                    ) : s === 'custom' ? (
                      <Chip
                        key="custom"
                        label={customIn && value != null ? fmtRest(value) : 'Custom'}
                        caption={customIn ? 'Custom' : undefined}
                        selected={restChoiceSelected('custom', value, defaultSec)}
                        a11y={customIn && value != null ? `Custom rest, ${fmtRest(value)}. Change` : 'Custom rest'}
                        width={cellW}
                        onPress={() => setEditing(true)}
                      />
                    ) : (
                      <Chip
                        key={s}
                        label={fmtRest(s)}
                        caption={s === defaultSec ? defaultWord : undefined}
                        selected={restChoiceSelected(s, value, defaultSec)}
                        a11y={s !== defaultSec ? `Rest ${fmtRest(s)}` : usual ? `Rest ${fmtRest(s)}, usual` : `Rest ${fmtRest(s)}, default`}
                        width={cellW}
                        onPress={() => onChoose(s === defaultSec ? null : s)}
                      />
                    ),
                  )}
                </View>
              ))}
            </>
          ) : null}
        </View>
      )}
      {error ? (
        <View style={{ marginTop: space.md }}>
          <InlineError message={error} />
        </View>
      ) : null}
    </TrackerSheet>
  );
}

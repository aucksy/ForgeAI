/**
 * F438 (part A, design D1): the body-part card on the Workout tab, where "Start empty workout" was.
 *  - Full: "Which body parts do you want to train?", 6 picture tiles (Chest, Back, Shoulders, Arms, Legs, Core;
 *    tick several), then 2 equal buttons side by side (owner, 19 Dec 2026): "Empty workout" (spoken "Start empty
 *    workout", R-436's start) and "Next" (greyed out until a tile is ticked, then "Next (2)"; opens "Pick exercises").
 *  - Slim (members who start from routines, under Up next): one row "Pick body parts for a different workout"
 *    with a down arrow; a tap opens the full card in place (the row stays as its heading, the arrow turns up).
 *    It starts closed each time the tab is drawn anew; "Start empty workout" stays under the row.
 * The ticks live in pickStore (kept while the app stays open; cleared when a workout starts from them).
 */
import { useContext, useRef, useState, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

import { GhostButton, Icon, PrimaryButton, ScreenReveal } from '@/components/ui';
import { tap } from '@/lib/haptics';
import { accentTint } from '@/theme/tint';
import { color, radius, space, type } from '@/theme/tokens';

import type { BodyFigure } from '../catalog/bodyMapPaths';
import { BIG_TILE_USED, EMPTY_WORKOUT_SPOKEN, EMPTY_WORKOUT_WORD, nextLabel, nextSpoken, sharedTileWordSize } from '../lib/bodyPartCard';
import { PART_LABEL, PART_ORDER, usePickStore, type Part } from '../store/pickStore';
import { useTrackerPrefs } from '../store/trackerPrefsStore';
import { BodyPartArt } from './BodyPartArt';

const HEADING = 'Which body parts do you want to train?';
// F649 (R-1406): the full card's heading while "We make your workout plan" stands above it.
// R-1428: short, so it stays on one line beside the small video button.
const UNDER_PLAN_HEADING = 'Or pick body parts';
const SLIM_LINE = 'Pick body parts for a different workout';
// F438 (owner yes 19 Dec 2026, R-1103 #13): the short card for members with saved routines.
const SHORT_HEADING = 'Train by body part';
const SHORT_HINT = 'Tick one or more body parts, then tap Next.';
// The small tiles' grid: 4 dp between tiles side by side (so each word has room), 8 dp between the 2 rows.
const SMALL_GRID = { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.xs, rowGap: space.sm } as const;

function Tile({ part, figure, checked, onPress, small = false, wordSize, testID }: { part: Part; figure: BodyFigure; checked: boolean; onPress: (p: Part) => void; small?: boolean; wordSize?: number; testID: string }) {
  return (
    <Pressable
      onPress={() => onPress(part)}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={PART_LABEL[part]}
      testID={testID}
      style={({ pressed }) => ({
        flexBasis: '30%',
        flexGrow: 1,
        alignItems: 'center',
        // F438 short card: one row per tile (small picture beside the word), 44 dp tall.
        flexDirection: small ? 'row' : 'column',
        justifyContent: 'center',
        minHeight: small ? 44 : undefined,
        // F438 (main chat, 19 Dec 2026): on the small tiles "Shoulders" (about 62 dp at 13 sp) shrank to fit 52 dp,
        // so it looked smaller than the other 5 words. A 20 dp picture, 2 dp beside it and 2 dp side padding (with
        // the narrower gap between small tiles below) give the word about 65 dp at 360 dp, so all 6 match.
        gap: small ? 2 : space.xs,
        // F438 (main chat, 19 Dec 2026): a ticked tile's border is 1 dp thicker; its padding is 1 dp less, so the
        // tile keeps its size and nothing under it moves.
        paddingVertical: (small ? space.xs : space.sm) - (checked ? 1 : 0),
        paddingHorizontal: (small ? 2 : space.xs) - (checked ? 1 : 0),
        borderRadius: radius.md,
        borderWidth: checked ? 2 : 1,
        borderColor: checked ? color.accent : color.border,
        backgroundColor: checked ? accentTint(0.1) : pressed ? color.surfaceRaised : color.surfaceSunken,
      })}
    >
      <BodyPartArt part={part} figure={figure} size={small ? 20 : 72} />
      {/* F438 UAT (run 50220827553): at 360 dp and font 1.3 "Shoulders" showed as "Should…"; the word now
          shrinks to fit its tile instead of being cut. */}
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.7}
        style={{ flexShrink: 1, fontFamily: type.bodySemi, fontSize: wordSize ?? (small ? type.size.sub : type.size.body), color: color.ink }}
      >
        {PART_LABEL[part]}
      </Text>
      {checked ? (
        // Lab round 3 (run 50479133785): on the small tiles the tick sat on the word ("Ches✓t"). There it now sits
        // on the tile's corner, as the pick tray's number does; the big tiles keep it inside, above the word.
        <View
          style={{
            position: 'absolute',
            top: small ? -6 : space.xs,
            right: small ? -6 : space.xs,
            width: small ? 18 : 20,
            height: small ? 18 : 20,
            borderRadius: small ? 9 : 10,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: color.accent,
          }}
        >
          <Icon name="check" size={13} color={color.onAccent} />
        </View>
      ) : null}
    </Pressable>
  );
}

function StartEmptyLink({ onPress, testID }: { onPress: () => void; testID: string }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Start empty workout"
      testID={testID}
      style={({ pressed }) => ({ minHeight: 48, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
    >
      <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.body, color: color.accentBright }}>Start empty workout</Text>
    </Pressable>
  );
}

export function BodyPartCard({ size, onNext, onStartEmpty, underPlan, help }: { size: 'full' | 'short' | 'slim' | 'closed'; onNext: () => void; onStartEmpty: () => void; underPlan?: boolean; help?: ReactNode }) {
  const parts = usePickStore((s) => s.parts);
  const togglePart = usePickStore((s) => s.togglePart);
  const figure = useTrackerPrefs((s) => s.bodyFigure);
  // Slim: closed each time this card is drawn anew.
  const [open, setOpen] = useState(false);
  const reveal = useContext(ScreenReveal);
  const cardRef = useRef<View>(null);
  const wantReveal = useRef(false);
  // 1b proof find (20 Dec 2026): one word size for all 6 small tiles, set by the longest word (lib sharedTileWordSize).
  const [gridW, setGridW] = useState(0);
  const [wordW, setWordW] = useState(0);
  const wordSize = sharedTileWordSize({ gridW, wordW, base: type.size.sub, gap: space.xs });
  // Proof find 1221 (21 Dec 2026): the same for the 6 big tiles of the full card ("Shoulders" shrank alone there too).
  const [bigGridW, setBigGridW] = useState(0);
  const [bigWordW, setBigWordW] = useState(0);
  const bigWordSize = sharedTileWordSize({ gridW: bigGridW, wordW: bigWordW, base: type.size.body, gap: space.sm, used: BIG_TILE_USED });
  const onTile = (p: Part): void => {
    tap();
    togglePart(p);
  };
  const full = size === 'full' || open;
  // One tile set and one link for every size, so each control is written (and named) once.
  const tileRow = (small: boolean) =>
    PART_ORDER.map((p) => <Tile key={p} part={p} figure={figure} checked={parts.includes(p)} onPress={onTile} small={small} wordSize={small ? wordSize : bigWordSize} testID={`body-part-${p}`} />);
  const longest = PART_ORDER.map((p) => PART_LABEL[p]).reduce((a, b) => (b.length > a.length ? b : a));
  const smallGrid = (
    <View style={SMALL_GRID} onLayout={(e) => setGridW(e.nativeEvent.layout.width)}>
      {/* Not seen or read: measures the longest word at the normal small size. */}
      <Text
        numberOfLines={1}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        onLayout={(e) => setWordW(e.nativeEvent.layout.width)}
        style={{ position: 'absolute', opacity: 0, fontFamily: type.bodySemi, fontSize: type.size.sub }}
      >
        {longest}
      </Text>
      {tileRow(true)}
    </View>
  );
  // Only the slim row, still closed, keeps the plain link under it.
  const startLink = <StartEmptyLink onPress={onStartEmpty} testID="body-part-start-empty" />;
  // F438 (owner, 19 Dec 2026: "why its not symmetrical"): every open card ends in 2 equal buttons side by side, the
  // same height and the same round ends. Left: a workout with no exercises (no tick needed). Right: Next, greyed out
  // until a tile is ticked, then counting the ticks.
  const actions = (
    <View style={{ flexDirection: 'row', gap: space.sm }}>
      <View style={{ flex: 1 }}>
        <GhostButton label={EMPTY_WORKOUT_WORD} accessibilityLabel={EMPTY_WORKOUT_SPOKEN} onPress={onStartEmpty} oneLine testID="body-part-start-empty" />
      </View>
      <View style={{ flex: 1 }}>
        <PrimaryButton
          label={nextLabel(parts.length)}
          accessibilityLabel={nextSpoken(parts.length)}
          disabled={parts.length === 0}
          onPress={onNext}
          oneLine
          minHeight={50}
          testID="body-part-next"
        />
      </View>
    </View>
  );
  const hint = <Text style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkSecondary }}>{SHORT_HINT}</Text>;

  if (size === 'closed') {
    // F438 lab (owner direction 19 Dec 2026): under the short routine list, one closed row; a tap opens the 6 small
    // tiles, the hint and the 2 buttons ("Empty workout", "Next").
    // 1b proof find (20 Dec 2026): with 3 or more routines the row sits low, and the opened buttons fell below the
    // screen's edge. Once the opened card is drawn, the page scrolls just enough to show all of it.
    return (
      <View
        ref={cardRef}
        onLayout={() => {
          if (!wantReveal.current) return;
          wantReveal.current = false;
          reveal?.(cardRef.current);
        }}
        style={{ backgroundColor: color.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: color.border }}
      >
        <Pressable
          onPress={() => {
            tap();
            wantReveal.current = !open;
            setOpen((o) => !o);
          }}
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          accessibilityLabel={SHORT_HEADING}
          testID="body-part-closed"
          style={({ pressed }) => ({ minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.md, opacity: pressed ? 0.7 : 1 })}
        >
          <BodyPartArt part="chest" figure={figure} size={28} />
          <Text style={{ flex: 1, fontFamily: type.heading, fontSize: type.size.h3, color: color.ink }}>{SHORT_HEADING}</Text>
          <View style={{ transform: [{ rotate: open ? '-90deg' : '90deg' }] }}>
            <Icon name="chevron-right" size={18} color={color.inkSecondary} />
          </View>
        </Pressable>
        {open ? (
          <View style={{ paddingHorizontal: space.md, paddingBottom: space.sm, gap: space.sm }}>
            {smallGrid}
            {hint}
            {actions}
          </View>
        ) : null}
      </View>
    );
  }

  if (size === 'short') {
    // F438 (owner yes 19 Dec 2026, board H53MTK8VaJbFKM5rvsyGa6; his "why its not symmetrical" the same day): the
    // heading alone on one line, 6 small tiles in 2 rows, the hint, then the 2 equal buttons.
    return (
      <View
        style={{ backgroundColor: color.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: color.border, padding: space.md, gap: space.sm }}
        testID="body-part-short"
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <Text accessibilityRole="header" style={{ flex: 1, fontFamily: type.heading, fontSize: type.size.h3, color: color.ink }}>
            {SHORT_HEADING}
          </Text>
          {help}
        </View>
        {smallGrid}
        {hint}
        {actions}
      </View>
    );
  }

  const tiles = (
    <View style={{ gap: space.md }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }} onLayout={(e) => setBigGridW(e.nativeEvent.layout.width)}>
        {/* Not seen or read: measures the longest word at the normal big size. */}
        <Text
          numberOfLines={1}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          onLayout={(e) => setBigWordW(e.nativeEvent.layout.width)}
          style={{ position: 'absolute', opacity: 0, fontFamily: type.bodySemi, fontSize: type.size.body }}
        >
          {longest}
        </Text>
        {tileRow(false)}
      </View>
      {actions}
    </View>
  );

  return (
    <View style={{ gap: space.xs }}>
      <View
        style={{
          backgroundColor: color.surface,
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor: color.border,
          padding: space.md,
          gap: space.md,
        }}
      >
        {size === 'slim' ? (
          // The help button stands beside the row, not in it: a tap on it must not open the card.
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
            <Pressable
              onPress={() => {
                tap();
                setOpen((o) => !o);
              }}
              accessibilityRole="button"
              accessibilityState={{ expanded: open }}
              accessibilityLabel={SLIM_LINE}
              testID="body-part-slim"
              style={({ pressed }) => ({ flex: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: space.sm, opacity: pressed ? 0.7 : 1 })}
            >
              <BodyPartArt part="chest" figure={figure} size={28} />
              <Text style={{ flex: 1, fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink }}>{SLIM_LINE}</Text>
              <View style={{ transform: [{ rotate: open ? '-90deg' : '90deg' }] }}>
                <Icon name="chevron-right" size={18} color={color.inkSecondary} />
              </View>
            </Pressable>
            {help}
          </View>
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
            <Text accessibilityRole="header" style={{ flex: 1, fontFamily: type.heading, fontSize: type.size.h3, color: color.ink }}>
              {underPlan ? UNDER_PLAN_HEADING : HEADING}
            </Text>
            {help}
          </View>
        )}
        {full ? tiles : startLink}
      </View>
    </View>
  );
}

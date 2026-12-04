/**
 * Plain bottom sheet for the workout screen's small choices (Phase 1). Now a thin name for the
 * shared `Sheet` in components/ui, which scrolls when its content is taller than the screen
 * (LW-16 / EX-11) — every sheet built on this gets that for free. New code: use `Sheet`.
 *
 * 13 Oct 2026: a sheet whose choices apply at once and that STAYS open after one (Set type, with
 * RPE) passes `onDone` + `changed`: a ✓ "Done" then shows beside the × once something changed
 * (`DoneSheet`). Sheets that close on the choice itself (rest, counting, superset, swap) need none.
 * R-637 round 2: a sheet with a long line under its title (the rest picker) passes `subtitleBelow`, so the line
 * runs under the title row and the × sits beside the title alone.
 * R-637 round 4 (19d): `footer` pins a sheet's main button under its scrolling body, in both sheets.
 */
import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Sheet, SheetRow as SharedRow, type SheetRowProps } from '@/components/ui/Sheet';
import { color, radius, space, type } from '@/theme/tokens';

import { DoneSheet } from './DoneSheet';

/**
 * R-637 round 3 (C3, 30 Nov 2026): a row that shows a value beside its label ("Join superset A" + "Leg Curl + Leg
 * Extension") broke the label mid-word at the largest text ("Join supe / rset A") in the shared row. Every sheet built
 * on this one now gets the wrapping row for those; a row without a value keeps the shared row, unchanged.
 */
export function SheetRow(props: SheetRowProps) {
  return props.value ? <MenuRow {...props} /> : <SharedRow {...props} />;
}

/**
 * One tappable row of the exercise card's ••• menu: leading glyph, label, optional value. 48 dp tall. The same
 * props and spoken label as the shared row in components/ui.
 *
 * R-637 G5 (e, feel review 30 Nov 2026): at the largest text the shared row broke a menu word mid-word
 * ("Counti / ng"): its label takes `flex: 1` and its value never shrinks, so a long value squeezes the label
 * narrower than one word. Here label and value share a wrapping line: when both do not fit, the value moves
 * under the label, and a long label wraps between words. Round 2 (finding 19): a value that moved down sits at
 * the left, under its label (it sat far right, on its own). Round 3 (C3): every sheet's row with a value uses it.
 */
export function MenuRow({ label, value, leading, danger, onPress, selected }: SheetRowProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={selected != null ? { selected } : undefined}
      accessibilityLabel={value ? `${label}, ${value}` : label}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.md,
        minHeight: 48,
        paddingHorizontal: space.md,
        paddingVertical: space.xs,
        borderRadius: radius.md,
        backgroundColor: selected ? color.accentSoft : pressed ? color.surface : 'transparent',
      })}
      testID="tracker-sheet-press"
    >
      {leading ? <View style={{ width: 24, alignItems: 'center' }}>{leading}</View> : null}
      <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.md }}>
        <Text
          style={{
            flexGrow: 1,
            flexShrink: 1,
            fontFamily: type.bodySemi,
            fontSize: type.size.body,
            color: danger ? color.criticalText : selected ? color.accent : color.ink,
          }}
        >
          {label}
        </Text>
        {value ? (
          <Text style={{ flexShrink: 1, fontFamily: type.monoBold, fontSize: type.size.sub, color: color.inkSecondary }}>
            {value}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

export function TrackerSheet({
  visible,
  title,
  subtitle,
  onClose,
  onDone,
  changed = false,
  subtitleBelow = false,
  footer,
  children,
}: {
  visible: boolean;
  title: string;
  subtitle?: string;
  /** The subtitle runs under the title row, the full width, so the × lines up with the title (R-637 round 2). */
  subtitleBelow?: boolean;
  onClose: () => void;
  /** ✓ "Done" beside the × (keep and close), shown once `changed`. */
  onDone?: () => void;
  changed?: boolean;
  /** The main button, pinned under the scrolling body so the keyboard never hides it. */
  footer?: ReactNode;
  children: ReactNode;
}) {
  if (onDone || subtitleBelow) {
    return (
      <DoneSheet
        visible={visible}
        title={title}
        subtitle={subtitle}
        subtitleBelow={subtitleBelow}
        onClose={onClose}
        onDone={onDone ?? onClose}
        showDone={onDone ? changed : false}
        footer={footer}
      >
        {children}
      </DoneSheet>
    );
  }
  return (
    <Sheet visible={visible} title={title} subtitle={subtitle} onClose={onClose} footer={footer}>
      {children}
    </Sheet>
  );
}

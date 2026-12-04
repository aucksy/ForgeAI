/**
 * Swap an exercise (Phase 4): up to four that fit — the same movement or main muscle, the
 * member's equipment and sore areas — each with the reason in a few words.
 * R-750 (F249): with `carryFrom`, a switch on top ("Use my Bench Press numbers", ON each time the sheet opens) says
 * whether the picked exercise starts from the old one's numbers; the pick hands its value back.
 */
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { ToggleRow } from '@/components/settings/SettingRow';

import { color, radius, space, type } from '@/theme/tokens';

import type { Alternative } from '../plans/builder';
import { Glyph } from './TrackerGlyph';
import { TrackerSheet } from './TrackerSheet';

export function SwapSheet({
  visible,
  name,
  options,
  note,
  onPick,
  onPickAny,
  onClose,
  carryFrom,
}: {
  visible: boolean;
  /** The exercise being swapped. */
  name: string;
  options: readonly Alternative[];
  /** A line under the title ("For this workout only" / "In this routine from now on"). */
  note: string;
  /** `carry` = the switch's value (false when the sheet shows no switch). */
  onPick: (a: Alternative, carry: boolean) => void;
  /** LW-31: "Choose any exercise" — the full picker, for when none of these fits. */
  onPickAny?: () => void;
  onClose: () => void;
  /** R-750: the old exercise's name when it has numbers to carry (today's sets or last time's); absent = no switch. */
  carryFrom?: string | null;
}) {
  const [carry, setCarry] = useState(true);
  // Fresh ON each time the sheet opens.
  useEffect(() => {
    if (visible) setCarry(true);
  }, [visible]);
  const showCarry = !!carryFrom && options.length > 0;
  return (
    <TrackerSheet visible={visible} title={`Swap ${name}`} subtitle={note} onClose={onClose}>
      {showCarry ? (
        <ToggleRow title={`Use my ${carryFrom} numbers`} caption="They show as a guide on an exercise you have not logged yet." value={carry} onChange={setCarry} />
      ) : null}
      {options.length === 0 ? (
        <Text style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkMuted }}>
          {onPickAny ? 'Nothing in the library is a close match. Choose any exercise below.' : 'Nothing else in the library fits here. Add any exercise by hand instead.'}
        </Text>
      ) : (
        <View style={{ gap: 2 }}>
          {options.map((o) => (
            <Pressable
              key={o.key}
              onPress={() => onPick(o, showCarry && carry)}
              accessibilityRole="button"
              accessibilityLabel={`Swap to ${o.name}. ${o.reason}`}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: space.md,
                minHeight: 56,
                paddingHorizontal: space.md,
                borderRadius: radius.md,
                backgroundColor: pressed ? color.surface : 'transparent',
              })}
              testID="swap-sheet-swap-to"
            >
              <Glyph name="swap" size={18} color={color.accent} />
              <View style={{ flex: 1 }}>
                <Text numberOfLines={2} style={{ fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink }}>
                  {o.name}
                </Text>
                <Text numberOfLines={1} style={{ fontFamily: type.body, fontSize: type.size.caption, color: color.inkMuted }}>
                  {o.reason}
                </Text>
              </View>
            </Pressable>
          ))}
        </View>
      )}
      {onPickAny ? (
        <Pressable
          onPress={onPickAny}
          accessibilityRole="button"
          accessibilityLabel="Choose any exercise"
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: space.md,
            minHeight: 48,
            paddingHorizontal: space.md,
            borderRadius: radius.md,
            backgroundColor: pressed ? color.surface : 'transparent',
          })}
          testID="swap-sheet-choose-any-exercise"
        >
          <Glyph name="list" size={18} color={color.accent} />
          <Text style={{ flex: 1, fontFamily: type.bodySemi, fontSize: type.size.body, color: color.accent }}>
            Choose any exercise
          </Text>
        </Pressable>
      ) : null}
    </TrackerSheet>
  );
}

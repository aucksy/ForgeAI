/**
 * R-630 3e: the sharing box on the join screen (words and rules in joinSharing.ts). One real checkbox for TalkBack,
 * empty at first; an "i" that fills and grows while its explanation is open; "Choose one by one" opens the three
 * switches with the same names as Settings → Your gym. Every touch target is at least 48 dp.
 */
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { ToggleRow } from '@/components/settings/SettingRow';
import { color, space, type } from '@/theme/tokens';

import { boxState, fromBox, SHARING_WORDS, type SharingChoice } from './joinSharing';

export function JoinSharingBox({
  choice,
  onChange,
  optional = SHARING_WORDS.optional,
}: {
  choice: SharingChoice;
  onChange: (c: SharingChoice) => void;
  /** The line under the box (the re-ask sheet says the member stays in the gym either way). */
  optional?: string;
}) {
  const [infoOpen, setInfoOpen] = useState(false);
  const [oneByOne, setOneByOne] = useState(false);
  const state = boxState(choice);
  const ticked = state === 'on';
  const textStyle = { fontFamily: type.body, fontSize: type.size.sub, color: color.inkSecondary, lineHeight: 20 } as const;
  const linkStyle = { fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.accent } as const;
  return (
    <View style={{ gap: space.xs }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        <Pressable
          onPress={() => onChange(fromBox(!ticked))}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: state === 'some' ? 'mixed' : ticked }}
          accessibilityLabel={SHARING_WORDS.box}
          style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 48 }}
          testID="join-sharing-box-change"
        >
          <View
            style={{
              width: 24,
              height: 24,
              borderRadius: 6,
              borderWidth: 2,
              borderColor: state === 'off' ? color.inkFaint : color.accent,
              backgroundColor: state === 'off' ? 'transparent' : color.accent,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {state !== 'off' ? (
              <Text allowFontScaling={false} style={{ color: color.onAccent, fontFamily: type.bodySemi, fontSize: 16, lineHeight: 18 }}>{ticked ? '✓' : '–'}</Text>
            ) : null}
          </View>
          <Text style={{ ...textStyle, flex: 1 }}>{SHARING_WORDS.box}</Text>
        </Pressable>
        <Pressable
          onPress={() => setInfoOpen((v) => !v)}
          accessibilityRole="button"
          accessibilityLabel={SHARING_WORDS.infoLabel}
          accessibilityState={{ expanded: infoOpen }}
          hitSlop={8}
          style={{ minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' }}
          testID="join-sharing-box-set-info-open"
        >
          <View
            style={{
              width: infoOpen ? 28 : 24,
              height: infoOpen ? 28 : 24,
              borderRadius: 14,
              borderWidth: 2,
              borderColor: color.accent,
              backgroundColor: infoOpen ? color.accent : 'transparent',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text style={{ fontFamily: type.bodySemi, fontSize: 14, lineHeight: 16, color: infoOpen ? color.onAccent : color.accent }}>i</Text>
          </View>
        </Pressable>
      </View>
      <Text style={{ ...textStyle, paddingLeft: 24 + space.sm, color: color.inkFaint }}>{optional}</Text>
      {infoOpen ? (
        <View style={{ gap: space.xs, paddingLeft: 24 + space.sm }}>
          <Text style={textStyle}>{SHARING_WORDS.info.trainers}</Text>
          <Text style={textStyle}>{SHARING_WORDS.info.machines}</Text>
          <Text style={textStyle}>{SHARING_WORDS.info.messages}</Text>
          <Text style={textStyle}>{SHARING_WORDS.later}</Text>
        </View>
      ) : null}
      <Pressable
        onPress={() => setOneByOne((v) => !v)}
        accessibilityRole="button"
        accessibilityState={{ expanded: oneByOne }}
        style={{ minHeight: 48, justifyContent: 'center', paddingLeft: 24 + space.sm }}
        testID="join-sharing-box-set-one-by-one"
      >
        <Text style={linkStyle}>
          {SHARING_WORDS.oneByOne} {oneByOne ? '▴' : '▾'}
        </Text>
      </Pressable>
      {oneByOne ? (
        <View>
          <ToggleRow icon="trend" title={SHARING_WORDS.switches.trainers} value={choice.trainers} onChange={(v) => onChange({ ...choice, trainers: v })} />
          <ToggleRow icon="dumbbell" title={SHARING_WORDS.switches.machines} value={choice.machines} onChange={(v) => onChange({ ...choice, machines: v })} divider />
          <ToggleRow icon="chat" title={SHARING_WORDS.switches.messages} value={choice.messages} onChange={(v) => onChange({ ...choice, messages: v })} divider />
        </View>
      ) : null}
    </View>
  );
}

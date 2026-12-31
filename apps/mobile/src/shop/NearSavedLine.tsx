/**
 * R-1208 (F221) task 3.7, design D8: what became of the gym visit, at the foot of the orange card on the summary page
 * (the rules: savedLine in nearWords.ts). Its height is that of the longest sentence from the first moment on, so
 * nothing under it moves when the words change or go.
 */
import { useState } from 'react';
import { Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

import { useAnnounce } from '@/components/ui/useAnnounce';
import { useReduceMotion } from '@/components/ui/useReduceMotion';
import { color, space, type } from '@/theme/tokens';

import { indiaDay, nearLineText } from './nearCheckIn';
import { useNearCheckIn } from './nearCheckInRun';
import { useNearDeskLine } from './nearHooks';
import { savedLine } from './nearWords';

export function NearSavedLine({ startedAt }: { startedAt: number }) {
  // Read at each draw: a gym's own colours change the token.
  const words = { fontFamily: type.bodySemi, fontSize: type.size.sub, lineHeight: 18, color: color.onEmber } as const;
  const reduced = useReduceMotion();
  const line = useNearCheckIn((s) => s.line);
  const memberId = useNearCheckIn((s) => s.memberId);
  const desk = useNearDeskLine(memberId);
  // The desk line of the last words: it leaves with them, and its place stays.
  const [had, setHad] = useState<{ gym: string; day: string; desk: string | null } | null>(null);
  const today = indiaDay(Date.now());
  const now = desk === undefined && !had ? null : savedLine({ startedAt, line, had: had != null, today, desk: desk ?? null });
  if (now?.text && line && (had?.gym !== line.gym || had.day !== line.day || had.desk !== now.desk)) setHad({ gym: line.gym, day: line.day, desk: now.desk });
  useAnnounce(now?.text);

  if (!now || !had) return null;
  const longest = (['plan-ended', 'waiting'] as const).map((l) => nearLineText(l, had.gym, had.day, today) ?? '').sort((a, b) => b.length - a.length)[0];
  return (
    <View testID="near-saved-line" style={{ marginTop: space.md }}>
      <View>
        <Text accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ ...words, opacity: 0 }}>
          {longest}
        </Text>
        {now.text ? (
          <Animated.Text
            key={now.text}
            entering={reduced ? undefined : FadeIn.duration(220)}
            exiting={reduced ? undefined : FadeOut.duration(160)}
            style={{ ...words, position: 'absolute', left: 0, right: 0, top: 0 }}
          >
            {now.text}
          </Animated.Text>
        ) : null}
      </View>
      {had.desk ? (
        <Text style={{ ...words, fontFamily: type.bodyMedium, marginTop: 2, opacity: now.desk ? 1 : 0 }}>{had.desk}</Text>
      ) : null}
    </View>
  );
}

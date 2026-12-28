/** F153 Gym feed: one row on the finished workout: when it is in the Gym feed, and "Hide" (owner, 28 Dec 2026). */
import { Pressable, Text, View } from 'react-native';

import { color, space, type } from '@/theme/tokens';

import { FEED_WORDS, finishLine } from './feedWords';

export function FeedFinishLine({ showAt, now, hidden, onHide, onShare }: { showAt: string | null; now: number; hidden: boolean; onHide: () => void; onShare: () => void }) {
  const w = FEED_WORDS.finish;
  const line = hidden ? w.kept : finishLine(showAt, now);
  if (!line) return null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 48, paddingHorizontal: space.xs }}>
      <Text accessibilityLiveRegion="polite" style={{ flex: 1, fontFamily: type.bodyMedium, fontSize: type.size.sub, lineHeight: 20, color: color.inkSecondary }}>
        {line}
      </Text>
      <Pressable onPress={hidden ? onShare : onHide} accessibilityRole="button" style={{ minHeight: 48, minWidth: 48, alignItems: 'flex-end', justifyContent: 'center' }} testID="feed-finish-hide">
        <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.accent }}>{hidden ? w.share : w.hide}</Text>
      </Pressable>
    </View>
  );
}

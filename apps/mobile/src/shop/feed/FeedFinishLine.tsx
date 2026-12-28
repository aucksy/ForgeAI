/** F153 Gym feed: the quiet line on the finished workout: when gym mates see it, and a way to keep it (design D2.4). */
import { Pressable, Text, View } from 'react-native';

import { Icon } from '@/components/ui';
import { color, space, type } from '@/theme/tokens';

import { FEED_WORDS, finishLine } from './feedWords';

export function FeedFinishLine({ showAt, now, kept, onKeep, onShare }: { showAt: string | null; now: number; kept: boolean; onKeep: () => void; onShare: () => void }) {
  const w = FEED_WORDS.finish;
  const line = kept ? w.kept : finishLine(showAt, now);
  if (!line) return null;
  return (
    <View style={{ flexDirection: 'row', gap: space.md, paddingHorizontal: space.xs }}>
      <View style={{ paddingTop: 2 }}>
        <Icon name="clock" size={18} color={color.inkMuted} />
      </View>
      <View style={{ flex: 1 }}>
        <Text accessibilityLiveRegion="polite" style={{ fontFamily: type.bodyMedium, fontSize: type.size.sub, lineHeight: 20, color: color.inkSecondary }}>
          {line}
        </Text>
        <Pressable onPress={kept ? onShare : onKeep} accessibilityRole="button" style={{ alignSelf: 'flex-start', minHeight: 48, justifyContent: 'center' }} testID="feed-finish-keep">
          <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.accent }}>{kept ? w.share : w.keep}</Text>
        </Pressable>
      </View>
    </View>
  );
}

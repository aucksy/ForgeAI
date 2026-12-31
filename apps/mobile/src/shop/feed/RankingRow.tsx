/** F153: the ranking as one row on top of Feed (owner, 31 Dec 2026: "ranking can be part of feed"). */
import { Pressable, Text } from 'react-native';

import { Icon } from '@/components/ui';
import { color, radius, space, type } from '@/theme/tokens';

import { rankingRowWords, type RankPair } from './ranking';

export function RankingRow({ rank, onPress, testID }: { rank: RankPair | null | undefined; onPress: () => void; testID: string }) {
  const words = rankingRowWords(rank);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={words}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.md,
        minHeight: 56,
        paddingHorizontal: space.lg,
        paddingVertical: space.sm,
        marginBottom: space.lg,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: color.border,
        backgroundColor: color.surface,
      }}
      testID={testID}
    >
      <Icon name="trophy" size={20} color={color.accent} />
      <Text style={{ flex: 1, fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink }}>{words.replace(/(\S+) of (\d+)$/, '$1\u00a0of\u00a0$2')}</Text>
      <Icon name="chevron-right" size={16} color={color.inkMuted} />
    </Pressable>
  );
}

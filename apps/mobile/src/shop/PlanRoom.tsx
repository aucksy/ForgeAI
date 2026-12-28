/**
 * R-1287 (design 6.3): the place of "Pause my plan" and "Renew my plan" in the "My membership" card, as high as they stood
 * at the visit before, so nothing moves when the gym answers. With no answer, the words "No internet. As of ..." stand in the same place.
 * Shared code: Android and iPhone alike.
 */
import { Text, View } from 'react-native';

import { Skeleton } from '@/components/ui';
import { color, radius, space, type } from '@/theme/tokens';

/** One button of the card with the gap under it. */
const ROW = 50 + space.sm;

/** How many grey buttons fill the place. PURE. */
export function roomRows(height: number): number {
  return Math.max(1, Math.round((height + space.sm) / ROW));
}

export function PlanRoom({ height, words = null }: { height: number; words?: string | null }) {
  if (words != null) {
    return (
      <View testID="membership-plan-wait" collapsable={false} style={{ minHeight: height, marginTop: space.sm, justifyContent: 'center' }}>
        <Text style={{ fontFamily: type.body, fontSize: type.size.caption, color: color.inkMuted }}>{words}</Text>
      </View>
    );
  }
  const rows = roomRows(height);
  const each = (height - space.sm * (rows - 1)) / rows;
  return (
    <View testID="membership-plan-wait" collapsable={false} style={{ height, marginTop: space.sm, gap: space.sm }}>
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} width="100%" height={each} radius={radius.pill} />
      ))}
    </View>
  );
}

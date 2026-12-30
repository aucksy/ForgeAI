/**
 * F649 (R-1406): "We make your workout plan", on top of the Workout tab for a member with nothing to start from, above
 * the body-part card. Who sees it: lib/makePlan.ts `planCard`. It has no close button: it goes by itself.
 */
import { Text, View } from 'react-native';

import { PrimaryButton } from '@/components/ui';
import { color, radius, space, type } from '@/theme/tokens';

export function MakePlanCard({ line, onOpen }: { line: string; onOpen: () => void }) {
  return (
    <View style={{ backgroundColor: color.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: color.border, padding: space.md, gap: space.md }}>
      <View style={{ gap: space.xs }}>
        <Text accessibilityRole="header" style={{ fontFamily: type.heading, fontSize: type.size.h3, color: color.ink }}>
          We make your workout plan
        </Text>
        <Text style={{ fontFamily: type.body, fontSize: type.size.sub, lineHeight: 19, color: color.inkSecondary }}>{line}</Text>
      </View>
      <PrimaryButton label="Make my plan" icon="target" onPress={onOpen} testID="make-plan-card-open" />
    </View>
  );
}

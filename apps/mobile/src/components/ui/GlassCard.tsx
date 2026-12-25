import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { color, radius, shadow, space } from '@/theme/tokens';

export interface GlassCardProps {
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}

/** Glassmorphism surface — translucent plane + brighter hairline edge. */
export function GlassCard({ style, children }: GlassCardProps) {
  return (
    <View
      style={[
        {
          backgroundColor: color.glass,
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor: color.borderStrong,
          padding: space.lg,
          ...shadow.card,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

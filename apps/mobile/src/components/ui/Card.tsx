import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { color, radius, shadow, space } from '@/theme/tokens';

export interface CardProps {
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}

/** Default content surface: raised card with hairline border + soft shadow. It has no movement of its own (R-1287: one entrance for each page). */
export function Card({ style, children }: CardProps) {
  return (
    <View
      style={[
        {
          backgroundColor: color.surface,
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor: color.border,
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

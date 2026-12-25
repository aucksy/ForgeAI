import { LinearGradient } from 'expo-linear-gradient';
import { ActivityIndicator, Text } from 'react-native';

import { gradients, radius, shadow, space, type } from '@/theme/tokens';

import { useBusyName } from './busyName';
import { Icon } from './Icon';
import type { IconName } from './Icon';
import { PressScale } from './PressScale';

export interface PrimaryButtonProps {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  icon?: IconName;
  /** Spoken name when the label alone is not enough (default: the label). */
  accessibilityLabel?: string;
  /** Hidden test name (R-874): tests find the button by it, never by its words. */
  testID?: string;
  /** Least height in dp (default 54). R-1047: the workout screen's Finish at the end of the list is 56. */
  minHeight?: number;
  /**
   * Keep the label on one line: the text shrinks a little to fit (never below 80%) and the side padding is smaller.
   * Only for a long label inside a card (Find my gym's "Recommend MettleUp to my gym", picture find 15 Dec 2026).
   */
  oneLine?: boolean;
}

/** Ink color on the ember gradient — near-black for a forged, high-contrast look. */
const INK_ON_EMBER = '#1F0D05';

/**
 * The one primary action (the orange pill).
 * Phase 7 (SH-21): at least 54 dp tall and grows when the label wraps at large text — it used
 * to be a fixed 54 dp that cut "Start training" in half. Says "busy" while loading.
 */
export function PrimaryButton({ label, onPress, loading, disabled, icon, accessibilityLabel, oneLine = false, testID, minHeight = 54 }: PrimaryButtonProps) {
  const inactive = Boolean(disabled || loading);
  const name = useBusyName(label, loading, accessibilityLabel);
  return (
    <PressScale
      testID={testID}
      {...name}
      onPress={onPress}
      disabled={inactive}
      style={{
        borderRadius: radius.pill,
        opacity: disabled ? 0.45 : 1,
        ...(inactive ? null : shadow.glow),
      }}
    >
      <LinearGradient
        colors={gradients.ember}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          minHeight,
          paddingVertical: space.sm,
          borderRadius: radius.pill,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: space.sm,
          paddingHorizontal: oneLine ? space.lg : space.xxl,
        }}
      >
        {loading ? (
          <ActivityIndicator size="small" color={INK_ON_EMBER} />
        ) : icon ? (
          <Icon name={icon} size={19} color={INK_ON_EMBER} />
        ) : null}
        <Text
          numberOfLines={oneLine ? 1 : undefined}
          adjustsFontSizeToFit={oneLine}
          minimumFontScale={oneLine ? 0.8 : undefined}
          style={{
            fontFamily: type.bodyBold,
            fontSize: 16,
            color: INK_ON_EMBER,
            letterSpacing: 0.2,
            textAlign: 'center',
            flexShrink: 1,
          }}
        >
          {label}
        </Text>
      </LinearGradient>
    </PressScale>
  );
}

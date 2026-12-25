import { ActivityIndicator, Text } from 'react-native';

import { color, radius, space, type } from '@/theme/tokens';

import { useBusyName } from './busyName';
import { Icon } from './Icon';
import type { IconName } from './Icon';
import { PressScale } from './PressScale';

export interface GhostButtonProps {
  label: string;
  onPress: () => void;
  icon?: IconName;
  /** Spoken name when the label alone is not enough (default: the label). */
  accessibilityLabel?: string;
  /** Hidden name for phone tests (R-874 part 7). */
  testID?: string;
  /** F438 part B: dimmed and not pressable (the Finish sheet's "Just finish" while it saves). Default: enabled. */
  disabled?: boolean;
  /** R-1145: at work: a spinner, not pressable, and says "busy", as PrimaryButton does. Default: off. */
  loading?: boolean;
  /** F438 (19 Dec 2026): a half-width button keeps its words on one line (they shrink a little to fit). Default: off. */
  oneLine?: boolean;
}

/**
 * Quiet secondary action: transparent surface + hairline pill.
 * Phase 7: at least 50 dp tall, and grows (never clips) when the label wraps at large text.
 */
export function GhostButton({ label, onPress, icon, accessibilityLabel, testID, disabled, loading, oneLine = false }: GhostButtonProps) {
  const name = useBusyName(label, loading, accessibilityLabel);
  return (
    <PressScale
      {...name}
      onPress={onPress}
      disabled={disabled || loading}
      testID={testID}
      style={{
        minHeight: 50,
        paddingVertical: space.sm,
        borderRadius: radius.pill,
        borderWidth: 1,
        borderColor: color.borderStrong,
        backgroundColor: 'rgba(255, 255, 255, 0.03)',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: space.sm,
        paddingHorizontal: oneLine ? space.lg : space.xl,
        opacity: disabled ? 0.45 : 1,
      }}
    >
      {loading ? <ActivityIndicator size="small" color={color.accent} /> : icon ? <Icon name={icon} size={18} color={color.accent} /> : null}
      <Text
        numberOfLines={oneLine ? 1 : undefined}
        adjustsFontSizeToFit={oneLine}
        minimumFontScale={oneLine ? 0.8 : undefined}
        style={{ fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink, textAlign: 'center', flexShrink: 1 }}
      >
        {label}
      </Text>
    </PressScale>
  );
}

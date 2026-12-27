/**
 * Audit Phase 7 (packet B, docs/DESIGN-LANGUAGE.md "Buttons"): the ONE destructive control — a
 * red text link. It never deletes on its own: the caller asks first (`askConfirm`, the app's own
 * sheet) or offers Undo. 48 dp tall to the finger; says what it does ("Discard workout").
 *
 * R-704 (approval item 16, point 3): `PlainLink` is the same link in ink, for a step that loses none of the
 * member's own data (Remove demo data), so red keeps meaning "you lose your own data".
 */
import { Pressable, Text } from 'react-native';

import { tap } from '@/lib/haptics';
import { color, space, type } from '@/theme/tokens';

export interface DangerLinkProps {
  label: string;
  onPress: () => void;
  /** Spoken name when the label alone is not enough (default: the label). */
  accessibilityLabel?: string;
  disabled?: boolean;
  /** Hidden test name (default: danger-link-button). */
  testID?: string;
}

function TextLinkButton({ label, onPress, accessibilityLabel, disabled, testID, ink }: DangerLinkProps & { ink: string }) {
  return (
    <Pressable
      onPress={() => {
        if (disabled) return;
        tap();
        onPress();
      }}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: Boolean(disabled) }}
      style={({ pressed }) => ({
        alignSelf: 'center',
        minHeight: 48,
        justifyContent: 'center',
        paddingHorizontal: space.lg,
        opacity: disabled ? 0.5 : pressed ? 0.7 : 1,
      })}
      testID={testID ?? 'danger-link-button'}
    >
      <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: ink, textAlign: 'center' }}>{label}</Text>
    </Pressable>
  );
}

export function DangerLink(props: DangerLinkProps) {
  return <TextLinkButton {...props} ink={color.criticalText} />;
}

/** The same link in the normal text colour (R-704). */
export function PlainLink(props: DangerLinkProps) {
  return <TextLinkButton {...props} ink={color.ink} />;
}

import type { ReactNode } from 'react';
import { Switch, Text, View } from 'react-native';

import { NewDot } from '@/components/NewDot';
import { Icon } from '@/components/ui';
import type { IconName } from '@/components/ui';
import { tap } from '@/lib/haptics';
import type { DotSpot } from '@/lib/newDots';
import { isLightLook } from '@/theme/brandTokens';
import { color, space, type } from '@/theme/tokens';

export interface SettingRowProps {
  icon?: IconName;
  title: string;
  caption?: string;
  /** Node docked on the right (switch, chip, text…). */
  right?: ReactNode;
  /** Draw a hairline above the row (use for every row but the first). */
  divider?: boolean;
  /** F198: this row is a new feature the member was led to: a small dot just before the title (this visit only).
   *  Before, not after: a title that wraps to two lines takes the full width on Android, which pushed an
   *  after-dot out next to the switch (fresh-eyes review, 7 Nov 2026). */
  dot?: DotSpot | null;
}

/** One settings line: tinted icon dot, title + caption, right-docked control. */
export function SettingRow({ icon, title, caption, right, divider, dot }: SettingRowProps) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.md,
        paddingVertical: space.md,
        borderTopWidth: divider ? 1 : 0,
        borderTopColor: color.border,
      }}
    >
      {icon ? (
        <View
          style={{
            width: 32,
            height: 32,
            borderRadius: 16,
            backgroundColor: color.accentSoft,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon name={icon} size={16} color={color.accent} />
        </View>
      ) : null}
      <View style={{ flex: 1 }}>
        {dot ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
            <NewDot spot={dot} />
            <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink, flexShrink: 1 }}>
              {title}
            </Text>
          </View>
        ) : (
          <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink }}>
            {title}
          </Text>
        )}
        {caption ? (
          <Text
            style={{
              fontFamily: type.body,
              fontSize: type.size.caption,
              color: color.inkMuted,
              marginTop: 2,
              lineHeight: 15,
            }}
          >
            {caption}
          </Text>
        ) : null}
      </View>
      {right}
    </View>
  );
}

export interface ToggleRowProps {
  icon?: IconName;
  title: string;
  caption?: string;
  value: boolean;
  onChange?: (value: boolean) => void;
  /** Render the switch immovable (dark mode stays on — forever). */
  locked?: boolean;
  divider?: boolean;
  dot?: DotSpot | null;
}

/** The app's one switch: ember when on. `label` is what a screen reader says. */
export function EmberSwitch({ value, onChange, disabled, label, testID }: { value: boolean; onChange?: (value: boolean) => void; disabled?: boolean; label: string; testID?: string }) {
  return (
    <Switch
      value={value}
      disabled={disabled}
      testID={testID}
      // Screen readers name the switch, not just "switch, on" (every toggle row).
      accessibilityLabel={label}
      onValueChange={(v) => {
        if (disabled) return;
        tap();
        onChange?.(v);
      }}
      // Light mode: a white knob on an orange (on) or grey (off) track, as light apps draw it.
      trackColor={isLightLook() ? { false: '#C4C7CE', true: color.accent } : { false: color.inkDisabled, true: color.accentDeep }}
      thumbColor={isLightLook() ? '#FAFAFA' : value ? color.accentBright : color.inkSecondary}
      ios_backgroundColor={isLightLook() ? '#C4C7CE' : color.inkDisabled}
    />
  );
}

/** SettingRow with an ember-tracked RN Switch. */
export function ToggleRow({ icon, title, caption, value, onChange, locked, divider, dot }: ToggleRowProps) {
  return (
    <SettingRow
      icon={icon}
      title={title}
      caption={caption}
      divider={divider}
      dot={dot}
      right={<EmberSwitch value={value} onChange={onChange} disabled={locked} label={title} />}
    />
  );
}

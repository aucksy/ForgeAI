/**
 * F679 (owner, 31 Dec 2026: "I want all those cards collapsed, and your progress can be a expendable kind of a bar"):
 * the bar "Your progress" on Profile. Charts, Exercises, Records, Body and the reports show under it only when it is
 * open. It looks like the Calendar row under it, but its arrow points down (closed) and up (open): the arrow to the right
 * means "opens a new page", and a fresh reader of the pictures took it so (1 Jan 2027).
 *
 * Open or closed is kept while the app runs: Back from Charts, or another tab and back, finds it as the member left it.
 * It is not saved, so it is closed after the app is fully closed and started again.
 */
import { useState, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Icon } from '@/components/ui';
import { tap } from '@/lib/haptics';
import { color, radius, space, type } from '@/theme/tokens';

export const PROGRESS_TITLE = 'Your progress';
export const PROGRESS_SUB = 'Charts, exercises, records, body and reports';

let openNow = false;

export function ProgressFold({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(openNow);
  const toggle = () => {
    tap();
    openNow = !open;
    setOpen(!open);
  };

  return (
    <View style={{ gap: space.sm }}>
      <Pressable
        onPress={toggle}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${PROGRESS_TITLE}. ${PROGRESS_SUB}`}
        style={({ pressed }) => ({
          minHeight: 56,
          flexDirection: 'row',
          alignItems: 'center',
          gap: space.md,
          paddingHorizontal: space.lg,
          paddingVertical: space.md,
          borderRadius: radius.md,
          backgroundColor: pressed ? color.surfaceRaised : color.surface,
          borderWidth: 1,
          borderColor: open ? color.borderStrong : color.border,
        })}
        testID="profile-progress-bar"
      >
        <Icon name="chart" size={22} color={color.ink} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink }}>{PROGRESS_TITLE}</Text>
          <Text style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkMuted }}>{PROGRESS_SUB}</Text>
        </View>
        <View style={{ transform: [{ rotate: open ? '-90deg' : '90deg' }] }} testID="profile-progress-arrow">
          <Icon name="chevron-right" size={18} color={color.inkMuted} />
        </View>
      </Pressable>
      {open ? children : null}
    </View>
  );
}

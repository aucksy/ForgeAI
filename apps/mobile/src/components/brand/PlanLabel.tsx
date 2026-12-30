/**
 * R-721 (owner, 30 Nov 2026): "once they connect their membership it starts showing MettleUp Plus at the top".
 * A small "PLUS" pill under the MettleUp logo in the Workout tab's corner, for a member with MettleUp Plus from
 * their gym, as gym staff, or bought (planLabelShown). Not in the free month (the Plan page says that one) and
 * never on iPhone. Tapping it opens the Plan page. Only the Workout tab passes it to BrandCorner, so the other
 * tabs' corners stay as they were.
 */
import { color as darkLook } from '@forgeai/theme';
import { useRouter } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { planLabelShown } from '@/plan/memberPlan';
import { useMemberAccess } from '@/plan/memberPlanStore';
import { PLAN_LABEL } from '@/plan/planWords';
import { onIphone } from '@/lib/onIphone';
import { color, radius, space, type } from '@/theme/tokens';

/** Whether the pill shows now. The Workout tab asks first, so a member without Plus gets the corner as before. */
export function usePlanLabelShown(): boolean {
  const access = useMemberAccess();
  return planLabelShown(access, onIphone());
}

/** The pill's colours on MettleUp's own dark card, the same as in the app's dark look; a gym or a light phone never changes them. */
const ON_CARD = { accent: darkLook.accent, soft: darkLook.accentSoft } as const;

/**
 * The pill alone: only the look, no tap. Also on the card of Plus for life (R-1425): there `onCard` is the card's own scale,
 * because the words of a card keep their size.
 */
export function PlanPill({ onCard }: { onCard?: number } = {}) {
  const k = onCard ?? 1;
  const accent = onCard ? ON_CARD.accent : color.accent;
  return (
    <View
      style={{
        minHeight: 20 * k,
        paddingHorizontal: space.sm * k,
        paddingVertical: 2 * k,
        borderRadius: radius.pill,
        backgroundColor: onCard ? ON_CARD.soft : color.accentSoft,
        borderWidth: 1,
        borderColor: accent,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text allowFontScaling={!onCard} style={{ fontFamily: type.bodyBold, fontSize: type.size.caption * k, letterSpacing: 1, color: accent }}>
        {PLAN_LABEL.text}
      </Text>
    </View>
  );
}

export function PlanLabel() {
  const router = useRouter();
  if (!usePlanLabelShown()) return null;
  return (
    <Pressable
      testID="plan-label"
      accessibilityRole="button"
      accessibilityLabel={PLAN_LABEL.spoken}
      onPress={() => router.push('/plus')}
      // The pill is small to look at; the finger gets a 44 dp target around it.
      hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
      style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
    >
      <PlanPill />
    </Pressable>
  );
}

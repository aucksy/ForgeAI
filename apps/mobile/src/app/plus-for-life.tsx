/**
 * R-1405 (F617): "MettleUp Plus is yours. Free for life." The page a member sees once, when the server gave Plus for
 * life for 4 finished workouts. It comes after the finish page (session/finish.tsx) or over the tabs (PlusLifeHost). `next`
 * = where "Done" and the phone's back key go: /workout or /profile. No gift on this phone: straight to the Workout tab.
 * Movement once, under 2 seconds: the logo grows, the PLUS pill fades in, the confetti of a record falls. With less
 * motion on, the end picture. iPhone says nothing about Plus while it is not there, so the page never opens there.
 */
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, Pressable, ScrollView, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { MettleUpLogo } from '@/components/brand/MettleUpLogo';
import { PlanPill } from '@/components/brand/PlanLabel';
import { Icon, PrimaryButton, Screen } from '@/components/ui';
import { usePinnedBarEnd } from '@/components/ui/Screen';
import { useReduceMotion } from '@/components/ui/useReduceMotion';
import { useSaysOpen } from '@/lib/openPopUps';
import { lifeShown, useMemberAccess, useMemberPlan } from '@/plan/memberPlanStore';
import { LIFE, LIFE_GETS } from '@/plan/planWords';
import { color, space, type } from '@/theme/tokens';
import { Confetti } from '@/tracker/components/Confetti';

const LOGO_FROM = 0.8;
const LOGO_MS = 600;
const PILL_MS = 400;

export default function PlusForLife() {
  const router = useRouter();
  const params = useLocalSearchParams<{ next?: string | string[] }>();
  const asked = Array.isArray(params.next) ? params.next[0] : params.next;
  const next = asked === '/profile' ? '/profile' : '/workout';
  const access = useMemberAccess();
  const gift = useMemberPlan((s) => s.gift != null);
  const [loaded, setLoaded] = useState(() => useMemberPlan.persist.hasHydrated());
  useEffect(() => useMemberPlan.persist.onFinishHydration(() => setLoaded(true)), []);
  const shows = gift && access.why !== 'off';
  useSaysOpen('lifePage', shows);
  const reduced = useReduceMotion();
  const barEnd = usePinnedBarEnd();
  const [open, setOpen] = useState(false);
  const list = useRef<ScrollView>(null);

  // Drawn: never again on this phone, also when the app is closed while the page is open.
  useEffect(() => {
    if (shows) lifeShown();
  }, [shows]);

  const leave = useCallback(() => router.dismissTo(next), [router, next]);
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        leave();
        return true;
      });
      return () => sub.remove();
    }, [leave]),
  );

  const logo = useSharedValue(reduced ? 1 : 0);
  const pill = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    if (!shows) return;
    logo.value = reduced ? 1 : withTiming(1, { duration: LOGO_MS, easing: Easing.out(Easing.cubic) });
    pill.value = reduced ? 1 : withDelay(LOGO_MS, withTiming(1, { duration: PILL_MS }));
  }, [shows, reduced, logo, pill]);
  const logoStyle = useAnimatedStyle(() => ({
    opacity: logo.value,
    transform: [{ scale: LOGO_FROM + (1 - LOGO_FROM) * logo.value }],
  }));
  const pillStyle = useAnimatedStyle(() => ({ opacity: pill.value }));

  // Opened by a link with no gift: back to the tabs. Not a <Redirect>, which stacks a second copy of them (R-336).
  useEffect(() => {
    if (loaded && !shows) router.dismissTo('/workout');
  }, [loaded, shows, router]);

  if (!loaded || !shows) return null;

  return (
    <View testID="life-page" style={{ flex: 1 }}>
      <Screen scroll={false}>
        <ScrollView
          ref={list}
          style={{ flex: 1 }}
          contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingVertical: space.xl }}
          showsVerticalScrollIndicator={false}
          // Open and longer than the screen: the 6 lines come into view.
          onContentSizeChange={() => {
            if (open) list.current?.scrollToEnd({ animated: !reduced });
          }}
        >
          {/* The logo and the pill are the picture of the title, so a screen reader starts at the title. */}
          <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ alignItems: 'center' }}>
            <Animated.View style={logoStyle}>
              <MettleUpLogo height={56} />
            </Animated.View>
            <Animated.View style={[{ marginTop: space.md }, pillStyle]}>
              <PlanPill />
            </Animated.View>
          </View>

          <View style={{ alignItems: 'center', marginTop: space.xxxl }}>
            <Text
              accessibilityRole="header"
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.7}
              style={{ fontFamily: type.displaySemi, fontSize: type.size.h2, color: color.ink, textAlign: 'center' }}
            >
              {LIFE.title1}
            </Text>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.7}
              style={{ fontFamily: type.display, fontSize: type.size.hero, color: color.ink, letterSpacing: -0.5, textAlign: 'center', marginTop: space.xs }}
            >
              {LIFE.title2}
            </Text>
            <Text style={{ fontFamily: type.body, fontSize: type.size.body, color: color.inkSecondary, textAlign: 'center', marginTop: space.lg }}>
              {LIFE.body}
            </Text>
            {access.why === 'gym' || access.why === 'staff' ? (
              <Text style={{ fontFamily: type.body, fontSize: type.size.body, color: color.inkSecondary, textAlign: 'center', marginTop: space.xs }}>
                {LIFE.gym}
              </Text>
            ) : null}
          </View>

          <Pressable
            testID="life-more"
            onPress={() => setOpen((o) => !o)}
            accessibilityRole="button"
            accessibilityLabel={LIFE.more}
            accessibilityState={{ expanded: open }}
            style={({ pressed }) => ({
              alignSelf: 'center',
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: space.sm,
              minHeight: 48,
              paddingHorizontal: space.lg,
              marginTop: space.xl,
              opacity: pressed ? 0.6 : 1,
            })}
          >
            <Text style={{ flexShrink: 1, fontFamily: type.bodySemi, fontSize: type.size.body, color: color.accent }}>{LIFE.more}</Text>
            <View style={{ transform: [{ rotate: open ? '-90deg' : '90deg' }] }}>
              <Icon name="chevron-right" size={18} color={color.accent} />
            </View>
          </Pressable>
          {open ? (
            <View style={{ gap: space.md, marginTop: space.sm, paddingHorizontal: space.sm }}>
              {LIFE_GETS.map((line) => (
                <View key={line} style={{ flexDirection: 'row', gap: space.md }}>
                  <View style={{ marginTop: 2 }}>
                    <Icon name="check" size={16} color={color.accent} />
                  </View>
                  <Text style={{ flex: 1, fontFamily: type.body, fontSize: type.size.body, color: color.ink }}>{line}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </ScrollView>
        <View style={{ paddingTop: space.md, paddingBottom: barEnd }}>
          <PrimaryButton label={LIFE.done} onPress={leave} testID="life-done" />
        </View>
      </Screen>
      <Confetti burst={1} />
    </View>
  );
}

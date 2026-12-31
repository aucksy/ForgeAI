/**
 * R-1405 (F617), new look R-1425 (F666): "MettleUp Plus is yours. Free for life." The page a member sees once, when the server
 * gave Plus for life for 4 finished workouts. It comes after the finish page (session/finish.tsx) or over the tabs
 * (PlusLifeHost). `next` = where "Done" and the phone's back key go: /workout or /profile. No gift on this phone: straight to
 * the Workout tab. It is a reward: the member card comes in, light goes over it once, confetti from both sides, one strong
 * vibration, all in under 2.5 seconds and one time. With less motion on, the end picture. The price shows only while Plus for
 * life is really on sale on this phone. iPhone says nothing about Plus while it is not there, so the page never opens there.
 * The gift box comes first (owner, 30 Dec 2026).
 */
import { MEMBER_PAYMENTS_LIVE, plusBuyShown } from '@forgeai/theme';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { BackHandler, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { Icon, PrimaryButton, type IconName } from '@/components/ui';
import { motionMode, useReduceMotion } from '@/components/ui/useReduceMotion';
import { strong } from '@/lib/haptics';
import { onIphone } from '@/lib/onIphone';
import { useSaysOpen } from '@/lib/openPopUps';
import { GIFT_H, GiftBox } from '@/plan/life/GiftBox';
import { LifeBurst } from '@/plan/life/LifeBurst';
import { LifeCard, lifeCardHeight } from '@/plan/life/LifeCard';
import { LIFE_LOOK, SHOW } from '@/plan/life/lifeLook';
import { useLifeCard } from '@/plan/life/useLifeCard';
import { lifeLater, lifeShown, useMemberAccess, useMemberPlan } from '@/plan/memberPlanStore';
import { buyingLiveHere, playPrices, shownPrices } from '@/plan/playBilling';
import { LIFE, lifeBest, lifeMore } from '@/plan/planWords';
import { space, type } from '@/theme/tokens';

const EDGE = space.xl;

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

  // The gift is open: never again on this phone (Gift says so), also when the app is closed then. Left with the gift still
  // closed, on any way out: it comes again at the next start of the app.
  useEffect(() => (shows ? lifeLater : undefined), [shows]);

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

  // Opened by a link with no gift: back to the tabs. Not a <Redirect>, which stacks a second copy of them (R-336).
  useEffect(() => {
    if (loaded && !shows) router.dismissTo('/workout');
  }, [loaded, shows, router]);

  if (!loaded || !shows) return null;
  return <Gift onDone={leave} gymToo={access.why === 'gym' || access.why === 'staff'} />;
}

/** The price of Plus for life in the words of the store, or null while it is not on sale on this phone. */
function useLifePrice(): string | null {
  const iphone = onIphone();
  const sells = iphone ? buyingLiveHere() : plusBuyShown(MEMBER_PAYMENTS_LIVE);
  const store = iphone ? 'apple' : 'play';
  const [price, setPrice] = useState<string | null>(() => (sells ? (shownPrices(store, {})?.lifetime ?? null) : null));
  useEffect(() => {
    if (!sells) return;
    let live = true;
    playPrices()
      .then((p) => {
        const real = shownPrices(store, p)?.lifetime ?? null;
        if (live && real) setPrice(real);
      })
      .catch((e: unknown) => console.warn('[plan] the price for the gift page did not load', e));
    return () => {
      live = false;
    };
  }, [sells, store]);
  return price;
}

/** `gymToo`: a gym gives this member Plus now, so the page says that the gift stays when that ends. */
function Gift({ onDone, gymToo }: { onDone: () => void; gymToo: boolean }) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const reduced = useReduceMotion();
  const [opened, setOpened] = useState(false);
  const [more, setMore] = useState(false);
  // The words and the buttons come in after the card. Until "Done" can be read, a tap on its place does nothing: a second quick
  // tap on "Open your gift" must not close the page.
  const [ready, setReady] = useState(false);
  const list = useRef<ScrollView>(null);
  const card = useLifeCard();
  const price = useLifePrice();

  const cardW = Math.min(width - EDGE * 2, 380);
  const cardH = lifeCardHeight(cardW);
  const cardTop = insets.top + space.xl;
  // Longer than the screen (large text, or the last things open): the words go soft above "Done", so nobody misses the rest.
  const [room, setRoom] = useState(0);
  const [long, setLong] = useState(0);
  const cut = room > 0 && long > room + space.lg; // the last 16 are only empty space

  const glow = useSharedValue(reduced ? 1 : 0);
  const come = useSharedValue(0);
  const shine = useSharedValue(0);
  const burst = useSharedValue(0);
  const words = useSharedValue(0);
  const lid = useSharedValue(0);
  const hop = useSharedValue(0);
  const started = useRef(false);

  // The show, one time. It waits for the name, so the card never changes while it moves.
  useEffect(() => {
    if (!opened || !card.ready || started.current) return;
    started.current = true;
    if (reduced) {
      glow.value = 1;
      come.value = 1;
      lid.value = 1;
      words.value = WORDS_END;
      strong();
      return;
    }
    const from = SHOW.boxMs;
    // The live setting of the phone, not Reanimated's copy from the start of the app.
    const m = motionMode(false);
    glow.value = withTiming(1, { duration: SHOW.glowMs, reduceMotion: m });
    lid.value = withTiming(1, { duration: SHOW.boxMs * 1.7, easing: Easing.out(Easing.quad), reduceMotion: m });
    come.value = withDelay(from + SHOW.cardAt, withTiming(1, { duration: SHOW.cardMs, easing: Easing.out(Easing.back(1.25)), reduceMotion: m }), m);
    shine.value = withDelay(from + SHOW.shineAt, withTiming(1, { duration: SHOW.shineMs, easing: Easing.inOut(Easing.quad), reduceMotion: m }), m);
    burst.value = withDelay(from + SHOW.landAt, withTiming(1, { duration: SHOW.burstMs, easing: Easing.linear, reduceMotion: m }), m);
    words.value = withDelay(from + SHOW.wordsAt, withTiming(WORDS_END, { duration: WORDS_END, easing: Easing.linear, reduceMotion: m }), m);
    const t = setTimeout(strong, from + SHOW.landAt);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one time, when the gift is open and the name is here
  }, [opened, card.ready, reduced]);

  useEffect(() => {
    if (opened) lifeShown();
  }, [opened]);
  useEffect(() => {
    if (!opened || !card.ready) return;
    const t = setTimeout(() => setReady(true), reduced ? 0 : READY_MS);
    return () => clearTimeout(t);
  }, [opened, card.ready, reduced]);

  // Design B, closed: the box hops one time, so it says "open me". Then it stands still.
  useEffect(() => {
    if (reduced) return;
    const m = motionMode(false);
    glow.value = withTiming(0.62, { duration: 500, reduceMotion: m });
    hop.value = withDelay(
      450,
      withSequence(
        m,
        withTiming(1, { duration: 160, easing: Easing.out(Easing.quad), reduceMotion: m }),
        withTiming(-0.45, { duration: 170, easing: Easing.inOut(Easing.quad), reduceMotion: m }),
        withTiming(0.2, { duration: 130, easing: Easing.inOut(Easing.quad), reduceMotion: m }),
        withTiming(0, { duration: 130, easing: Easing.out(Easing.quad), reduceMotion: m }),
      ),
      m,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one time, when the page opens
  }, []);

  // "See 2 more": the lines that open come into view. After a short wait, because the phone knows the new length a moment later.
  useEffect(() => {
    if (!more) return;
    const t = setTimeout(() => list.current?.scrollTo({ y: long, animated: !reduced }), 120);
    return () => clearTimeout(t);
  }, [more, long, reduced]);

  const glowStyle = useAnimatedStyle(() => ({ opacity: glow.value }));
  // A: the card turns in from below. B: it comes up out of the box.
  const fromY = height * 0.44 - cardTop - cardH / 2;
  const cardStyle = useAnimatedStyle(() => {
    const c = come.value;
    const rest = 1 - c;
    return {
      opacity: Math.min(1, c * 3),
      transform: [
        { perspective: 900 },
        { translateY: fromY * rest },
        { scale: 0.36 + 0.64 * c },
        { rotateX: `${38 * rest}deg` },
      ],
    };
  });
  const closedStyle = useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - lid.value * 3) }));

  const best = lifeBest(onIphone());
  const rest = lifeMore(onIphone());
  // One line needs no button: it stands there at once (iPhone).
  const folds = rest.length > 1;

  return (
    <View testID="life-page" style={{ flex: 1, backgroundColor: LIFE_LOOK.room }}>
      <StatusBar style="light" />
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, glowStyle]}>
        <Svg width={width} height={height}>
          <Defs>
            <RadialGradient id="lifeWarm" cx={width / 2} cy={opened ? cardTop + cardH * 0.62 : height * 0.44} rx={width * 0.95} ry={height * 0.42} gradientUnits="userSpaceOnUse">
              <Stop offset={0} stopColor={LIFE_LOOK.ember} stopOpacity={0.5} />
              <Stop offset={0.35} stopColor={LIFE_LOOK.glow} stopOpacity={0.27} />
              <Stop offset={0.7} stopColor={LIFE_LOOK.glow} stopOpacity={0.08} />
              <Stop offset={1} stopColor={LIFE_LOOK.glow} stopOpacity={0} />
            </RadialGradient>
            <RadialGradient id="lifeLow" cx={width / 2} cy={height * 1.06} rx={width * 1.1} ry={height * 0.34} gradientUnits="userSpaceOnUse">
              <Stop offset={0} stopColor={LIFE_LOOK.glow} stopOpacity={0.3} />
              <Stop offset={1} stopColor={LIFE_LOOK.glow} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect x={0} y={0} width={width} height={height} fill="url(#lifeWarm)" />
          <Rect x={0} y={0} width={width} height={height} fill="url(#lifeLow)" />
        </Svg>
      </Animated.View>

      {opened ? (
        <>
          <ScrollView
            ref={list}
            style={{ flex: 1 }}
            contentContainerStyle={{ flexGrow: 1, paddingTop: cardTop, paddingHorizontal: EDGE, paddingBottom: more ? space.xxl : space.lg }}
            showsVerticalScrollIndicator={false}
            onLayout={(e) => setRoom(e.nativeEvent.layout.height)}
            onContentSizeChange={(_w, h) => setLong(h)}
          >
            <Animated.View style={[{ alignSelf: 'center' }, cardStyle]}>
              <LifeCard width={cardW} name={card.name} day={card.day} words={card.words} shine={reduced ? undefined : shine} />
            </Animated.View>

            <Rise t={words} i={0} style={{ marginTop: space.xl, alignItems: 'center' }}>
              <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ fontFamily: type.displaySemi, fontSize: type.size.h2, color: LIFE_LOOK.ink, textAlign: 'center' }}>
                {LIFE.title1}
              </Text>
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ fontFamily: type.display, fontSize: type.size.hero, color: LIFE_LOOK.ember, letterSpacing: -0.8, textAlign: 'center' }}>
                {LIFE.title2}
              </Text>
              <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.body, color: LIFE_LOOK.soft, textAlign: 'center', marginTop: space.xs }}>{LIFE.body}</Text>
              {gymToo ? <Text style={{ fontFamily: type.body, fontSize: type.size.body, color: LIFE_LOOK.soft, textAlign: 'center', marginTop: space.xs }}>{LIFE.gym}</Text> : null}
            </Rise>

            {price ? (
              <Rise t={words} i={1} style={{ marginTop: space.lg }}>
                <Worth price={price} />
              </Rise>
            ) : null}

            <Rise t={words} i={2} style={{ marginTop: space.lg, gap: space.md }}>
              {[0, 2].map((row) => (
                <View key={row} style={{ flexDirection: 'row', gap: space.md }}>
                  {best.slice(row, row + 2).map((b) => (
                    <View key={b.text} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
                      <View style={{ width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255, 138, 76, 0.16)' }}>
                        {b.icon === 'watch' ? <WatchIcon /> : <Icon name={b.icon as IconName} size={20} color={LIFE_LOOK.peach} />}
                      </View>
                      <Text style={{ flex: 1, fontFamily: type.bodySemi, fontSize: type.size.sub, lineHeight: type.size.sub * 1.35, color: LIFE_LOOK.ink }}>{b.text}</Text>
                    </View>
                  ))}
                </View>
              ))}
            </Rise>

            <Rise t={words} i={3}>
              {/* The 2 things stand right under the tiles, as one list; the button closes them from below. */}
              {more || !folds ? (
                <View style={{ gap: space.md, paddingTop: space.lg, paddingBottom: folds ? 0 : space.md }}>
                  {rest.map((line) => (
                    <View key={line} style={{ flexDirection: 'row', gap: space.md }}>
                      <View style={{ marginTop: 2 }}>
                        <Icon name="check" size={16} color={LIFE_LOOK.ember} />
                      </View>
                      <Text style={{ flex: 1, fontFamily: type.body, fontSize: type.size.body, color: LIFE_LOOK.ink }}>{line}</Text>
                    </View>
                  ))}
                </View>
              ) : null}
              {folds ? (
                <Pressable
                  testID="life-more"
                  onPress={() => (ready ? setMore((o) => !o) : undefined)}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: more }}
                  style={({ pressed }) => ({ alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: 48, paddingHorizontal: space.lg, marginTop: space.sm, opacity: pressed ? 0.6 : 1 })}
                >
                  <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: LIFE_LOOK.peach }}>{more ? LIFE.less : LIFE.more(rest.length)}</Text>
                  <View style={{ transform: [{ rotate: more ? '-90deg' : '90deg' }] }}>
                    <Icon name="chevron-right" size={16} color={LIFE_LOOK.peach} />
                  </View>
                </Pressable>
              ) : null}
            </Rise>
          </ScrollView>
          {/* With the last things open the page can scroll: nothing shows under the clock. */}
          {more ? <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: insets.top, backgroundColor: LIFE_LOOK.room }} /> : null}
          {cut ? (
            <View pointerEvents="none" style={{ height: 36, marginTop: -36 }}>
              <Svg width={width} height={36}>
                <Defs>
                  <LinearGradient id="lifeCut" x1={0} y1={0} x2={0} y2={36} gradientUnits="userSpaceOnUse">
                    <Stop offset={0} stopColor={LIFE_LOOK.room} stopOpacity={0} />
                    <Stop offset={1} stopColor={LIFE_LOOK.room} stopOpacity={0.9} />
                  </LinearGradient>
                </Defs>
                <Rect x={0} y={0} width={width} height={36} fill="url(#lifeCut)" />
              </Svg>
            </View>
          ) : null}
          <Rise t={words} i={4} style={{ paddingHorizontal: EDGE, paddingTop: space.sm, paddingBottom: insets.bottom + space.lg }}>
            <PrimaryButton label={LIFE.done} onPress={() => (ready ? onDone() : undefined)} testID="life-done" />
          </Rise>
        </>
      ) : null}

      <View pointerEvents={opened ? 'none' : 'box-none'} style={StyleSheet.absoluteFill}>
        <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: EDGE, right: EDGE, top: height * 0.44 - GIFT_H / 2 - 132, alignItems: 'center' }, closedStyle]}>
          <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ fontFamily: type.display, fontSize: 30, letterSpacing: -0.4, color: LIFE_LOOK.ink, textAlign: 'center' }}>
            {LIFE.boxTitle}
          </Text>
          <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.body, color: LIFE_LOOK.soft, textAlign: 'center', marginTop: space.sm }}>{LIFE.body}</Text>
        </Animated.View>
        <Pressable
          accessible={false}
          importantForAccessibility="no"
          testID="life-box-tap"
          onPress={() => setOpened(true)}
          style={{ position: 'absolute', alignSelf: 'center', top: height * 0.44 - GIFT_H / 2 }}
        >
          <GiftBox open={lid} hop={hop} />
        </Pressable>
        {opened ? null : (
          <View style={{ position: 'absolute', left: EDGE, right: EDGE, bottom: insets.bottom + space.lg }}>
            <PrimaryButton label={LIFE.open} onPress={() => setOpened(true)} testID="life-open" />
          </View>
        )}
      </View>

      {reduced ? null : <LifeBurst t={burst} y={cardTop + cardH * 0.7} />}
    </View>
  );
}

const WORDS_END = SHOW.wordsStep * 4 + SHOW.wordsMs;
/** From "Open your gift" until "Done" (the last part to come) can be read well: 1.9 seconds. */
const READY_MS = SHOW.boxMs + SHOW.wordsAt + SHOW.wordsStep * 4 + SHOW.wordsMs / 2;

/** One part of the page under the card: it comes up a little and gets clear, each a moment after the one above it. */
function Rise({ t, i, style, children }: { t: SharedValue<number>; i: number; style?: object; children: ReactNode }) {
  const move = useAnimatedStyle(() => {
    const p = Math.min(1, Math.max(0, (t.value - i * SHOW.wordsStep) / SHOW.wordsMs));
    const out = 1 - (1 - p) * (1 - p) * (1 - p);
    return { opacity: out, transform: [{ translateY: 18 * (1 - out) }] };
  });
  return <Animated.View style={[style, move]}>{children}</Animated.View>;
}

/** What the gift is worth, like a bill: the one-time price with a line through it, and what the member pays. The two labels stand on one line. */
function Worth({ price }: { price: string }) {
  return (
    <View
      testID="life-worth"
      accessible
      accessibilityLabel={LIFE.worthSpoken(price)}
      style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.md, borderRadius: 16, borderWidth: 1, borderColor: LIFE_LOOK.line, backgroundColor: LIFE_LOOK.plate }}
    >
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.sub, color: LIFE_LOOK.soft }}>{LIFE.worth}</Text>
        <Text style={{ fontFamily: type.bodyBold, fontSize: 20, lineHeight: 34, color: LIFE_LOOK.soft, textDecorationLine: 'line-through' }}>{price}</Text>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.sub, color: LIFE_LOOK.soft }}>{LIFE.youPay}</Text>
        <Text style={{ fontFamily: type.bodyBold, fontSize: 28, lineHeight: 34, color: LIFE_LOOK.peach }}>{LIFE.zero(price)}</Text>
      </View>
    </View>
  );
}

/** A small watch, in the line style of the app's own icons (which have none). */
function WatchIcon() {
  const line = { stroke: LIFE_LOOK.peach, strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' } as const;
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24">
      <Path d="M8.6 6.6 9.3 3h5.4l.7 3.6" {...line} />
      <Path d="M8.6 17.4 9.3 21h5.4l.7-3.6" {...line} />
      <Circle cx={12} cy={12} r={6.2} {...line} />
      <Path d="M12 9.2V12l1.8 1.2" {...line} />
    </Svg>
  );
}

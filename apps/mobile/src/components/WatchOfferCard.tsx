/**
 * F446 (R-1099, design X4) "design B, short" (owner yes 18 Dec 2026 19:53 IST): ONE look for both watch offers, the
 * card at the first workout start (tracker/components/WatchStartCard.tsx) and the Workout tab card
 * (components/WatchInstallCard.tsx). Each of those keeps its own show, hide and mark rules; this card only draws.
 * No title and no body line: a hero row (the watch on a soft glow, "NEXT SET 60 × 9" on its left, "HEART ♥ 132" on
 * its right; spoken as one picture) and a footer. Before a tap: "Install MettleUp on your watch" and "Not now".
 * After a tap on Install, whatever the result: the result line and "Got it" (his condition, 18 Dec 2026: the card
 * ALWAYS has a way to close, also when the watch could not install). The ring sweeps and the heart pulses; both
 * stand still when the phone asks for less movement.
 */
import { useEffect, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';

import { useBusyName } from '@/components/ui/busyName';
import { motionMode, useReduceMotion } from '@/components/ui/useReduceMotion';
import { WatchPicture } from '@/components/WatchPicture';
import { tokenScheme } from '@/theme/brandTokens';
import { color, radius, type } from '@/theme/tokens';
import { WATCH_PICTURE, WATCH_WORDS, watchOfferView } from '@/tracker/services/watchInstall';

/** X4 measures (dp). */
const HERO_HEIGHT = 128;
const WATCH_HEIGHT = 118;
const CHIP_WIDTH = 80;
const CHIP_EDGE = 10;
const HEART_INK = '#FF5A5F';
const HEART_PULSE_MS = 800; // each way: one pulse is 1.6 s
/** Picture words grow with the phone's text size up to the measured 1.3, never out of their 80 dp. */
const CHIP_TEXT_CAP = 1.3;

export interface WatchOfferCardProps {
  /** "Install" was tapped and Wear OS has not answered yet. */
  busy: boolean;
  /** The result line after a tap (installNote), or null before a tap. */
  note: string | null;
  onInstall: () => void;
  /** "Not now" or "Got it": the card closes at once. */
  onClose: () => void;
}

export function WatchOfferCard({ busy, note, onInstall, onClose }: WatchOfferCardProps) {
  const reduced = useReduceMotion();
  const view = watchOfferView(busy, note);
  const name = useBusyName(view.install ?? WATCH_WORDS.installFull, busy);
  return (
    <View
      style={{
        backgroundColor: color.surface,
        borderWidth: 1,
        borderColor: color.border,
        borderRadius: radius.lg,
        overflow: 'hidden',
      }}
    >
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={WATCH_WORDS.pictureLabel}
        style={{ height: HERO_HEIGHT, alignItems: 'center', justifyContent: 'center' }}
      >
        <Glow />
        <WatchPicture height={WATCH_HEIGHT} face="rest" moving={!reduced} />
        <Chip side="left" label={WATCH_PICTURE.nextLabel}>
          <Text maxFontSizeMultiplier={CHIP_TEXT_CAP} numberOfLines={1} style={[chipValue, { color: color.ink }]}>
            {WATCH_PICTURE.next}
          </Text>
        </Chip>
        <Chip side="right" label={WATCH_PICTURE.heartLabel}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
            <Heart moving={!reduced} />
            <Text maxFontSizeMultiplier={CHIP_TEXT_CAP} numberOfLines={1} style={[chipValue, { color: HEART_INK }]}>
              {` ${WATCH_PICTURE.heart}`}
            </Text>
          </View>
        </Chip>
      </View>
      <View style={{ paddingTop: 4, paddingBottom: 4, paddingHorizontal: 12 }}>
        {view.install != null ? (
          <Pressable
            onPress={onInstall}
            disabled={busy}
            accessibilityRole="button"
            {...name}
            testID="watch-offer-install"
            style={{ minHeight: 48, borderRadius: radius.pill, backgroundColor: color.accent, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 }}
          >
            <Text numberOfLines={1} style={{ fontFamily: type.bodyBold, fontSize: type.size.sub, color: color.onAccent }}>
              {view.install}
            </Text>
          </Pressable>
        ) : (
          <Text
            accessibilityLiveRegion="polite"
            style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, lineHeight: 19, color: color.ink, textAlign: 'center', paddingTop: 8, paddingHorizontal: 4 }}
          >
            {view.note}
          </Text>
        )}
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          testID="watch-offer-close"
          style={{ minHeight: 48, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.inkSecondary }}>{view.close}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const chipValue = { fontFamily: type.bodyBold, fontSize: type.size.sub, textAlign: 'center' as const };

/** A picture word pair at one side of the watch: a small grey label over its value. */
function Chip({ side, label, children }: { side: 'left' | 'right'; label: string; children: ReactNode }) {
  return (
    <View
      style={{
        position: 'absolute',
        top: 0,
        bottom: 0,
        width: CHIP_WIDTH,
        justifyContent: 'center',
        alignItems: 'center',
        ...(side === 'left' ? { left: CHIP_EDGE } : { right: CHIP_EDGE }),
      }}
    >
      <Text
        maxFontSizeMultiplier={CHIP_TEXT_CAP}
        numberOfLines={1}
        style={{ fontFamily: type.bodyBold, fontSize: type.size.caption, letterSpacing: 0.5, color: color.inkMuted, textAlign: 'center' }}
      >
        {label}
      </Text>
      {children}
    </View>
  );
}

/** The heart that pulses (opacity 0.35 to 1 and back, 1.6 s); still and full when the phone asks for less movement. */
function Heart({ moving }: { moving: boolean }) {
  const glow = useSharedValue(1);
  useEffect(() => {
    if (!moving) {
      cancelAnimation(glow);
      glow.value = 1;
      return undefined;
    }
    glow.value = 0.35;
    glow.value = withRepeat(
      withTiming(1, { duration: HEART_PULSE_MS, easing: Easing.inOut(Easing.ease), reduceMotion: motionMode(false) }),
      -1,
      true,
      undefined,
      motionMode(false),
    );
    return () => cancelAnimation(glow);
  }, [moving, glow]);
  const pulse = useAnimatedStyle(() => ({ opacity: glow.value }));
  return (
    <Animated.Text maxFontSizeMultiplier={CHIP_TEXT_CAP} style={[chipValue, { color: HEART_INK }, pulse]}>
      ♥
    </Animated.Text>
  );
}

/** The soft accent glow behind the watch: an ellipse 60% wide and 78% high, centred at 50% / 52%. */
function Glow() {
  const strength = tokenScheme() === 'light' ? 0.2 : 0.3;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%">
        <Defs>
          <RadialGradient id="watchOfferGlow" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={color.accent} stopOpacity={strength} />
            <Stop offset="1" stopColor={color.accent} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Ellipse cx="50%" cy="52%" rx="30%" ry="39%" fill="url(#watchOfferGlow)" />
      </Svg>
    </View>
  );
}

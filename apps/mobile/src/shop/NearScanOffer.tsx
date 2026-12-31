/**
 * R-1208 (F221) task 3.17, design D8 "The QR offer": under the orange card of the summary page, when the gym checks in by
 * location and this workout made no visit. It says why, and offers the QR scan. nearCheckInRun.ts decides if there is an
 * offer (`offer` in its store, once on an India day) and reads the phone again when the app comes back to the front; the
 * words are scanOfferWords in nearCheckIn.ts.
 */
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { Card, GhostButton } from '@/components/ui';
import { useAnnounce } from '@/components/ui/useAnnounce';
import { useReduceMotion } from '@/components/ui/useReduceMotion';
import { color, space, type } from '@/theme/tokens';

import { nearIsMine, scanOfferWords, type OfferButton } from './nearCheckIn';
import { allowNear, noteNearSaid, useNearCheckIn } from './nearCheckInRun';
import { useHandReason } from './nearHooks';

const OPEN_MS = 220;
/** The page moved down for the card: a tap that was meant for something else does nothing. */
const FIRST_TAP_MS = 500;
const TEST_ID: Record<OfferButton, string> = { 'Scan QR': 'near-offer-scan', 'Allow location': 'near-offer-allow', 'Open settings': 'near-offer-settings' };

export function NearScanOffer({ startedAt }: { startedAt: number }) {
  const router = useRouter();
  const s = useNearCheckIn();
  const offer = s.offer?.startedAt === startedAt && nearIsMine(s) ? s.offer : null;
  const why = useHandReason(offer ? s.memberId : '', offer?.kind === 'refused' || offer?.kind === 'location-off');
  const words = offer && why ? scanOfferWords(offer.kind, s.spots[0]?.gymName ?? 'your gym', why) : null;
  const shows = words != null;
  const shownAt = useRef(0);
  const asking = useRef(false);
  useEffect(() => {
    if (!shows) return;
    shownAt.current = Date.now();
    noteNearSaid();
  }, [shows]);
  useAnnounce(words?.text);

  if (!words) return null;
  const press = (b: OfferButton): void => {
    if (Date.now() - shownAt.current < FIRST_TAP_MS || asking.current) return;
    if (b === 'Scan QR') router.push('/scan');
    else if (b === 'Open settings') void Linking.openSettings().catch((e: unknown) => console.warn('[ForgeErr] near check-in: the phone settings did not open', e));
    else {
      asking.current = true;
      void allowNear().finally(() => {
        asking.current = false;
      });
    }
  };
  const [main, ...others] = words.buttons;
  return (
    <Opens>
      <Card style={{ gap: space.sm }}>
        <View testID="near-offer" style={{ gap: space.sm }}>
          <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.sub, lineHeight: 20, color: color.ink }}>{words.text}</Text>
          {main ? <GhostButton label={main} icon={main === 'Scan QR' ? 'camera' : undefined} onPress={() => press(main)} testID={TEST_ID[main]} /> : null}
          {others.map((b) => (
            <Pressable
              key={b}
              onPress={() => press(b)}
              accessibilityRole="button"
              accessibilityLabel={b}
              testID={TEST_ID[b]}
              style={{ minHeight: 48, alignItems: 'center', justifyContent: 'center' }}
            >
              <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.accent, textAlign: 'center' }}>{b}</Text>
            </Pressable>
          ))}
        </View>
      </Card>
    </Opens>
  );
}

/** Opens its height, with the gap above it, so the page slides down and does not jump. It follows when the words change. */
function Opens({ children }: { children: ReactNode }) {
  const reduced = useReduceMotion();
  const height = useSharedValue(0);
  const open = useSharedValue(0);
  const [moving, setMoving] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setMoving(false), OPEN_MS + 100);
    return () => clearTimeout(t);
  }, []);
  const style = useAnimatedStyle(() => ({ height: height.value, marginTop: -space.lg * (1 - open.value), opacity: open.value }));
  return (
    // Nothing is cut after the move: the shadow of the card needs its room.
    <Animated.View style={[{ overflow: moving ? 'hidden' : 'visible' }, style]}>
      <View
        style={{ position: 'absolute', left: 0, right: 0, top: 0 }}
        onLayout={(e) => {
          const h = e.nativeEvent.layout.height;
          height.value = reduced ? h : withTiming(h, { duration: OPEN_MS });
          open.value = reduced ? 1 : withTiming(1, { duration: OPEN_MS });
        }}
      >
        {children}
      </View>
    </Animated.View>
  );
}

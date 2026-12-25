/**
 * R-1208 (F221) task 3.7, design D8: "We could not find your location." in the workout, once a day at most (the rules:
 * findLine in nearWords.ts). It stands between the list and the bar at the bottom, so the list above it does not move.
 * While the member types it is away, and it never comes in then. A new record hides it but keeps its place.
 */
import { useIsFocused, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Keyboard, Platform, Pressable, Text, View } from 'react-native';
import Animated, { FadeInDown, FadeOut } from 'react-native-reanimated';
import { create } from 'zustand';

import { Icon } from '@/components/ui';
import { useAnnounce } from '@/components/ui/useAnnounce';
import { useReduceMotion } from '@/components/ui/useReduceMotion';
import { color, radius, space, type } from '@/theme/tokens';
import { useWorkoutUi } from '@/tracker/store/workoutUiStore';

import { NEAR_NOT_FOUND } from './nearCheckIn';
import { noteNearSaid } from './nearCheckInRun';
import { useNearState } from './nearHooks';
import { findLine } from './nearWords';

/** Of one workout. Kept outside the part: the workout page can close and open again. */
interface Kept {
  startedAt: number | null;
  shown: boolean;
  over: boolean;
  awaySince: number | null;
}
const FRESH: Kept = { startedAt: null, shown: false, over: false, awaySince: null };
const useKept = create<Kept>(() => FRESH);
const keptOf = (startedAt: number | null): Kept => {
  const k = useKept.getState();
  return k.startedAt === startedAt ? k : { ...FRESH, startedAt };
};

/** A finger that was on its way to a set must not open the scanner. */
const TAPS_AFTER_MS = 500;

function useTyping(): boolean {
  const [typing, setTyping] = useState(() => Keyboard.isVisible());
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setTyping(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setTyping(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return typing;
}

export function NearLine() {
  const router = useRouter();
  const focused = useIsFocused();
  const typing = useTyping();
  const reduced = useReduceMotion();
  const state = useNearState();
  const recordShows = useWorkoutUi((s) => s.record != null || s.lastTime != null);
  const kept = useKept();
  const startedAt = state.workout?.startedAt ?? null;
  const mine = kept.startedAt === startedAt ? kept : FRESH;
  const { shown, over, awaySince } = mine;
  const what = findLine({ ...state, shown, over, awaySince, recordShows }, Date.now());
  const shows = what === 'show' && !typing;
  const hasPlace = shows || (what === 'wait' && shown && !typing);

  // Another screen of the app is in front: since when. Back here: too long = the line is dropped (`what` says it).
  const dropped = what === 'dropped';
  useEffect(() => {
    if (startedAt == null || !focused) return undefined;
    const k = keptOf(startedAt);
    if (k.awaySince != null) useKept.setState({ ...k, awaySince: null, over: k.over || dropped });
    return () => useKept.setState({ ...keptOf(startedAt), awaySince: Date.now() });
    // `dropped` is read once, at the moment of coming back.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focused, startedAt]);

  useEffect(() => {
    if (!shows || shown || startedAt == null) return;
    useKept.setState({ ...keptOf(startedAt), shown: true });
    noteNearSaid();
  }, [shows, shown, startedAt]);

  const [tapsOn, setTapsOn] = useState(false);
  useEffect(() => {
    if (!shows) return undefined;
    const t = setTimeout(() => setTapsOn(true), TAPS_AFTER_MS);
    return () => {
      clearTimeout(t);
      setTapsOn(false);
    };
  }, [shows]);
  useAnnounce(shows ? NEAR_NOT_FOUND.text : null);

  if (!hasPlace) return null;
  return (
    <Animated.View
      entering={reduced ? undefined : FadeInDown.duration(220)}
      exiting={reduced ? undefined : FadeOut.duration(160)}
      style={{ marginTop: space.sm }}
    >
      <View
        testID="near-line"
        pointerEvents={shows && tapsOn ? 'auto' : 'none'}
        accessibilityElementsHidden={!shows}
        importantForAccessibility={shows ? 'auto' : 'no-hide-descendants'}
        style={{
          opacity: shows ? 1 : 0,
          flexDirection: 'row',
          alignItems: 'center',
          paddingLeft: space.lg,
          paddingRight: space.xs,
          paddingVertical: space.sm,
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor: color.border,
          backgroundColor: color.surfaceRaised,
        }}
      >
        <Text style={{ flex: 1, fontFamily: type.bodyMedium, fontSize: type.size.sub, lineHeight: 18, color: color.ink }}>{NEAR_NOT_FOUND.text}</Text>
        <Pressable
          onPress={() => router.push('/scan')}
          accessibilityRole="button"
          testID="near-scan"
          style={({ pressed }) => ({ minHeight: 48, paddingHorizontal: space.md, justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
        >
          <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.accent }}>{NEAR_NOT_FOUND.button}</Text>
        </Pressable>
        <Pressable
          onPress={() => useKept.setState({ ...keptOf(startedAt), over: true })}
          accessibilityRole="button"
          accessibilityLabel="Close"
          testID="near-line-close"
          style={({ pressed }) => ({ width: 48, height: 48, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
        >
          <Icon name="close" size={18} color={color.inkMuted} />
        </Pressable>
      </View>
    </Animated.View>
  );
}

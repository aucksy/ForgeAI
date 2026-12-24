/**
 * The one Undo bar (Appendix B: "Undo for deletes, rather than 'Are you sure?'"). It stays at
 * least 6 s, stands still while a finger is on it, and goes when the time is up or the action
 * is tapped. With a screen reader on it stays 20 s, and never shorter than the phone's own setting for short
 * messages asks (R-1136). Place it yourself (e.g. absolute, above the bottom safe area); give it
 * `key={thing.id}` so a new delete starts a fresh clock.
 */
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Pressable, Text, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';

import { onIphone } from '@/lib/onIphone';
import { color, radius, shadow, space, type } from '@/theme/tokens';

import { UNDO_MIN_MS, undoClock, undoStayMs } from './undoClock';
import { useReduceMotion } from './useReduceMotion';

export interface UndoBarProps {
  /** What just happened, e.g. "Set 3 deleted". */
  message: string;
  /** Default "Undo". */
  actionLabel?: string;
  onAction: () => void;
  /** Called once when the time runs out (not after the action). */
  onDismiss: () => void;
  /** How long it stays at least; never less than 6000 ms. */
  durationMs?: number;
}

export function UndoBar({ message, actionLabel = 'Undo', onAction, onDismiss, durationMs }: UndoBarProps) {
  const clock = useRef(undoClock.start(Date.now(), durationMs));
  const finished = useRef(false);
  const [, setTick] = useState(0);
  const reduced = useReduceMotion();

  useEffect(() => {
    if (finished.current || clock.current.runningSince == null) return;
    const t = setTimeout(() => {
      if (finished.current) return;
      finished.current = true;
      onDismiss();
    }, undoClock.left(clock.current, Date.now()));
    return () => clearTimeout(t);
  });

  // Once, when the bar opens (a new change opens a new bar: its `key`).
  useEffect(() => {
    let live = true;
    // The live region below speaks on Android only.
    if (onIphone()) AccessibilityInfo.announceForAccessibility(message);
    const failed = (what: string, e: unknown) => console.warn('[undo bar] the phone did not say', what, e);
    void Promise.all([
      AccessibilityInfo.isScreenReaderEnabled().catch((e: unknown) => {
        failed('if a screen reader is on', e);
        return false;
      }),
      AccessibilityInfo.getRecommendedTimeoutMillis(UNDO_MIN_MS).catch((e: unknown) => {
        failed('how long a message stays', e);
        return UNDO_MIN_MS;
      }),
    ]).then(([readerOn, phoneMs]) => {
      const extra = undoStayMs(durationMs, phoneMs, readerOn) - undoStayMs(durationMs, UNDO_MIN_MS, false);
      if (!live || finished.current || extra <= 0) return;
      clock.current = undoClock.stretch(clock.current, extra);
      setTick((n) => n + 1);
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const hold = () => {
    clock.current = undoClock.pause(clock.current, Date.now());
    setTick((n) => n + 1);
  };
  const release = () => {
    clock.current = undoClock.resume(clock.current, Date.now());
    setTick((n) => n + 1);
  };

  return (
    <Animated.View
      entering={reduced ? undefined : FadeInDown.duration(200)}
      exiting={reduced ? undefined : FadeOutDown.duration(160)}
      onTouchStart={hold}
      onTouchEnd={release}
      onTouchCancel={release}
      accessibilityLiveRegion="polite"
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.sm,
        minHeight: 56,
        paddingLeft: space.lg,
        paddingRight: space.xs,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: color.borderStrong,
        backgroundColor: color.surfaceRaised,
        ...shadow.card,
      }}
    >
      <View style={{ flex: 1, paddingVertical: space.sm }}>
        <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink }}>{message}</Text>
      </View>
      <Pressable
        onPress={() => {
          if (finished.current) return;
          finished.current = true;
          onAction();
        }}
        accessibilityRole="button"
        accessibilityLabel={`${actionLabel}: ${message}`}
        style={({ pressed }) => ({
          minHeight: 48,
          minWidth: 64,
          paddingHorizontal: space.md,
          borderRadius: radius.sm,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: pressed ? color.accentSoft : 'transparent',
        })}
      >
        <Text style={{ fontFamily: type.bodyBold, fontSize: type.size.body, color: color.accent }}>{actionLabel}</Text>
      </Pressable>
    </Animated.View>
  );
}

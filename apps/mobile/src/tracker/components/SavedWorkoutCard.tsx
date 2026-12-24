/**
 * R-1132 (D7b): "Your earlier workout is saved", on the Workout tab right above "Up next". A workout that was open when
 * the app was closed and could not be read at the start stays on this phone; here the member sees that and opens it.
 * It is no notice (lib/workoutNotices.ts does not know it): nothing hides it and it has no close button. It goes when
 * that workout opens, or when there is none. The words come from `savedWorkoutCard`.
 */
import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';

import { Card, PrimaryButton } from '@/components/ui';
import { InlineError } from '@/components/ui/InlineError';
import { thud } from '@/lib/haptics';
import { color, space, type } from '@/theme/tokens';

import { savedWorkoutCard } from '../lib/savedWorkoutCard';
import { isCorrecting, useActiveWorkout } from '../store/activeWorkoutStore';

/** `onOpen`: the earlier workout is open now: go to it, as "Resume" on the Up next card does. */
export function SavedWorkoutCard({ onOpen }: { onOpen: () => void }) {
  const state = useActiveWorkout((s) => s.savedWorkout);
  const active = useActiveWorkout((s) => s.active);
  const editing = useActiveWorkout((s) => s.active && isCorrecting(s));
  const [failedAgain, setFailedAgain] = useState(false);
  const [busy, setBusy] = useState(false);
  const running = useRef(false);

  // "Still could not open it" belongs to the last tap: a workout opened since then starts afresh.
  useEffect(() => {
    if (active) setFailedAgain(false);
  }, [active]);

  const words = savedWorkoutCard(state, active, editing, failedAgain);
  if (!words) return null;

  const open = async (): Promise<void> => {
    if (running.current) return;
    running.current = true;
    thud();
    setBusy(true);
    setFailedAgain(false);
    try {
      const result = await useActiveWorkout.getState().reopenSaved();
      if (result === 'open') onOpen();
      else if (result === 'failed') setFailedAgain(true);
    } catch (e) {
      console.warn('[ForgeErr] the earlier workout could not be opened from its card', e);
      setFailedAgain(true);
    } finally {
      running.current = false;
      setBusy(false);
    }
  };

  return (
    <View testID="saved-workout-card">
      <Card>
        <View style={{ gap: space.md }}>
          <Text accessibilityRole="header" style={{ fontFamily: type.bodyBold, fontSize: type.size.h3, lineHeight: 22, color: color.ink }}>
            {words.title}
          </Text>
          {words.failed ? (
            <InlineError message={words.line} />
          ) : (
            <Text style={{ fontFamily: type.body, fontSize: type.size.body, lineHeight: 22, color: color.inkSecondary }}>{words.line}</Text>
          )}
          {words.button ? <PrimaryButton label={words.button} loading={busy} onPress={() => void open()} testID="saved-workout-open" /> : null}
        </View>
      </Card>
    </View>
  );
}

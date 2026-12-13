/**
 * R-688 (F225): the running total under the workout clock, "1,470 kg lifted · 3 sets", as Hevy
 * shows volume and sets while you train. It shows from the first ticked working set, so an
 * empty workout or a new custom exercise has a total as soon as anything is lifted (hidden at 0:
 * G5 feel review, 29 Nov 2026). While hidden its row stays (empty, and silent to a screen reader),
 * so the exercise list never jumps under a finger at the first tick or the last untick (review,
 * 30 Nov 2026). While correcting a saved workout or logging a past one it counts the rows Save
 * keeps. The numbers and words are the finish screen's (services/liveTotal.ts).
 *
 * The exercises' saved settings (pull-ups add body weight, "each" dumbbells count both) are read
 * once per change of lifts; until then, and if that read fails, each card counts by what it shows.
 * A failed read is retried quietly and logged: the member never sees the app's own trouble.
 */
import { memo, useEffect, useMemo, useState } from 'react';
import { Text } from 'react-native';

import { useUnits } from '@/lib/useUnits';
import { color, space, type } from '@/theme/tokens';
import type { BodyweightPoint } from '@/tracker/engine/volume';
import {
  liveBodyweight,
  liveTotal,
  liveTotalA11y,
  liveTotalShown,
  liveTotalText,
  loadLiveRules,
  type LiveRule,
} from '@/tracker/services/liveTotal';
import type { DraftExercise } from '@/tracker/store/activeWorkoutStore';

const NO_RULES: ReadonlyMap<string, LiveRule> = new Map();
const RETRIES = 3;
const RETRY_MS = 1500;

export const LiveTotal = memo(function LiveTotal({
  exercises,
  dateISO,
  correcting,
  inBar = false,
}: {
  exercises: readonly DraftExercise[];
  /**
   * R-1047 (approved card layout, 13 Dec 2026): it sits in the top bar's centre column, under the clock, with no
   * margins of its own and one line in the small size (the bar keeps its height). Off: the old row under the bar.
   */
  inBar?: boolean;
  /** The workout's day (its start day, or a corrected workout's date): whose body weight counts. */
  dateISO: string;
  /** An edit of a saved workout or a past workout being logged: count what Save keeps. */
  correcting: boolean;
}) {
  const u = useUnits();
  const idsKey = useMemo(() => [...new Set(exercises.map((e) => e.exerciseId))].sort().join('|'), [exercises]);
  const [read, setRead] = useState<{ rules: Map<string, LiveRule>; bw: BodyweightPoint[] } | null>(null);

  useEffect(() => {
    let alive = true;
    let tries = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const ids = idsKey ? idsKey.split('|') : [];
    const load = (): void => {
      loadLiveRules(ids).then(
        (r) => {
          if (alive) setRead(r);
        },
        (e: unknown) => {
          console.warn('[ForgeErr] live total: exercise settings not read', e);
          tries += 1;
          if (alive && tries < RETRIES) timer = setTimeout(load, RETRY_MS);
        },
      );
    };
    load();
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
    };
  }, [idsKey]);

  const total = useMemo(
    () => liveTotal(exercises, read?.rules ?? NO_RULES, read ? liveBodyweight(read.bw, dateISO) : null, { correcting }),
    [exercises, read, dateISO, correcting],
  );

  // Hidden until the first working set is ticked (G5: a ticked warm-up beside "0 sets" looked wrong).
  // Its row is kept while hidden (same font, one blank line), so nothing below it moves.
  const shown = liveTotalShown(total);
  const style = inBar
    ? {
        textAlign: 'center' as const,
        fontFamily: type.bodyMedium,
        fontSize: type.size.caption + 1,
        lineHeight: 16,
        color: color.inkSecondary,
      }
    : {
        textAlign: 'center' as const,
        fontFamily: type.bodyMedium,
        fontSize: type.size.sub,
        color: color.inkSecondary,
        marginTop: -space.sm,
        marginBottom: space.md,
      };
  if (!shown) {
    return (
      <Text
        testID="live-total-space"
        accessible={false}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
        numberOfLines={1}
        style={style}
      >
        {'\u00A0'}
      </Text>
    );
  }

  return (
    <Text testID="live-total" accessibilityLabel={liveTotalA11y(total, u)} numberOfLines={2} style={style}>
      {liveTotalText(total, u)}
    </Text>
  );
});

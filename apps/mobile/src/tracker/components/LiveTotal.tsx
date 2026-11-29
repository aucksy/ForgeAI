/**
 * R-688 (F225): the running total under the workout clock, "1,470 kg lifted · 3 sets", as Hevy
 * shows volume and sets while you train. It reads "0 kg lifted · 0 sets" from the start, so an
 * empty workout or a new custom exercise always has a total, and it never jumps the page when the
 * first set is ticked. The numbers and words are the finish screen's (services/liveTotal.ts).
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
}: {
  exercises: readonly DraftExercise[];
  /** The workout's day (its start day, or a corrected workout's date): whose body weight counts. */
  dateISO: string;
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
    () => liveTotal(exercises, read?.rules ?? NO_RULES, read ? liveBodyweight(read.bw, dateISO) : null),
    [exercises, read, dateISO],
  );

  return (
    <Text
      testID="live-total"
      accessibilityLabel={liveTotalA11y(total, u)}
      numberOfLines={1}
      style={{
        textAlign: 'center',
        fontFamily: type.bodyMedium,
        fontSize: type.size.sub,
        color: color.inkSecondary,
        marginTop: -space.sm,
        marginBottom: space.md,
      }}
    >
      {liveTotalText(total, u)}
    </Text>
  );
});

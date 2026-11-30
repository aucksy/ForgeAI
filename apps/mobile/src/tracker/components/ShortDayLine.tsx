/**
 * R-344 (owner, 5 Nov 2026), F193 step 1; rebuilt by R-726 (F287, the owner's own find, 28 Nov 2026).
 * The one steady card under the finish screen's big card after a CLEARLY weaker workout compared FAIRLY
 * (weakDayShows): the main line always, and with "Sleep and workouts" on (Settings, Health apps; Android only)
 * a second row with last night's sleep, or a muted row saying why it is missing. The words and every rule are
 * PURE in phone/sleepLink.ts (weakDayNote); this only reads the night (in memory, never stored or sent) and
 * draws it. Sleep is read only once the card is sure to show (collect less).
 * Design: docs/designs/R-726.md.
 */
import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';

import { Card, Icon } from '@/components/ui';
import { color, space, type } from '@/theme/tokens';

import { QA_SLEEP_NOTE, qaSleepInUse, readSleepState, weakDayNote, weakDayShows, type WeakDayNote } from '../phone/sleepLink';
import type { HeroTone } from '../services/kgHero';

const ICON = 20;

function Row({ icon, text, muted }: { icon: 'meal' | 'clock'; text: string; muted: boolean }) {
  return (
    <View accessible accessibilityLabel={text} style={{ flexDirection: 'row', gap: space.md, alignItems: 'flex-start' }}>
      <View style={{ marginTop: 2 }}>
        <Icon name={icon} size={ICON} color={muted ? color.inkMuted : color.accent} />
      </View>
      <Text style={{ flex: 1, fontFamily: type.body, fontSize: type.size.body, color: muted ? color.inkMuted : color.ink, lineHeight: 21 }}>
        {text}
      </Text>
    </View>
  );
}

export function ShortDayLine({
  workoutId,
  startedAt,
  tone,
  easyWeek,
  drop,
  fair,
}: {
  workoutId: string;
  startedAt: number;
  tone: HeroTone | null | undefined;
  easyWeek: boolean;
  /** R-726: how much lighter today was (kgHero's drop), 0.1 = 10 %. */
  drop: number | undefined;
  /** R-726: "previous" was a fair comparison (coachNote's fair). */
  fair: boolean | undefined;
}) {
  const [note, setNote] = useState<WeakDayNote | null>(null);
  const [qa, setQa] = useState(false);
  // Worked out once per workout (marked only when the read lands, so a re-run effect reads again).
  const doneFor = useRef<string | null>(null);

  // A different workout never keeps the last one's card.
  useEffect(() => {
    if (doneFor.current !== null && doneFor.current !== workoutId) {
      doneFor.current = null;
      setNote(null);
    }
  }, [workoutId]);

  useEffect(() => {
    if (tone !== 'down' || easyWeek || doneFor.current === workoutId) return;
    // Decide first, read sleep only when the card shows.
    if (!weakDayShows({ tone, easyWeek, drop, fair })) return;
    let alive = true;
    void readSleepState(startedAt).then((sleep) => {
      if (!alive) return;
      doneFor.current = workoutId;
      setQa(qaSleepInUse());
      setNote(weakDayNote({ tone, easyWeek, drop, fair, sleep }));
    });
    return () => {
      alive = false;
    };
  }, [workoutId, startedAt, tone, easyWeek, drop, fair]);

  if (!note) return null;
  return (
    <Card style={{ gap: space.sm }}>
      <Row icon="meal" text={note.text} muted={false} />
      {note.sleep ? <Row icon="clock" text={note.sleep.text} muted={note.sleep.muted} /> : null}
      {qa && note.sleep && !note.sleep.muted ? (
        <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.caption, color: color.inkMuted, marginLeft: ICON + space.md }}>{QA_SLEEP_NOTE}</Text>
      ) : null}
    </Card>
  );
}

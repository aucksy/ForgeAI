/**
 * F153: the gym's challenge as a card of its own in "My gym" (design D3.1); moved from LeaderboardCard.tsx with the same
 * words. For every member of a gym with the ranking pack: "Share my workouts with gym mates" and a verified number do not
 * matter here. The phone sends its day totals when the Gym tab opens (leaderboardPush.ts, at most every 10 minutes) and
 * reads the answer; after a send it reads once more. No challenge = no card and no gap. No internet = the last answer in memory.
 */
import { hasFeature } from '@forgeai/theme';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';

import { Card } from '@/components/ui';
import { addDays, todayISO } from '@/lib/date';
import type { UnitSystem } from '@/lib/units';
import { useUnits } from '@/lib/useUnits';
import { color, space, type } from '@/theme/tokens';

import { BOARD_WORDS, challengeLine, kgNoteInChallenge } from './boardWords';
import { useFeedNow } from './feed/feedNow';
import { useReportReady } from './gymSectionReady';
import { challengeFill, type BoardChallenge } from './leaderboard';
import { peekBoard, pushBoard, readBoard, type BoardRead } from './leaderboardSync';
import type { GymLink } from './types';

/** An ended challenge stays this many days, so that a member who hit the goal can show it at the desk. */
export const CHALLENGE_STAYS_DAYS = 7;

/** The challenge to draw: running, or ended at most 7 days ago. PURE. */
export function challengeToShow(c: BoardChallenge | null, today: string): BoardChallenge | null {
  return c != null && c.endsOn >= addDays(today, -CHALLENGE_STAYS_DAYS) ? c : null;
}

const textStyle = () => ({ fontFamily: type.body, fontSize: type.size.sub, lineHeight: 20, color: color.inkSecondary }) as const;

/** `refreshKey` goes up with each pull to refresh. */
export function ChallengeCard({ link, refreshKey = 0 }: { link: GymLink; refreshKey?: number }) {
  const units = useUnits();
  // The made-up answer of the test pictures: nothing real is asked or sent then.
  const sample = useFeedNow((s) => s.sample);
  const made = useFeedNow((s) => s.challenge);
  const quiet = sample || !hasFeature(link, 'challenge');
  const [real, setReal] = useState<BoardChallenge | null>(() => peekBoard(link)?.challenge ?? null);
  const [answered, setAnswered] = useState(() => peekBoard(link) != null);

  useFocusEffect(
    useCallback(() => {
      if (quiet) return undefined;
      let live = true;
      const apply = (r: BoardRead): void => {
        if (!live) return;
        if (r.kind === 'board') setReal(r.board.challenge);
        else if (r.kind === 'hidden') setReal(null);
        setAnswered(true);
      };
      void (async () => {
        // Read at once; if the phone just sent its numbers, read again so they show.
        const pushed = pushBoard('focus');
        apply(await readBoard(link));
        if ((await pushed) === 'sent') apply(await readBoard(link));
      })().catch((e: unknown) => {
        console.warn('[board] challenge refresh', e);
        if (live) setAnswered(true);
      });
      return () => {
        live = false;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps -- refreshKey asks again
    }, [link, quiet, refreshKey]),
  );
  useReportReady('challenge', quiet || answered);

  const challenge = challengeToShow(sample ? made : quiet ? null : real, todayISO());
  if (!challenge) return null;
  return (
    <Card style={{ marginTop: space.md }}>
      <ChallengeBlock c={challenge} today={todayISO()} units={units} />
    </Card>
  );
}

export function ChallengeBlock({ c, today, units, line: under = false }: { c: BoardChallenge; today: string; units: UnitSystem; /** A line under it (the old leaderboard's card, until 3.4). */ line?: boolean }) {
  const line = challengeLine(c, today, units);
  const says = kgNoteInChallenge(c, today);
  return (
    <View
      accessible
      accessibilityLabel={`${c.title}. ${line}.${says ? ` ${BOARD_WORDS.kgNote}` : ''}${c.hit ? ` ${BOARD_WORDS.hit(c.prizeDays)}` : ''}`}
      style={{ gap: space.xs, ...(under ? { paddingBottom: space.md, marginBottom: space.xs, borderBottomWidth: 1, borderBottomColor: color.border } : null) }}
    >
      <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink }}>{c.title}</Text>
      <Text style={textStyle()}>{line}</Text>
      {says ? <Text style={textStyle()}>{BOARD_WORDS.kgNote}</Text> : null}
      <View style={{ height: 8, borderRadius: 4, marginTop: space.xs, backgroundColor: color.surfaceSunken, overflow: 'hidden' }}>
        <View style={{ width: `${Math.round(challengeFill(c) * 100)}%`, height: 8, borderRadius: 4, backgroundColor: c.hit ? color.accentBright : color.accent }} />
      </View>
      {c.hit ? <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, lineHeight: 20, color: color.accentBright }}>{BOARD_WORDS.hit(c.prizeDays)}</Text> : null}
    </View>
  );
}

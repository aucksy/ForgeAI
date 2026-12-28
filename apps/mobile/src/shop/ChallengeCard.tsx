/**
 * F153: the gym's challenge as a card of its own in "My gym" (design D3.1); moved from LeaderboardCard.tsx with the same
 * words. Task 3.1 gives it the server's answer.
 */
import { Text, View } from 'react-native';

import { Card } from '@/components/ui';
import { todayISO } from '@/lib/date';
import type { UnitSystem } from '@/lib/units';
import { useUnits } from '@/lib/useUnits';
import { color, space, type } from '@/theme/tokens';

import { BOARD_WORDS, challengeLine, kgNoteInChallenge } from './boardWords';
import { challengeFill, type BoardChallenge } from './leaderboard';

const textStyle = () => ({ fontFamily: type.body, fontSize: type.size.sub, lineHeight: 20, color: color.inkSecondary }) as const;

export function ChallengeCard({ challenge }: { challenge: BoardChallenge | null }) {
  const units = useUnits();
  if (!challenge) return null;
  return (
    <Card style={{ marginTop: space.md }}>
      <ChallengeBlock c={challenge} today={todayISO()} units={units} />
    </Card>
  );
}

export function ChallengeBlock({ c, today, units, line: under = false }: { c: BoardChallenge; today: string; units: UnitSystem; /** A line under it (the leaderboard's card). */ line?: boolean }) {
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

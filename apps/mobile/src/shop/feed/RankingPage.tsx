/**
 * F153, F241: the page "Ranking" behind the row in Feed: the two lists of today with a face, a name and a place of its own for
 * each person. Only people who share stand in it. Data as props; `FeedRankingPage` (FeedPages.tsx) joins it to the phone.
 */
import { useState, type ReactNode } from 'react';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';

import { GhostButton, Skeleton } from '@/components/ui';
import type { UnitSystem } from '@/lib/units';
import { color, radius, space, type } from '@/theme/tokens';
import { SegmentedTabs } from '@/tracker/components/SegmentedTabs';

import { BOARD_WORDS, kgTabLabel, rankText, valueNumber, valueText, youLine } from '../boardWords';
import type { BoardMeasure } from '../leaderboard';
import { FeedNote } from './FeedClosed';
import { FeedFace } from './FeedFace';
import { Again } from './FeedPart';
import { FEED_WORDS, firstAtGym, offlineLine, sharingCount } from './feedWords';
import { meUnderTheTen, ownLine, type OwnNumbers, type Ranking, type RankingRow } from './ranking';

/** What the page shows. `off` and `closed` hold a card that Feed draws too (`children`), with the own numbers under it. */
export type RankingView =
  | { kind: 'loading' }
  | { kind: 'offline' }
  | { kind: 'failed' }
  | { kind: 'own'; /** null = the phone still reads them. */ own: OwnNumbers | null }
  | { kind: 'on'; ranking: Ranking; /** The time of the kept answer while there is no internet. */ offlineAt: number | null; /** The newest question got no answer: the kept lists stay, with "Try again". */ failed?: boolean; /** Asked without the own numbers: "no place" says nothing. */ ownUnknown?: boolean };

export interface RankingPageProps {
  view: RankingView;
  units: UnitSystem;
  faceOf: (person: number) => string | null;
  onPerson: (person: number) => void;
  onTell: () => void;
  onTryAgain: () => void;
  children?: ReactNode;
}

const quiet = () => ({ fontFamily: type.body, fontSize: type.size.sub, lineHeight: 20, color: color.inkSecondary }) as const;

export function RankingPage({ view, units, faceOf, onPerson, onTell, onTryAgain, children }: RankingPageProps) {
  const [tab, setTab] = useState<BoardMeasure>('workouts');
  if (view.kind === 'loading') {
    return (
      <View style={{ gap: space.lg, paddingTop: space.lg }}>
        {[0, 1, 2, 3, 4].map((i) => (
          <Skeleton key={i} width="100%" height={40} />
        ))}
      </View>
    );
  }
  if (view.kind === 'offline' || view.kind === 'failed') {
    return <FeedNote title={view.kind === 'offline' ? FEED_WORDS.ranking.needsInternet : FEED_WORDS.ranking.failed} buttons={[{ label: FEED_WORDS.state.tryAgain, onPress: onTryAgain, quiet: true }]} />;
  }
  if (view.kind === 'own') {
    return (
      <View style={{ gap: space.lg }}>
        {children}
        {view.own ? <Text style={{ ...quiet(), fontFamily: type.bodySemi, color: color.ink }}>{ownLine(view.own, units)}</Text> : null}
      </View>
    );
  }
  const r = view.ranking;
  const list = r[tab];
  const under = meUnderTheTen(list, r.person);
  const others = list.top.some((x) => x.person !== r.person);
  return (
    <View testID="ranking-page" collapsable={false}>
      {view.offlineAt != null ? <Text style={{ ...quiet(), color: color.inkMuted, marginBottom: space.md }}>{offlineLine(view.offlineAt)}</Text> : null}
      {view.failed ? <Again words={FEED_WORDS.ranking.failed} onPress={onTryAgain} testID="ranking-again" /> : null}
      <SegmentedTabs
        tabs={[
          { id: 'workouts' as const, label: BOARD_WORDS.tabWorkouts },
          { id: 'kg' as const, label: kgTabLabel(units) },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'kg' ? <Text style={{ ...quiet(), marginBottom: space.md }}>{BOARD_WORDS.kgNote.replace(/ (\S+)$/, '\u00a0$1')}</Text> : null}
      {list.top.length === 0 && !list.me ? <Text style={quiet()}>{tab === 'kg' ? BOARD_WORDS.kgEmpty : BOARD_WORDS.empty}</Text> : null}
      <View style={{ gap: space.xs }}>
        {list.top.map((x) => (
          <Row key={x.person} row={x} me={x.person === r.person} name={r.people[String(x.person)]?.name ?? ''} branch={r.people[String(x.person)]?.branch ?? null} uri={faceOf(x.person)} value={valueText(tab, x.value, units)} number={valueNumber(tab, x.value, units)} onPress={() => onPerson(x.person)} testID="ranking-row" />
        ))}
      </View>
      {under ? <Text style={{ ...quiet(), fontFamily: type.bodySemi, color: color.ink, marginTop: space.md, paddingHorizontal: space.sm }}>{youLine(under.place, under.value, tab, units)}</Text> : null}
      {!list.me && !view.ownUnknown && list.top.length > 0 ? <Text style={{ ...quiet(), marginTop: space.md }}>{tab === 'kg' ? BOARD_WORDS.kgNotListed : BOARD_WORDS.notListed}</Text> : null}
      {r.count <= 1 && !others ? (
        <View style={{ gap: space.lg, marginTop: space.xl }}>
          <Text accessibilityRole="header" style={{ fontFamily: type.heading, fontSize: type.size.h2, lineHeight: 30, color: color.ink }}>
            {firstAtGym(r.gym)}
          </Text>
          <GhostButton label={FEED_WORDS.state.tell} icon="send" onPress={onTell} testID="ranking-tell" />
        </View>
      ) : (
        <View style={{ gap: space.xs, marginTop: space.xl }}>
          {others ? null : <Text style={{ ...quiet(), marginBottom: space.md }}>{FEED_WORDS.ranking.later}</Text>}
          <Text style={{ ...quiet(), color: color.inkMuted }}>{sharingCount(r.count, r.gym)}</Text>
          <Text style={{ ...quiet(), color: color.inkMuted }}>{FEED_WORDS.ranking.times}</Text>
        </View>
      )}
    </View>
  );
}

function Row({ row, me, name, branch, uri, value, number, onPress, testID }: { row: RankingRow; me: boolean; name: string; branch: string | null; uri: string | null; /** For a screen reader: "27 workouts". */ value: string; /** On the screen: "27". The tab over the list says what it counts, so a name has room at large text. */ number: string; onPress: () => void; testID: string }) {
  const shown = me ? BOARD_WORDS.you : name;
  // "10th" stays on one line at every text size, and all names begin at the same place.
  const placeWidth = Math.ceil(42 * Math.max(1, useWindowDimensions().fontScale));
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${rankText(row.place)}, ${shown}${branch ? `, ${branch}` : ''}, ${value}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 56, paddingHorizontal: space.sm, borderRadius: radius.sm, backgroundColor: me ? color.accentSoft : 'transparent' }}
      testID={testID}
    >
      <Text numberOfLines={1} style={{ width: placeWidth, fontFamily: type.monoBold, fontSize: type.size.body, color: me ? color.accentBright : color.inkMuted }}>{rankText(row.place)}</Text>
      <FeedFace name={name || shown} uri={uri} size={40} />
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={{ fontFamily: me ? type.bodySemi : type.bodyMedium, fontSize: type.size.body, color: color.ink }}>
          {shown}
        </Text>
        {branch ? (
          <Text numberOfLines={1} style={{ fontFamily: type.body, fontSize: type.size.caption, color: color.inkMuted }}>
            {branch}
          </Text>
        ) : null}
      </View>
      <Text style={{ fontFamily: type.monoBold, fontSize: type.size.sub, color: me ? color.accentBright : color.inkSecondary }}>{number}</Text>
    </Pressable>
  );
}

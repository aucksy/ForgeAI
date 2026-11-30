/**
 * Statistics (R3, PLAN §4.1 — Hevy's Statistics page), opened from Profile's Dashboard tile.
 *   Last 7 days (workouts + body map) · Sets per muscle group (range, week/month, pick groups) ·
 *   Muscle distribution (this period vs the one before, then workouts / time / kg lifted / sets) ·
 *   Main exercises · Records · Strength score · Monthly report and Year in review.
 * Every number comes from the existing rules (one volume rule, one record rule, the same set
 * count as the body map); the new maths is engine/statistics.ts.
 */
import { useRouter } from 'expo-router';

import { chartAllowed } from '@/cloud/limitsFlag';
import { explainLimit, monthsOfRange } from '@/cloud/limitsPrompt';
import { rangeForPlan } from '@/cloud/limits';
import { useMemberAccess } from '@/plan/memberPlanStore';
import { useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { BodyMapSection, ReportsCard, SectionSkeleton, StrengthSection } from '@/components/analytics';
import { BalanceCard } from '@/components/analytics/BalanceCard';
import { BarChart } from '@/components/charts';
import { LinkRow, StatHeading, leavePage } from '@/components/stats/parts';
import { Card, Chip, EmptyState, LoadError, Screen, StatTile } from '@/components/ui';
import { getLatestBodyWeight } from '@/db/repos/userRepo';
import { getStrengthPoints } from '@/services/analytics';
import { strengthDrop, strengthDropLine, strengthLine, type StrengthPoint } from '@/tracker/engine/strengthWhy';
import { addDays, tinyDateWithYear, todayISO } from '@/lib/date';
import { fmtInt } from '@/lib/format';
import { fmtVol, fmtW, liftedWords } from '@/lib/units';
import { useLoad } from '@/lib/useLoad';
import { useUnits } from '@/lib/useUnits';
import { chart, color, radius, space, type } from '@/theme/tokens';
import { liftsBeatingBest } from '@/tracker/engine/headline';
import { RECORD_LABEL } from '@/tracker/engine/records';
import { SegmentedControl } from '@/tracker/components/SegmentedControl';
import { changeText, durationText } from '@/tracker/engine/reports';
import {
  STAT_GROUPS,
  STAT_RANGES,
  bucketLabel,
  setsOnceBetween,
  chartFrom,
  comparisonText,
  distribution,
  fullPeriodBefore,
  periodPair,
  setsSeries,
  setsSinceText,
  timesText,
  totalsBetween,
  type StatGroup,
  type StatGrouping,
  type StatRange,
} from '@/tracker/engine/statistics';
import { fmtSets, setsText } from '@/tracker/engine/volume';
import { useOpenPeriod } from '@/tracker/components/useOpenPeriod';
import { barRange, historyRangeText } from '@/tracker/lib/historyRange';
import { monthOf } from '@/tracker/lib/months';
import { getFirstWorkoutDate } from '@/tracker/services/historyFeed';
import { recordValueText } from '@/tracker/services/recordText';
import { getRecordEvents } from '@/tracker/services/recordsService';
import { earlierReports, getMonthCounts, reportIndex } from '@/tracker/services/reportsService';
import { countWorkoutsBetween, getMainExercises, getStatSessions } from '@/tracker/services/statisticsService';
import { getMuscleSetsBetween } from '@/tracker/services/volumeService';
import { BubbleRoom } from '@/components/BubbleRoom';

type DistRange = Exclude<StatRange, 'all'>;
const DIST_RANGES = STAT_RANGES.filter((r) => r.id !== 'all') as { id: DistRange; label: string }[];
const GROUPINGS: { id: StatGrouping; label: string }[] = [
  { id: 'week', label: 'Week' },
  { id: 'month', label: 'Month' },
];
const RECENT_RECORDS = 3;
const workoutsWord = (n: number) => `${fmtInt(n)} ${n === 1 ? 'workout' : 'workouts'}`;

export default function StatisticsScreen() {
  const units = useUnits();
  // R-728 (D-80): when the Strength score is lower than the point before, one line says why.
  const whyLine = (pts: readonly StrengthPoint[]): string | null => {
    const drop = strengthDrop(pts);
    return drop ? strengthDropLine(drop, (kg) => fmtW(kg, units)) || null : null;
  };
  const router = useRouter();
  const openExercise = (id: string) => router.push({ pathname: '/exercise/[id]', params: { id } });
  const openPeriod = useOpenPeriod();

  // The parts that do not follow a range, read each time the page comes into view.
  const top = useLoad(
    async () => {
      const today = todayISO();
      const from7 = addDays(today, -6);
      const [first, week, weekMuscles, main, events, monthCounts, weighIn, points] = await Promise.all([
        getFirstWorkoutDate(),
        countWorkoutsBetween(from7, today),
        getMuscleSetsBetween(from7, today),
        getMainExercises(6),
        getRecordEvents(),
        getMonthCounts(),
        getLatestBodyWeight().catch(() => null),
        getStrengthPoints(addDays(today, -179), today).catch(() => null),
      ]);
      return { today, first, week, weekMuscles, main, events, monthCounts, hasWeight: weighIn != null, points: points ?? [] };
    },
    [],
    { onFocus: true },
  );

  // R-633 (A6): if the plan closes while this screen is open, a longer range falls back to the free part.
  const access = useMemberAccess();
  const [pickedRange, setRange] = useState<StatRange>('3m');
  const range = rangeForPlan(pickedRange, '3m', access);
  // F56 (R-461): on the free part of MettleUp Plus, charts show the last 3 months.
  const pickRange = (r: StatRange): void => {
    void chartAllowed(monthsOfRange(r)).then((ok) => {
      if (ok) setRange(r);
      else void explainLimit('charts', () => router.push('/plus'));
    });
  };
  const [grouping, setGrouping] = useState<StatGrouping>('week');
  const [picked, setPicked] = useState<StatGroup[]>(STAT_GROUPS.map((g) => g.id));
  const [pickedDistRange, setDistRange] = useState<DistRange>('30d');
  const distRange = rangeForPlan(pickedDistRange, '30d', access);
  const pickDistRange = (r: DistRange): void => {
    void chartAllowed(monthsOfRange(r)).then((ok) => {
      if (ok) setDistRange(r);
      else void explainLimit('charts', () => router.push('/plus'));
    });
  };

  const today = top.data?.today ?? todayISO();
  const first = top.data?.first ?? null;
  // The chart starts on a whole week or month (`chartFrom`), so its first bar is never a stub.
  const setsFrom = chartFrom(range, today, first, grouping);
  const pair = periodPair(distRange, today);
  // No arrows against a "period before" the member's log only partly covers.
  const comparable = fullPeriodBefore(pair, first);
  const readFrom = setsFrom < pair.prev.from ? setsFrom : pair.prev.from;

  // One read covers both range sections: again when the earliest day changes, and on each visit.
  const win = useLoad(() => getStatSessions(readFrom, today), [readFrom, today], { onFocus: true });

  const series = useMemo(
    () => (win.data ? setsSeries(win.data, setsFrom, today, grouping, picked) : []),
    [win.data, setsFrom, today, grouping, picked],
  );
  const crossesYear = series.length > 0 && series[0].bucket.slice(0, 4) !== series[series.length - 1].bucket.slice(0, 4);
  const setsTotal = series.reduce((n, p) => n + p.sets, 0);
  const dist = win.data ? distribution(win.data, pair) : [];
  const distMax = Math.max(1, ...dist.map((d) => Math.max(d.cur, comparable ? d.prev : 0)));
  const cur = win.data ? totalsBetween(win.data, pair.cur.from, pair.cur.to) : null;
  const prev = win.data ? totalsBetween(win.data, pair.prev.from, pair.prev.to) : null;

  const togglePick = (g: StatGroup) => {
    setPicked((p) => (p.includes(g) ? (p.length === 1 ? p : p.filter((x) => x !== g)) : STAT_GROUPS.map((x) => x.id).filter((x) => x === g || p.includes(x))));
  };

  const body = (() => {
    if (top.state === 'error') return <LoadError what="your charts" onRetry={top.retry} />;
    const d = top.data;
    if (!d) return [0, 1, 2].map((i) => <SectionSkeleton key={i} index={i} />);
    if (!d.first) {
      return <EmptyState icon="chart" title="No workouts yet" body="Your charts show here once you finish a workout." />;
    }

    const months = [...d.monthCounts.keys()].sort().reverse();
    const idx = reportIndex(months, today);
    const earlier = earlierReports(months, today, idx);
    const workoutsIn = (year: number | null) =>
      year != null ? [...d.monthCounts.entries()].filter(([m]) => m.startsWith(String(year))).reduce((n, [, c]) => n + c, 0) : 0;
    const recent = d.events.slice(0, RECENT_RECORDS);

    return (
      <>
        {/* 1. Last 7 days */}
        <StatHeading title="Last 7 days" sub={workoutsWord(d.week)} />
        <BodyMapSection sets={d.weekMuscles} index={0} onOpenExercise={openExercise} />
        {/* F52 balance check: a muscle trained much less than the rest, and an 8-week swap. */}
        <BalanceCard stamp={d} />

        {/* 2. Sets per muscle group */}
        {/* 12 Oct 2026 design pass: Week · Month is a small switch on the title row, the range a
            segmented control, and the muscle groups (pick several) the only chips — one row that
            scrolls to the card's edges. Three rows of orange chips left "Week · Month" alone. */}
        <StatHeading
          title="Sets per muscle group"
          // C2-3: the headline counts each set once (the bars keep each group's share).
          sub={win.data ? setsSinceText(setsOnceBetween(win.data, setsFrom, today, picked), setsFrom, today) : undefined}
          right={<SegmentedControl compact label="Group by" options={GROUPINGS} value={grouping} onChange={setGrouping} />}
        />
        <Card style={{ gap: space.md }}>
          <SegmentedControl label="Range" options={STAT_RANGES} value={range} onChange={pickRange} />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            accessibilityLabel="Muscle groups"
            style={{ marginHorizontal: -space.lg }}
            contentContainerStyle={{ gap: space.sm, paddingHorizontal: space.lg }}
          >
            {STAT_GROUPS.map((g) => (
              <Chip key={g.id} role="checkbox" label={g.label} selected={picked.includes(g.id)} onPress={() => togglePick(g.id)} />
            ))}
          </ScrollView>
          {win.state === 'error' ? (
            <LoadError what="your sets" onRetry={win.retry} />
          ) : !win.data ? (
            <View style={{ height: 180 }} />
          ) : setsTotal === 0 ? (
            <Text style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkMuted, paddingVertical: space.lg, textAlign: 'center' }}>
              No sets for these muscles in this range.
            </Text>
          ) : (
            <View>
              {/* The summary for a screen reader sits beside the chart (not around it), so the box over a
                  picked bar stays a button of its own (R-404). */}
              <View
                accessible
                accessibilityLabel={`Sets per ${grouping}: ${series
                  .slice(-6)
                  .map((p) => `${bucketLabel(p.bucket, grouping, crossesYear)} ${fmtSets(p.sets)}`)
                  .join(', ')}`}
                style={{ position: 'absolute', left: 0, top: 0, width: 1, height: 1 }}
              />
              <BarChart
                data={series.map((p) => ({ x: bucketLabel(p.bucket, grouping, crossesYear), y: p.sets }))}
                height={180}
                labelEvery={Math.max(1, Math.ceil(series.length / 5))}
                yFormat={(n) => fmtSets(Math.round(n))}
                // This week or month with nothing in it yet (a Monday morning) is not the bar to
                // light up and label: then the chart labels its biggest bar instead.
                highlightLast={series[series.length - 1].sets > 0}
                // R-404 (owner rule, every chart behaves the same): a tapped bar shows its box; the box
                // opens that week's or month's workouts, or the one workout in it. An empty bar opens nothing.
                resetKey={`${range}|${grouping}|${picked.join(',')}`}
                pickedValue={(p) => setsText(p.y)}
                pickedDate={(_p, i) => historyRangeText(barRange(series[i].bucket, grouping), today)}
                openLabel={(p, i) => `See your workouts from ${historyRangeText(barRange(series[i].bucket, grouping), today)}. ${setsText(p.y)}`} // member-words
                onOpenPicked={(_p, i) => {
                  const r = barRange(series[i].bucket, grouping);
                  openPeriod(r.from, r.to);
                }}
              />
            </View>
          )}
        </Card>

        {/* 3. Muscle distribution */}
        <StatHeading title="Muscle distribution" sub="Sets this period against the one before" />
        <Card style={{ gap: space.md }}>
          <SegmentedControl label="Period" options={DIST_RANGES} value={distRange} onChange={pickDistRange} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md }}>
            <Legend tint={chart.series[0]} text="This period" />
            {comparable ? <Legend tint={color.axis} text="Before" /> : null}
          </View>
          {win.data
            ? dist.map((row) => (
                <View key={row.group} accessible accessibilityLabel={`${row.label}: ${fmtSets(row.cur)} sets${comparable ? `, ${fmtSets(row.prev)} before` : ''}`} style={{ gap: 4 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.sm }}>
                    <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.ink }}>{row.label}</Text>
                    <Text style={{ fontFamily: type.mono, fontSize: type.size.sub, color: color.inkSecondary }}>
                      {fmtSets(row.cur)}
                      {comparable ? <Text style={{ color: color.inkMuted }}>{` · ${fmtSets(row.prev)}`}</Text> : null}
                    </Text>
                  </View>
                  <Bar pct={row.cur / distMax} tint={chart.series[0]} />
                  {comparable ? <Bar pct={row.prev / distMax} tint={color.axis} /> : null}
                </View>
              ))
            : null}
        </Card>
        {cur && prev ? (
          // The arrows under each number say "+19": this line says against what.
          <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.sub, color: color.inkMuted, marginTop: space.lg }}>
            {comparisonText(distRange, comparable)}
          </Text>
        ) : null}
        {cur && prev ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md, marginTop: space.sm }}>
            <Tile label="Workouts" value={fmtInt(cur.workouts)} delta={comparable ? changeText(cur.workouts, prev.workouts, 'count') : null} />
            <Tile label="Time" value={durationText(cur.durationSec)} delta={comparable ? changeText(cur.durationSec, prev.durationSec, 'pct') : null} />
            <Tile label={liftedWords(units, true)} value={fmtVol(cur.volumeKg, units)} delta={comparable ? changeText(cur.volumeKg, prev.volumeKg, 'pct') : null} />
            <Tile label="Sets" value={fmtInt(cur.sets)} delta={comparable ? changeText(cur.sets, prev.sets, 'count') : null} />
          </View>
        ) : null}

        {/* 4. Main exercises */}
        <StatHeading title="Main exercises" />
        <View style={{ gap: space.sm }}>
          {d.main.map((m) => (
            <LinkRow key={m.exerciseId} title={m.name} sub={`Last: ${tinyDateWithYear(m.lastISO, today)}`} value={timesText(m.times)} onPress={() => openExercise(m.exerciseId)} />
          ))}
        </View>

        {/* 5. Records */}
        <StatHeading
          title="Records"
          sub={d.events.length > 0 ? `${fmtInt(d.events.length)} in all` : undefined}
          action={d.events.length > 0 ? { label: 'See all', spoken: 'See all records', onPress: () => router.push('/records') } : undefined}
        />
        {recent.length === 0 ? (
          <Text style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkMuted }}>Beat a previous best and it shows here.</Text>
        ) : (
          <View style={{ gap: space.sm }}>
            {recent.map((r) => (
              <LinkRow
                key={`${r.exerciseId}-${r.kind}-${r.dateISO}-${r.startedAt ?? 0}`}
                title={r.exerciseName}
                sub={`${RECORD_LABEL[r.kind]} · ${tinyDateWithYear(r.dateISO, today)}`}
                value={recordValueText(r, r.info)}
                onPress={() => openExercise(r.exerciseId)}
              />
            ))}
          </View>
        )}

        {/* 6. Strength score (ours) */}
        <View style={{ marginTop: space.xl }}>
          <StrengthSection data={strengthLine(d.points)} why={whyLine(d.points)} hasBodyWeight={d.hasWeight} onAddWeight={() => router.push({ pathname: '/measures', params: { kind: 'bodyweight' } })} index={0} />
        </View>

        {/* 7. Monthly report and Year in review */}
        {idx.month || idx.year != null ? (
          <>
            <StatHeading title="Reports" />
            <ReportsCard
              month={idx.month}
              monthRunning={idx.month === monthOf(today)}
              monthWorkouts={idx.month ? d.monthCounts.get(idx.month) ?? 0 : 0}
              monthRecords={idx.month ? liftsBeatingBest(d.events.filter((e) => monthOf(e.dateISO) === idx.month)) : 0}
              year={idx.year}
              yearRunning={idx.year === Number(today.slice(0, 4))}
              yearWorkouts={workoutsIn(idx.year)}
              lastYear={idx.lastYear}
              lastYearWorkouts={workoutsIn(idx.lastYear)}
              earlier={earlier}
              index={0}
              onOpen={(period) => router.push({ pathname: '/report/[period]', params: { period } })}
            />
          </>
        ) : null}
      </>
    );
  })();

  return (
    <Screen title="Charts" onBack={() => leavePage(router, '/profile')}>
      <View style={{ paddingBottom: space.xxl }}>{body}</View>
      <BubbleRoom />
    </Screen>
  );
}

function Legend({ tint, text }: { tint: string; text: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: tint }} />
      <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.caption, color: color.inkMuted }}>{text}</Text>
    </View>
  );
}

function Bar({ pct, tint }: { pct: number; tint: string }) {
  return (
    <View style={{ height: 8, borderRadius: radius.pill, backgroundColor: color.surfaceSunken, overflow: 'hidden' }}>
      <View style={{ width: `${Math.max(0, Math.min(1, pct)) * 100}%`, height: 8, borderRadius: radius.pill, backgroundColor: tint }} />
    </View>
  );
}

function Tile({ label, value, delta }: { label: string; value: string; delta: { value: string; good: boolean } | null }) {
  return (
    <View style={{ flexGrow: 1, flexBasis: '45%', minWidth: 150 }}>
      <StatTile label={label} value={value} delta={delta ?? undefined} />
    </View>
  );
}

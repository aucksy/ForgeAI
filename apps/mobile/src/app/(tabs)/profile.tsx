/**
 * Profile tab — Hevy's Profile page (redesign R2, PLAN §3), top to bottom:
 *  1. the member's name as the title; pencil (Edit profile), share (this month's picture) and
 *     gear (Settings) top right;
 *  2. photo (or the first letter), full name, and Workouts · Weeks in a row · Records;
 *  3. bio and link, when set;
 *  4. the history chart — the range's total, Last 3 months / Last 12 months / All time, tap a point,
 *     then its box opens that week's or month's workouts (one workout: that workout), Duration ·
 *     Kg lifted · Reps (Kg lifted the first time, then the last choice);
 *  5. F199 (owner R-403, 8 Nov 2026: the Progress tab moved in here): under the chart, the Today line
 *     (today's Up next and what to beat, following the chip: Kg lifted, Duration; none on Reps), then
 *     "Your progress": Charts, Exercises, Records, Body and the Reports rows, as the Progress tab had
 *     them. A member who had the Progress tab sees "Progress is now on your Profile" once, above the chart;
 *  6. Calendar;
 *  7. the Workouts feed, newest first, 30 at a time, a month heading ("December 2026", "3 workouts") between months.
 *
 * Audit Phase 8 (years of data): coming back with nothing saved since (and the same day) reads
 * nothing; the chart keeps each range it read until the data changes.
 */
import { rangeNeedsRead, usePlanRange } from '@/plan/usePlanRange';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Linking, Pressable, Text, View } from 'react-native';

import { BackupReminderCard } from '@/components/BackupReminderCard';
import { GymBrandMark } from '@/components/GymBrandMark';
import { NewDot } from '@/components/NewDot';
import { LinkRow } from '@/components/stats/parts';
import { Card, GhostButton, Icon, LoadError, Screen, Skeleton, type IconName } from '@/components/ui';
import { InlineError } from '@/components/ui/InlineError';
import { OnePicture } from '@/components/ui/OnePicture';
import { quietSince, writeQueueMark } from '@/db/writeQueue';
import { todayISO } from '@/lib/date';
import { fmtInt } from '@/lib/format';
import { navigateOnce } from '@/lib/guardedAction';
import { tap } from '@/lib/haptics';
import { dismissHint, hintDue, HINT_TEXT } from '@/lib/layoutHints';
import { useLitSpots } from '@/lib/newDotsStore';
import { afterFirstView, useOnePicture } from '@/lib/useOnePicture';
import { readWithRetry } from '@/lib/retryRead';
import { reportCaught } from '@/lib/reportCaught';
import { tell } from '@/lib/tell';
import { useRereadWhenFailed } from '@/lib/useRereadWhenFailed';
import { useUnits } from '@/lib/useUnits';
import { color, radius, space, type } from '@/theme/tokens';

import { ShareSheet } from '@/tracker/components/ShareSheet';
import { Glyph, type GlyphName } from '@/tracker/components/TrackerGlyph';
import { Avatar } from '@/tracker/components/profile/Avatar';
import { BadgeShelfRow } from '@/tracker/components/profile/BadgeShelf';
import { FeedCard } from '@/tracker/components/profile/FeedCard';
import { FeedMenu, type FeedMenuRequest } from '@/tracker/components/profile/FeedMenu';
import { HistoryChartCard } from '@/tracker/components/profile/HistoryChartCard';
import { TodayGoalLine } from '@/tracker/components/progress/TodayGoalCard';
import { linkLabel } from '@/tracker/db/profileExtras';
import { liftsBeatingBest } from '@/tracker/engine/headline';
import { DEFAULT_METRIC, type ChartBar, type ChartRange } from '@/tracker/engine/historyChart';
import { monthOf } from '@/tracker/lib/months';
import { reportRows } from '@/tracker/lib/progressTab';
import { todayModeFor, type TodayGoal } from '@/tracker/lib/todayGoal';
import { feedMonthHeading, feedRows, type FeedRow } from '@/tracker/services/feedCard';
import { getMonthCounts, historyStamp, type HistoryCursor } from '@/tracker/services/historyFeed';
import {
  getFeedPage,
  getFeedUpTo,
  getHistoryChart,
  getProfileHeader,
  type FeedItem,
  type FeedThumb,
  type ProfileHeader,
} from '@/tracker/services/profileService';
import { getMonthReport, getTrainedMonths } from '@/tracker/services/reportsService';
import { getTodayGoal } from '@/tracker/services/todayGoalService';
import type { Scene } from '@/tracker/share/scene';
import { monthShareScene } from '@/tracker/share/reportCard';
import { useTrackerPrefs } from '@/tracker/store/trackerPrefsStore';
import { useBubbleRoom } from '@/components/BubbleRoom';

type Row = FeedRow<{ id: string; dateISO: string; feed: FeedItem }>;

const NO_PHOTOS: readonly string[] = [];
/** The usual height of the goal line (two lines of words): its place while it reads. */
const GOAL_PLACE = 56;

function HeaderButton({ glyph, icon, label, onPress }: { glyph?: GlyphName; icon?: 'settings'; label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({ width: 48, height: 48, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
      testID="profile-button"
    >
      {glyph ? <Glyph name={glyph} size={24} color={color.ink} /> : <Icon name={icon ?? 'settings'} size={24} color={color.ink} />}
    </Pressable>
  );
}

/**
 * F198: the Settings button, with a small dot while a new feature waits behind it. The dot sits beside the
 * button, not inside it: the button keeps its spoken name "Settings", and the dot says "New" on its own.
 */
function SettingsButton({ onPress }: { onPress: () => void }) {
  const dot = useLitSpots().has('gear');
  return (
    <View>
      <HeaderButton icon="settings" label="Settings" onPress={onPress} />
      {dot ? <NewDot spot="gear" style={{ position: 'absolute', top: 9, right: 9 }} /> : null}
    </View>
  );
}

/** A "Your progress" row's round icon (as the Progress tab drew it). Read when drawn: gym branding repaints the tokens. */
function RowIcon({ icon }: { icon: IconName }) {
  return (
    <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: color.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={icon} size={18} color={color.accent} />
    </View>
  );
}

/**
 * F199: one "Your progress" row. The wrapper carries a test id (progress-row-Charts, ...): the header's
 * "Records" number has the same word, so a phone test finds the row by its id.
 */
function ProgressRow({ id, title, sub, icon, onPress }: { id: string; title: string; sub: string; icon: IconName; onPress: () => void }) {
  return (
    <View testID={`progress-row-${id}`} collapsable={false}>
      <LinkRow title={title} sub={sub} leading={<RowIcon icon={icon} />} onPress={onPress} />
    </View>
  );
}

/**
 * One of the three numbers beside the photo (Hevy's Workouts · Followers · Following row). The
 * three always share ONE row in equal columns: at a large phone font size the label and number
 * shrink to fit instead of wrapping, so "Records" can never drop alone onto a second row
 * (owner's phone, 12 Oct 2026).
 */
function Stat({ label, value, unit, spoken }: { label: string; value: string; unit?: string; spoken?: string }) {
  return (
    <View accessible accessibilityLabel={spoken ?? `${label}: ${value}`} style={{ flex: 1, minWidth: 0 }}>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} style={{ fontFamily: type.bodyMedium, fontSize: type.size.caption, color: color.inkMuted }}>
        {label}
      </Text>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} style={{ fontFamily: type.monoBold, fontSize: type.size.h3, color: color.ink }}>
        {value}
        {unit ? <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.caption, color: color.inkMuted }}>{` ${unit}`}</Text> : null}
      </Text>
    </View>
  );
}

/**
 * R-954 (F355, owner 8 Dec 2026: "why is this line there? ... what is the meaning of this line here?"): each month of
 * the workout list gets a real heading, the way Calendar heads its months: "December 2026" in the heading font, then
 * "3 workouts" on its own muted line, no rule under it. One heading for a screen reader. Both lines stay on one line
 * at the largest text (they shrink a little first).
 */
function MonthHeading({ ym, count }: { ym: string; count: number }) {
  const h = feedMonthHeading(ym, count);
  return (
    // h2, one step above each workout's own title (h3): fresh-eyes review of R-954 found the month and "Push 1"
    // the same size, so the month read as one more title. More room above than below ties it to the workouts under it.
    <View accessible accessibilityRole="header" accessibilityLabel={h.label} style={{ paddingTop: space.xxl, paddingBottom: space.xs }}>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ fontFamily: type.heading, fontSize: type.size.h2, color: color.ink }}>
        {h.title}
      </Text>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ fontFamily: type.bodyMedium, fontSize: type.size.sub, color: color.inkMuted, marginTop: 2 }}>
        {h.count}
      </Text>
    </View>
  );
}

/** R-1287: the grey shapes of the page: the photo and the numbers, the chart, the first rows. */
function ProfileGrey() {
  return (
    <View style={{ gap: space.xl }} testID="profile-wait">
      <View style={{ flexDirection: 'row', gap: space.lg, alignItems: 'center' }}>
        <Skeleton width={76} height={76} radius={38} />
        <View style={{ flex: 1, gap: space.sm }}>
          <Skeleton width="60%" height={18} radius={radius.sm} />
          <Skeleton width="100%" height={36} radius={radius.sm} />
        </View>
      </View>
      <Skeleton width="100%" height={260} radius={radius.lg} />
      {[0, 1, 2].map((i) => (
        <Skeleton key={i} width="100%" height={76} radius={radius.lg} />
      ))}
    </View>
  );
}

export default function ProfileScreen() {
  const bubbleRoom = useBubbleRoom(); // R-704 escape: the last row scrolls clear of the round Help button
  const router = useRouter();
  const units = useUnits();
  // R-132: 'sets' was an old Progress tab mode; Profile has no chip for it (a restored pref could hold it).
  const savedMetric = useTrackerPrefs((s) => s.chartMetric);
  const metric = savedMetric === 'sets' ? DEFAULT_METRIC : savedMetric;
  // R-769 (C-81): one plan check for the range drawn and every tap. A Basic member's chart never draws past 3 months
  // (the remembered choice comes back with Plus); a tap on a longer range asks about Plus. A tap that goes through
  // only saves the pick; the effect below reads its bars.
  const setRange = useTrackerPrefs((s) => s.setChartRange);
  const { range, pick: pickRange } = usePlanRange(useTrackerPrefs((s) => s.chartRange), 'weeks', setRange);
  const setMetric = useTrackerPrefs((s) => s.setChartMetric);
  const today = todayISO();

  // R-1287: the workouts, the months and the badges are read after the first view stands (film run 52173990307: read at
  // the same time, they made it 0.6 seconds later).
  const [below] = useState(afterFirstView);
  const [header, setHeader] = useState<ProfileHeader | null>(null);
  const [headerFailed, setHeaderFailed] = useState(false);
  // The bars and the range they were read for: a new range shows no old bars under its name.
  const [chart, setChart] = useState<{ range: ChartRange; bars: ChartBar[] } | null>(null);
  const bars = chart && chart.range === range ? chart.bars : null;
  const [chartLoading, setChartLoading] = useState(true);
  const [chartFailed, setChartFailed] = useState(false);
  const [items, setItems] = useState<FeedItem[]>([]);
  const [thumbs, setThumbs] = useState<Map<string, FeedThumb>>(new Map());
  // 15 Oct 2026: each workout's photo paths, for the small strip on its card.
  const [photos, setPhotos] = useState<Map<string, string[]>>(new Map());
  const [next, setNext] = useState<HistoryCursor | null>(null);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [feedStatus, setFeedStatus] = useState<'loading' | 'error' | 'ready'>('loading');
  const [more, setMore] = useState<'idle' | 'loading' | 'error'>('idle');
  const [menu, setMenu] = useState<FeedMenuRequest | null>(null);
  const [monthScene, setMonthScene] = useState<{ scene: Scene; month: string } | null>(null);
  const [sharingMonth, setSharingMonth] = useState(false);

  // What the screen shows was read at this stamp (`historyStamp`); the chart keeps each range.
  const shownAt = useRef<string | null>(null);
  const chartCache = useRef(new Map<string, ChartBar[]>());
  const gen = useRef(0);
  const loaded = useRef(0);
  loaded.current = items.length;
  const rangeRef = useRef(range);
  rangeRef.current = range;
  // The range the chart last asked bars for (R-769: null until the first load).
  const lastRead = useRef<ChartRange | null>(null);

  const loadChart = useCallback(async (r: ChartRange, stamp: string | null) => {
    lastRead.current = r;
    const key = stamp == null ? null : `${stamp}|${r}`;
    const kept = key ? chartCache.current.get(key) : undefined;
    if (kept) {
      setChart({ range: r, bars: kept });
      setChartFailed(false);
      setChartLoading(false);
      return;
    }
    if (rangeRef.current === r) setChartLoading(true); // R-769 (G5): a dropped read never leaves a spinner
    try {
      // Phone test run 38144864717: a read that fails for a moment is tried again first.
      const b = await readWithRetry(() => getHistoryChart(r), { wanted: () => rangeRef.current === r });
      if (rangeRef.current !== r) return;
      if (key) chartCache.current.set(key, b);
      setChart({ range: r, bars: b });
      setChartFailed(false);
    } catch (e) {
      reportCaught('profile-tab/chart-read', e);
      if (rangeRef.current === r) setChartFailed(true);
    } finally {
      if (rangeRef.current === r) setChartLoading(false);
    }
  }, []);

  const loadAll = useCallback(
    async (stamp: string | null) => {
      const mine = ++gen.current;
      const mark = writeQueueMark();
      shownAt.current = null;
      if (stamp == null || !chartCache.current.has(`${stamp}|${rangeRef.current}`)) chartCache.current.clear();
      let ok = true;
      const retry = { wanted: () => mine === gen.current };
      await Promise.all([
        readWithRetry(getProfileHeader, retry)
          .then((h) => {
            if (mine !== gen.current) return;
            setHeader(h);
            setHeaderFailed(false);
          })
          .catch((e) => {
            reportCaught('profile-tab/header-read', e);
            ok = false;
            if (mine === gen.current) setHeaderFailed(true);
          }),
        loadChart(rangeRef.current, stamp),
        below.ready
          .then(() => readWithRetry(() => Promise.all([getFeedUpTo(loaded.current), getMonthCounts(null)]), retry))
          .then(([page, c]) => {
            if (mine !== gen.current) return;
            setItems(page.items);
            setThumbs(page.thumbs);
            setPhotos(page.photos);
            setNext(page.next);
            setCounts(c);
            setMore('idle');
            setFeedStatus('ready');
          })
          .catch((e) => {
            reportCaught('profile-tab/feed-read', e);
            ok = false;
            if (mine === gen.current) setFeedStatus((s) => (s === 'ready' ? s : 'error'));
          }),
      ]);
      // A failed part, or a save while reading, is read again on the next visit.
      if (mine === gen.current && ok && quietSince(mark)) shownAt.current = stamp;
    },
    [loadChart, below],
  );

  useFocusEffect(
    useCallback(() => {
      void (async () => {
        const stamp = await historyStamp().catch((e) => {
          reportCaught('profile-tab/history-stamp', e);
          return null;
        });
        if (stamp != null && shownAt.current === stamp) {
          // Review fix: the workouts did not change, but Edit profile may have (name, photo, bio,
          // link are not workouts): the header is one small read, so it is read on every visit.
          void getProfileHeader()
            .then((h) => setHeader(h))
            .catch(() => undefined); // quiet: a background refresh of a header already on screen; the next visit reads it again
          return;
        }
        await loadAll(stamp);
      })();
    }, [loadAll]),
  );

  // A part still failed after its retries: read again when the app is back in front or after
  // the next save (not only on a tap on Try again).
  useRereadWhenFailed(headerFailed || chartFailed || feedStatus === 'error', () => void loadAll(null));

  // R-769 (G2 A1): read the bars whenever the drawn range changes: a tap, or the plan answer changing while Profile
  // is open (the free month ends, a gym answer arrives). Before, a plan change dropped the old bars and read nothing,
  // so the card said "No workouts yet" until the next save. The first load (above) reads the opening range.
  useEffect(() => {
    if (!rangeNeedsRead(lastRead.current, range)) return;
    // Marked at once, so a quick second tap back is read too (G5); a read the member has moved on from is dropped.
    lastRead.current = range;
    void historyStamp()
      .catch((e) => {
        reportCaught('profile-tab/history-stamp', e);
        return null;
      })
      .then((stamp) => (rangeRef.current === range ? loadChart(range, stamp) : undefined));
  }, [range, loadChart]);

  const loadMore = useCallback(async (): Promise<void> => {
    if (!next || more === 'loading') return;
    const mine = gen.current;
    setMore('loading');
    try {
      const page = await getFeedPage(next);
      if (mine !== gen.current) return;
      setItems((prev) => {
        const seen = new Set(prev.map((x) => x.item.id));
        return [...prev, ...page.items.filter((x) => !seen.has(x.item.id))];
      });
      setThumbs((prev) => new Map([...prev, ...page.thumbs]));
      setPhotos((prev) => new Map([...prev, ...page.photos]));
      setNext(page.next);
      setMore('idle');
    } catch (e) {
      reportCaught('profile-tab/feed-more', e);
      if (mine === gen.current) setMore('error');
    }
  }, [next, more]);

  const rows: Row[] = useMemo(
    () => feedRows(items.map((f) => ({ id: f.item.id, dateISO: f.item.dateISO, feed: f })), counts),
    [items, counts],
  );

  // F199 (owner R-403, 8 Nov 2026): once, for a member who had the Progress tab, where it went. (Release
  // A's "Your charts are now in the Progress tab" is retired: that tab is gone.)
  const [progressHint, setProgressHint] = useState(false);
  // F199: the old Progress tab's parts: today's goal and the months with a report. Read on every visit:
  // a finished workout moves Up next on and changes "last time".
  const [goal, setGoal] = useState<TodayGoal | null>(null);
  const [months, setMonths] = useState<readonly string[] | null>(null);
  // R-1287: the page opens as one picture: these parts have their first answer (shown, empty or failed). The goal,
  // the workouts, the months and the badges stand below the chart: they come into their places later and the page does
  // not wait.
  const [goalKnown, setGoalKnown] = useState(false);
  const [hintKnown, setHintKnown] = useState(false);
  const [backupKnown, setBackupKnown] = useState(false);
  const onBackupKnown = useCallback(() => setBackupKnown(true), []);
  useFocusEffect(
    useCallback(() => {
      let live = true;
      void hintDue('progressInProfile').then((due) => {
        if (!live) return;
        setProgressHint(due);
        setHintKnown(true);
      });
      // The goal reads the next workout's targets, the slowest read of this page, and it stands under the chart.
      below.ready
        .then(getTodayGoal)
        .then((g) => {
          if (live) setGoal(g);
        })
        .catch((e: unknown) => console.warn('[profile] today goal could not be read', e))
        .finally(() => {
          if (live) setGoalKnown(true);
        });
      below.ready
        .then(getTrainedMonths)
        .then((m) => {
          if (live) setMonths(m);
        })
        .catch((e: unknown) => {
          console.warn('[profile] months could not be read', e);
          if (live) setMonths((m) => m ?? []);
        });
      return () => {
        live = false;
      };
    }, [below]),
  );
  const closeHint = (): void => {
    setProgressHint(false);
    dismissHint('progressInProfile').catch((e: unknown) => console.warn('[profile] could not save the hint', e));
  };
  // One page per tap, however fast the taps.
  const rowBusy = useRef(false);
  const open = (href: Href): void => {
    navigateOnce(rowBusy, () => router.push(href));
  };
  const todayMode = todayModeFor(metric);
  const reports = months ? reportRows(months, today) : [];

  const shareBusy = useRef(false);
  const onShareMonth = (): void => {
    if (shareBusy.current) return;
    shareBusy.current = true;
    const month = monthOf(todayISO());
    getMonthReport(month)
      .then(({ report, records }) => {
        setMonthScene({ scene: monthShareScene(report, liftsBeatingBest(records)), month });
        setSharingMonth(true);
      })
      .catch((e) => {
        reportCaught('profile-tab/month-share', e);
        void tell('Could not make the picture', 'Something went wrong. Please try again.');
      })
      .finally(() => {
        shareBusy.current = false;
      });
  };

  const openWorkout = useCallback((id: string) => router.push({ pathname: '/session/[id]', params: { id } }), [router]);
  const onMore = useCallback((id: string) => setMenu({ id, mode: 'menu' }), []);
  const onShare = useCallback((id: string) => setMenu({ id, mode: 'share' }), []);

  const name = header?.name?.trim() || 'Profile';
  const photo = header?.photoUri ?? null;

  const top = (
    <View style={{ gap: space.xl, paddingBottom: space.md }}>
      {/* Gym branding: the member's gym, small, under the title (branded gyms only). */}
      <GymBrandMark />
      {header ? (
        <View style={{ gap: space.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.lg }}>
            <Avatar uri={photo} name={name} size={76} />
            <View style={{ flex: 1, minWidth: 0, gap: space.sm }}>
              <Text numberOfLines={1} style={{ fontFamily: type.heading, fontSize: type.size.h3, color: color.ink }}>{name}</Text>
              <View style={{ flexDirection: 'row', gap: space.sm }}>
                <Stat label="Workouts" value={fmtInt(header.workouts)} />
                <Stat label="Streak" value={fmtInt(header.weeksInARow)} unit={header.weeksInARow === 1 ? 'week' : 'weeks'} spoken={`Weeks in a row: ${fmtInt(header.weeksInARow)}`} />
                <Stat label="Records" value={fmtInt(header.records)} />
              </View>
            </View>
          </View>
          {header.bio ? <Text style={{ fontFamily: type.body, fontSize: type.size.body, lineHeight: 21, color: color.ink }}>{header.bio}</Text> : null}
          {header.link ? (
            <Pressable
              onPress={() => {
                const link = header.link as string;
                Linking.openURL(link).catch((e) => {
                  reportCaught('profile-tab/open-link', e);
                  void tell('Couldn’t open the link', 'Check it in Edit profile.');
                });
              }}
              accessibilityRole="link"
              accessibilityLabel={`Open ${linkLabel(header.link)}`}
              style={{ minHeight: 44, justifyContent: 'center' }}
              testID="profile-open"
            >
              <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.body, color: color.accent }}>{linkLabel(header.link)}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : headerFailed ? (
        <LoadError compact what="your profile" onRetry={() => void loadAll(null)} />
      ) : (
        <View style={{ flexDirection: 'row', gap: space.lg, alignItems: 'center' }}>
          <Skeleton width={76} height={76} radius={38} />
          <View style={{ flex: 1, gap: space.sm }}>
            <Skeleton width="60%" height={18} radius={radius.sm} />
            <Skeleton width="100%" height={36} radius={radius.sm} />
          </View>
        </View>
      )}

      {/* R-917: "Back up your workouts", after the first saved workout while not signed in (never under 18). */}
      <BackupReminderCard onKnown={onBackupKnown} />

      {progressHint ? (
        <Card style={{ gap: space.sm }}>
          <Text accessibilityLiveRegion="polite" style={{ fontFamily: type.bodyMedium, fontSize: type.size.sub, lineHeight: 20, color: color.inkSecondary }}>
            {HINT_TEXT.progressInProfile}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space.xl }}>
            <Pressable
              onPress={closeHint}
              accessibilityRole="button"
              accessibilityLabel="Got it. Hide this note"
              style={{ minHeight: 48, minWidth: 48, justifyContent: 'center' }}
              testID="profile-got-it-hide-this-note"
            >
              <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.inkSecondary }}>Got it</Text>
            </Pressable>
          </View>
        </Card>
      ) : null}

      <HistoryChartCard
        bars={bars}
        metric={metric}
        range={range}
        units={units}
        today={today}
        loading={chartLoading}
        failed={chartFailed}
        workoutsEver={header ? header.workouts : null}
        onMetric={setMetric}
        onRange={pickRange}
        onRetry={() => void historyStamp().catch((e) => { reportCaught('profile-tab/history-stamp', e); return null; }).then((stamp) => loadChart(rangeRef.current, stamp))}
      />

      {/* F199: today's goal, in the chip's mode (none on Reps), then what the Progress tab held. */}
      {goal && todayMode ? <TodayGoalLine goal={goal} mode={todayMode} units={units} onOpen={() => open('/(tabs)/workout')} /> : null}
      {!goalKnown && todayMode && header && header.workouts > 0 ? <Skeleton width="100%" height={GOAL_PLACE} radius={radius.md} /> : null}

      <View style={{ gap: space.sm }}>
        <Text
          accessibilityRole="header"
          style={{ fontFamily: type.bodySemi, fontSize: type.size.caption, color: color.inkMuted, letterSpacing: 1.1, textTransform: 'uppercase' }}
        >
          Your progress
        </Text>
        <ProgressRow id="Charts" title="Charts" sub="Your last 7 days, sets for each muscle and your main lifts" icon="chart" onPress={() => open('/stats')} />
        <ProgressRow id="Exercises" title="Exercises" sub="Every exercise, with its history and how to do it" icon="dumbbell" onPress={() => open('/exercises')} />
        <ProgressRow id="Records" title="Records" sub="Your best weights and reps" icon="trophy" onPress={() => open('/records')} />
        <ProgressRow id="Body" title="Body" sub="Body weight, measurements and progress photos" icon="scale" onPress={() => open('/measures')} />
        {reports.map((r) => (
          <ProgressRow
            key={r.period}
            id={`report-${r.period}`}
            title={r.title}
            sub={r.sub}
            icon="calendar"
            onPress={() => open({ pathname: '/report/[period]', params: { period: r.period } })}
          />
        ))}
        {months && reports.length === 0 ? (
          <Text style={{ fontFamily: type.body, fontSize: type.size.sub, lineHeight: 20, color: color.inkMuted }}>
            Your monthly report and year in review show here after your first workout.
          </Text>
        ) : null}
      </View>

      {/* Release A, A6: the Profile keeps Calendar (your past workouts by day, streak, rest days and
          "Log a past workout"). */}
      <Pressable
        onPress={() => {
          tap();
          router.push('/calendar');
        }}
        accessibilityRole="button"
        accessibilityLabel="Calendar"
        style={({ pressed }) => ({
          minHeight: 56,
          flexDirection: 'row',
          alignItems: 'center',
          gap: space.md,
          paddingHorizontal: space.lg,
          paddingVertical: space.md,
          borderRadius: radius.md,
          backgroundColor: pressed ? color.surfaceRaised : color.surface,
          borderWidth: 1,
          borderColor: color.border,
        })}
        testID="profile-calendar"
      >
        <Icon name="calendar" size={22} color={color.ink} />
        <Text numberOfLines={1} style={{ flex: 1, fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink }}>
          Calendar
        </Text>
        <Icon name="chevron-right" size={18} color={color.inkMuted} />
      </Pressable>

      {/* F58: the badge shelf (opens /badges). */}
      <BadgeShelfRow after={below.ready} />

      {/* 12 Oct 2026: no "Workouts" heading over the feed — the first month heading ("October 2026",
          "12 workouts" under it, R-954) already heads it, and the two stacked with a gap. */}
      {feedStatus === 'loading' && items.length === 0 ? (
        <View style={{ gap: space.md }}>
          {[0, 1].map((i) => (
            <Skeleton key={i} width="100%" height={160} radius={radius.lg} />
          ))}
        </View>
      ) : feedStatus === 'error' && items.length === 0 ? (
        <LoadError compact what="your workouts" onRetry={() => void loadAll(null)} />
      ) : feedStatus === 'ready' && items.length === 0 ? (
        <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.sub, color: color.inkMuted }}>
          No workouts yet. Each one you finish shows here.
        </Text>
      ) : null}
    </View>
  );

  const renderRow = useCallback(
    ({ item }: { item: Row }) =>
      item.kind === 'month' ? (
        <MonthHeading ym={item.ym} count={item.count} />
      ) : (
        <FeedCard
          feed={item.item.feed}
          thumbs={thumbs}
          photos={photos.get(item.item.feed.item.id) ?? NO_PHOTOS}
          name={name}
          photoUri={photo}
          units={units}
          onOpen={openWorkout}
          onMore={onMore}
          onShare={onShare}
        />
      ),
    [thumbs, photos, name, photo, units, openWorkout, onMore, onShare],
  );

  const footer =
    more === 'loading' ? (
      <View style={{ paddingVertical: space.lg }}>
        <ActivityIndicator color={color.accent} />
      </View>
    ) : more === 'error' ? (
      <View style={{ paddingVertical: space.lg, gap: space.sm }}>
        <InlineError message="Couldn't load older workouts." />
        <GhostButton label="Try again" onPress={() => void loadMore()} />
      </View>
    ) : null;

  const phase = useOnePicture([
    header != null || headerFailed,
    bars != null || chartFailed,
    hintKnown,
    backupKnown,
  ]);
  useEffect(() => {
    if (phase === 'shown') below.open();
  }, [phase, below]);

  return (
    <Screen
      // The tab's own name, short enough never to wrap; the member's name shows once, beside the
      // photo (it showed twice, and a long name broke the title onto two lines and left the
      // three buttons floating — owner's phone, 12 Oct 2026).
      title="Profile"
      scroll={false}
      right={
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <HeaderButton glyph="pencil" label="Edit profile" onPress={() => router.push('/edit-profile')} />
          <HeaderButton glyph="share" label="Share this month as a picture" onPress={onShareMonth} />
          <SettingsButton onPress={() => router.push('/settings')} />
        </View>
      }
    >
      <OnePicture phase={phase} grey={<ProfileGrey />}>
      <FlatList
        data={rows}
        keyExtractor={(r) => r.key}
        renderItem={renderRow}
        ListHeaderComponent={top}
        ListFooterComponent={footer}
        onEndReached={() => void loadMore()}
        onEndReachedThreshold={0.6}
        showsVerticalScrollIndicator={false}
        initialNumToRender={6}
        windowSize={7}
        contentContainerStyle={{ paddingBottom: space.xxl + bubbleRoom }}
      />
      </OnePicture>
      <FeedMenu
        request={menu}
        onClose={() => setMenu(null)}
        onDeleted={() => void historyStamp().catch((e) => { reportCaught('profile-tab/history-stamp', e); return null; }).then((stamp) => loadAll(stamp))}
      />
      {monthScene ? (
        <ShareSheet
          visible={sharingMonth}
          scene={monthScene.scene}
          fileName={`mettleup-month-${monthScene.month}`}
          onClose={() => setSharingMonth(false)}
        />
      ) : null}
    </Screen>
  );
}

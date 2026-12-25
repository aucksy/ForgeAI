/**
 * The Gym tab's "How busy the gym is" card (R-163). "Quiet right now", "About 15 people checked in
 * during the last 90 minutes" (only when 5 or more), then the usual busy level per hour for today (chips
 * for the other days), "Quietest later today: 2 pm to 4 pm", and where the numbers come from.
 *
 * Hidden until the gym's server answers with enough check-ins (0039 not live, or a gym with few timed
 * check-ins: no card, no error). Drawn only for a joined gym (the Gym tab's GymShop). The gym's own
 * hours, when set, win for "now" (holidays too). The sums and words: gymBusy.ts (tested).
 * R-763: a card left open never shows a level past FRESH.busyNow: each minute it asks again (at most every
 * 5 minutes) and hides when no fresh answer comes.
 */
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { Card, Chip } from '@/components/ui';
import { CHIP_TOUCH_SLOP } from '@/components/ui/Chip';
import { FRESH, isFresh } from '@/lib/freshness';
import { color, radius, space, type } from '@/theme/tokens';
import type { DayKey, GymHours } from '@forgeai/theme';

import { useNowTick } from './GymHoursRow';
import {
  aboutLine,
  barSpoken,
  closedAllToday,
  dayChipLabel,
  daysFromToday,
  hourSpan,
  hourWords,
  indiaDayHour,
  levelLine,
  levelNow,
  quietestLine,
  sourceLine,
  type GymBusy,
} from './gymBusy';
import { afterAskAgain, gymBusyAskAgain, lastGymBusy, peekGymBusy, readGymBusy, type BusyRead } from './gymBusySync';
import type { GymLink } from './types';
import { useGateHeld, useGymLook, useReportReady } from './gymSectionReady';

const BAR_MAX = 44;

export function GymBusyCard({ link, hours, refreshKey }: { link: GymLink; hours: GymHours | null; refreshKey: number }) {
  const [crowd, setCrowd] = useState<GymBusy | null>(() => peekGymBusy(link));
  const [picked, setPicked] = useState<DayKey | null>(null);
  const now = useNowTick(60000);
  const askedFor = useRef(refreshKey);
  const lastAsk = useRef(0);
  // D9: the Gym part waits for the first read (busy, hidden or switched off all count).
  const [answered, setAnswered] = useState(false);
  useReportReady('busy', answered);
  const look = useGymLook();

  useFocusEffect(
    useCallback(() => {
      let live = true;
      const apply = (r: BusyRead): void => {
        if (!live) return;
        if (r.kind === 'busy') setCrowd(r.busy);
        else if (r.kind === 'hidden') setCrowd(null);
      };
      // A new pull to refresh asks at once; opening the tab asks at most every 5 minutes.
      const force = askedFor.current !== refreshKey;
      askedFor.current = refreshKey;
      lastAsk.current = Date.now();
      setAnswered(false);
      void readGymBusy(link, { force })
        .then(apply)
        .finally(() => setAnswered(true));
      return () => {
        live = false;
      };
      // look: a new visit without a new focus asks again.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [link, refreshKey, look]),
  );

  // R-763: open past FRESH.busyNow (the tab left open, the phone back from sleep): ask again, hide without an answer.
  // Review fix: one ask at a time, and its answer lands even when the next minute's tick re-ran this effect
  // (before, that tick dropped the answer and cleared the card for good). The old level is never drawn.
  const shownAt = crowd ? (lastGymBusy(link)?.at ?? null) : null;
  const stale = shownAt != null && !isFresh(shownAt, now, FRESH.busyNow);
  const asking = useRef(false);
  const mounted = useRef(true);
  const forKey = useRef(link.memberKey);
  forKey.current = link.memberKey;
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    if (!stale || asking.current) return;
    const t = Date.now();
    if (!gymBusyAskAgain(shownAt, lastAsk.current, t)) return;
    lastAsk.current = t;
    asking.current = true;
    const key = link.memberKey;
    void readGymBusy(link)
      .then((r) => {
        if (mounted.current && forKey.current === key) setCrowd((shown) => afterAskAgain(r, shown));
      })
      .finally(() => {
        asking.current = false;
      });
  }, [stale, now, link, shownAt]);

  // R-1287: an answer that comes after the page is shown waits for the next visit; an old level goes at once.
  const held = useGateHeld(crowd != null && !stale);
  if (!crowd || stale) return null;
  if (!held) return null;
  const span = hourSpan(crowd);
  const at = indiaDayHour(now);
  const level = levelNow(crowd, hours, now);
  const about = aboutLine(crowd, level);
  const day = picked ?? at.day;
  const isToday = day === at.day;
  const closedToday = isToday && closedAllToday(hours, at.dateISO);
  const quiet = quietestLine(crowd, day, now, hours);
  const bars = span ? crowd.week[day].slice(span.from, span.to + 1) : [];
  const muted = { fontFamily: type.body, fontSize: type.size.sub, lineHeight: 20, color: color.inkSecondary } as const;

  return (
    <Card style={{ gap: space.sm, marginTop: space.md }}>
      <Text accessibilityRole="header" style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.inkMuted }}>
        How busy the gym is
      </Text>
      <Text accessibilityLiveRegion="polite" style={{ fontFamily: type.heading, fontSize: type.size.h3, color: color.ink }}>
        {levelLine(level)}
      </Text>
      {about ? <Text style={muted}>{about}</Text> : null}

      {span ? (
        <>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            accessibilityRole="radiogroup"
            style={{ marginTop: space.sm, marginHorizontal: -space.md }}
            contentContainerStyle={{ paddingHorizontal: space.md, gap: space.sm, paddingVertical: CHIP_TOUCH_SLOP }}
          >
            {daysFromToday(at.day).map((d) => (
              <Chip key={d} role="radio" label={dayChipLabel(d, at.day)} selected={d === day} onPress={() => setPicked(d)} />
            ))}
          </ScrollView>
          {closedToday ? (
            <Text style={muted}>Your gym is closed today.</Text>
          ) : (
            <View>
              <View
                accessible
                accessibilityLabel={`Usually, ${isToday ? 'today' : dayChipLabel(day, at.day)}: ${bars.map((v, i) => barSpoken(span.from + i, v)).join(', ')}`}
                style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 2, height: BAR_MAX }}
              >
                {bars.map((v, i) => {
                  const h = span.from + i;
                  const nowBar = isToday && h === at.hour;
                  return (
                    <View
                      key={h}
                      style={{
                        flex: 1,
                        height: v == null ? 2 : v === 0 ? 4 : Math.round((v / 4) * BAR_MAX),
                        borderRadius: radius.sm,
                        backgroundColor: v == null ? color.border : nowBar ? color.accent : color.accentSoft,
                      }}
                    />
                  );
                })}
              </View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: space.xs }}>
                <Text style={{ ...muted, color: color.inkMuted }}>{hourWords(span.from)}</Text>
                <Text style={{ ...muted, color: color.inkMuted }}>{hourWords(span.to + 1)}</Text>
              </View>
            </View>
          )}
          {quiet ? <Text style={{ ...muted, fontFamily: type.bodySemi, color: color.ink }}>{quiet}</Text> : null}
        </>
      ) : null}
      <Text style={{ ...muted, color: color.inkMuted }}>{sourceLine(crowd.weeks)}</Text>
    </Card>
  );
}

/** F153 Gym feed: the real wiring of feedSender.ts: this phone's workouts, the gym link, the terms and the server. */
import { getDb } from '@/db';
import { addDays, weekStartISO } from '@/lib/date';
import { originalStarts } from '@/tracker/db/importKeys';

import { beginGymJob } from '../gymJob';
import { useGymShop } from '../gymStore';
import { boardFromDay } from '../leaderboard';
import { sharedKg } from '../mateProfile';
import { termsPaused, under18Held } from '../termsReask';
import { apiFeed, apiFeedLike, apiFeedMe, apiFeedOff, apiFeedOn, apiFeedSend } from './feedApi';
import type { OwnHistory, OwnWorkout } from './feedOutbox';
import { createFeedSelfSender } from './feedSelfSender';
import { createFeedSender, type FeedOutcome } from './feedSender';
import { useFeedStore } from './feedStore';
import type { FeedWorkoutExercise } from './feedTypes';

/** The gym of this phone, once its saved copy was read. */
export async function feedGym(): Promise<{ key: string; gymId: string } | null> {
  const { persist } = useGymShop;
  if (!persist.hasHydrated()) {
    await new Promise<void>((resolve) => {
      const timer = setTimeout(() => resolve(), 5000);
      const stop = persist.onFinishHydration(() => {
        clearTimeout(timer);
        stop();
        resolve();
      });
    });
  }
  const link = useGymShop.getState().link;
  return link ? { key: link.memberKey, gymId: link.gymId } : null;
}

/**
 * A workout from another app's file. No column says so: a file's times are whole seconds, and a start of this app never is
 * (`liveStart`). An edit can move the start, so the first one counts.
 */
export async function isImported(id: string): Promise<boolean> {
  const r = await getDb().getFirstAsync<{ started_at: number; source: string }>('SELECT started_at, source FROM workout_sessions WHERE id = ?', [id]);
  if (!r) return false;
  const first = (await originalStarts()).find((o) => o.id === id)?.startedAt ?? r.started_at;
  return r.source === 'manual' && first % 1000 === 0;
}

async function saved(id: string): Promise<{ day: string; newest: boolean } | null> {
  const r = await getDb().getFirstAsync<{ date_iso: string; source: string; newest: number }>(
    'SELECT date_iso, source, rowid = (SELECT MAX(rowid) FROM workout_sessions) AS newest FROM workout_sessions WHERE id = ?',
    [id],
  );
  if (!r || r.source === 'seed') return null;
  // An imported one never goes. Should it have a post all the same, that post follows its edits.
  if (!(id in useFeedStore.getState().posted) && (await isImported(id))) return null;
  return { day: r.date_iso, newest: r.newest === 1 };
}

/** One workout as its own card in Profile shows it: the name, the time, the records (exported for its test). */
export async function readOwnWorkout(id: string): Promise<OwnWorkout> {
  const [{ getSessionSummary, sessionTitle }, { getRecordEvents }, { getTrackerExercisesByIds }] = await Promise.all([
    import('@/tracker/services/finishSummary'),
    import('@/tracker/services/recordsService'),
    import('@/tracker/db/exerciseInfo'),
  ]);
  const d = await getSessionSummary(id);
  if (!d) return null;
  const [records, infos] = await Promise.all([getRecordEvents(), getTrackerExercisesByIds(d.session.exercises.map((g) => g.exercise.id))]);
  const exercises = d.session.exercises.map((g): FeedWorkoutExercise => {
    const x = infos.get(g.exercise.id);
    // Without its way of counting, a wrong weight would go out.
    if (!x) throw new Error('an exercise of the workout could not be read');
    return {
      name: g.exercise.name,
      key: x.catalogKey,
      logType: x.logType,
      loadMode: x.loadMode,
      muscles: x.muscles,
      sets: g.sets.map((s) => {
        const m = d.setMeta[s.id];
        return { weightKg: s.weightKg, reps: s.reps, isWarmup: s.isWarmup, isDrop: m?.setType === 'drop', durationSec: m?.durationSec, distanceM: m?.distanceM, loadMode: m?.loadMode };
      }),
    };
  });
  return {
    post: { id, day: d.session.dateISO, name: sessionTitle(d.session), minutes: d.durationSec / 60, records: records.filter((r) => r.sessionId === id).length, exercises },
    endedAt: d.session.endedAt ?? d.session.startedAt,
  };
}

/** What `sum` and `base` are made of (exported for its test). */
export async function readOwnHistory(today: string): Promise<OwnHistory> {
  const [{ getLiftedTotalsBetween, getSessionTotalsBetween }, { getRecordEvents }] = await Promise.all([
    import('@/tracker/services/volumeService'),
    import('@/tracker/services/recordsService'),
  ]);
  // The chart shows at most 14 weeks.
  const from = addDays(weekStartISO(today), -7 * 13);
  const [all, totals, lifted, records] = await Promise.all([
    getDb().getAllAsync<{ id: string; date_iso: string }>('SELECT id, date_iso FROM workout_sessions ORDER BY date_iso'),
    getSessionTotalsBetween(from, today),
    getLiftedTotalsBetween(from, today),
    getRecordEvents(),
  ]);
  const bar = new Map(lifted.map((t) => [t.sessionId, t.liftedKg]));
  return {
    all: all.map((w) => ({ id: w.id, dateISO: w.date_iso })),
    // Never the body weight: the kg of the bar alone (R-858).
    weeks: totals.map((t) => ({ ...t, volumeKg: sharedKg({ barKg: bar.get(t.sessionId) ?? 0 }, t) })),
    lifted: lifted.filter((t) => t.dateISO >= boardFromDay(today)),
    records,
  };
}

/** Made-up workouts never go anywhere. When it cannot be read, they may be made-up. */
export async function feedIsDemo(): Promise<boolean> {
  const { isDemoData } = await import('@/onboarding/db/dataActions');
  return isDemoData().catch(() => true);
}

const timers = new Map<string, ReturnType<typeof setTimeout>>();

const sender = createFeedSender({
  now: () => Date.now(),
  gym: feedGym,
  isDemo: feedIsDemo,
  under18: under18Held,
  termsWait: termsPaused,
  begin: beginGymJob,
  saved,
  workout: readOwnWorkout,
  history: readOwnHistory,
  ask: apiFeed,
  on: apiFeedOn,
  // After the switch-off the server takes no report of this member any more: what waits goes first.
  off: async (key) => ((await (await import('./feedSafety')).reportsFirst()) ? apiFeedOff(key) : { ok: false, why: 'offline' }),
  send: apiFeedSend,
  like: apiFeedLike,
  later: (fn, ms, what) => {
    clearTimeout(timers.get(what ?? 'send'));
    timers.set(what ?? 'send', setTimeout(fn, ms));
  },
});

/** The photo (its address) and the bio of Profile. Throws when they cannot be read. */
export async function ownCard(): Promise<{ photoUri: string | null; bio: string | null }> {
  const { photoUri, bio } = await (await import('@/tracker/db/profileExtras')).getProfileExtras();
  return { photoUri, bio };
}
/** The small picture of a photo for the feed; null = none can be made. */
export const smallPhoto = async (uri: string): Promise<string | null> => (await import('@/tracker/services/profilePhoto')).smallProfilePhoto(uri);

const self = createFeedSelfSender({
  now: () => Date.now(),
  gym: feedGym,
  isDemo: feedIsDemo,
  under18: under18Held,
  termsWait: termsPaused,
  begin: beginGymJob,
  profile: ownCard,
  small: smallPhoto,
  me: apiFeedMe,
  later: (fn, ms) => {
    clearTimeout(timers.get('self'));
    timers.set('self', setTimeout(fn, ms));
  },
});

export const feedSync = {
  ...sender,
  ...self,
  /** The start of the app, each return to it, and the moment when the terms and the age are known: the screens get the kept feed. */
  wake: async (): Promise<FeedOutcome> => {
    void import('./feedLive').then((m) => m.showFeed()).catch((e: unknown) => console.warn('[feed] the kept feed was not shown', e));
    const end = await sender.wake();
    await self.wakeSelf();
    return end;
  },
};

/**
 * F153 Gym feed: when the phone tells the server about own workouts and the switch (design D2.3). No native imports: everything
 * comes in as `deps` (feedSync.ts wires the real ones). Never throws, and nobody waits for it.
 *
 *  - An event of a workout only goes into the outbox; the call comes 2 seconds later with all that waits. A failed one goes again
 *    after 1 minute, at most 3 tries in one opening, then at the next start or return.
 *  - While the switch is off nothing about a workout is written down or sent. What takes away (off, drop, keep) waits for nothing
 *    but a gym; everything else needs the switch, the terms and an age of 18.
 *  - Switched on from another phone, or not known: the phone asks first which own workouts are kept private.
 *  - Likes stand in the store and go 5 seconds after the last tap, or when Feed or the app closes: one call with the final state.
 *  - Right before each call the phone looks again: another gym, a switch-off or a new "Hide" meanwhile starts the work anew.
 */
import { addDays, toISO } from '@/lib/date';

import { GymJobStopped } from '../gymJobStopped';
import type { FeedCall, FeedOnSend, FeedQuestion, FeedSend, FeedSendItem } from './feedApi';
import { afterClosed, afterSend, baseNow, buildSend, FEED_SEND_MAX, queued, sumText, takesAway, waitingPosts, type OwnHistory, type OwnWorkout } from './feedOutbox';
import { NO_SELF } from './feedSelf';
import { afterLikes, FEED_LIKES_MAX, feedForGym, switchedOff, takeAnswer, useFeedStore, type FeedBlob, type FeedOut, type FeedStore } from './feedStore';
import { feedItemFrom } from './feedText';
import type { FeedAnswer, FeedSendAnswer } from './feedTypes';
import { baseText } from './ranking';

export const FEED_SEND_AFTER_MS = 2000;
export const FEED_RETRY_MS = 60_000;
export const FEED_TRIES = 3;
export const FEED_LIKE_AFTER_MS = 5000;

export interface FeedDeps {
  /** The phone's clock. */
  now: () => number;
  gym: () => Promise<{ key: string; gymId: string } | null>;
  isDemo: () => Promise<boolean>;
  under18: () => boolean;
  termsWait: () => boolean;
  /** gymJob.beginGymJob: throws when the phone, the sign-in or the gym changed. */
  begin: (key: string) => () => Promise<void>;
  /** The saved workout of an event. `newest`: nothing was saved after it, so it is no edit of an older one. null = none, or sample data. */
  saved: (id: string) => Promise<{ day: string; newest: boolean } | null>;
  workout: (id: string) => Promise<OwnWorkout>;
  history: (today: string) => Promise<OwnHistory>;
  ask: (key: string, q: FeedQuestion) => Promise<FeedCall<FeedAnswer>>;
  on: (key: string, me: FeedOnSend) => Promise<FeedCall<FeedAnswer>>;
  off: (key: string) => Promise<FeedCall<true>>;
  send: (key: string, s: FeedSend) => Promise<FeedCall<FeedSendAnswer>>;
  like: (key: string, likes: [post: number, on: boolean][]) => Promise<FeedCall<number[]>>;
  /** Runs `fn` later, in place of the one of the same kind that waits. */
  later: (fn: () => void, ms: number, what?: 'likes') => void;
}

export type FeedOutcome = 'sent' | 'nothing' | 'closed' | 'missing' | 'failed';
/** Of the switch: 'on' or 'off' = the server has it; 'waits' = an off that goes as soon as the phone is online. */
export type FeedSwitched = 'on' | 'off' | 'waits' | 'failed';

const S = (): FeedStore => useFeedStore.getState();
const put = (next: Partial<FeedBlob>): void => void useFeedStore.setState(next);

export function createFeedSender(deps: FeedDeps) {
  /** The gym's server has no feed. Asked again at the next start of the app. */
  let missing = false;
  let fails = 0;
  let likeFails = 0;
  let line: Promise<unknown> = Promise.resolve();
  /** One at a time. */
  const alone = <T>(fn: () => Promise<T>): Promise<T> => {
    const mine = line.then(fn);
    line = mine.catch(() => undefined);
    return mine;
  };
  const serverNow = (): number => deps.now() + S().clock;
  const today = (): string => toISO(new Date(serverNow()));
  /** May something that is not a taking away leave the phone? */
  const open = (): boolean => S().on === true && !deps.under18() && !deps.termsWait();

  /** The gym that the feed may talk to, and the feed of this gym on the phone; null = no gym, or sample data. */
  async function ready(): Promise<{ key: string } | null> {
    const gym = await deps.gym();
    if (!gym || (await deps.isDemo())) return null;
    await feedForGym(gym.gymId);
    return S().gymId === gym.gymId ? { key: gym.key } : null;
  }

  function failed(why: string): FeedOutcome {
    if (why === 'missing') {
      missing = true;
      // Never shared at a gym without a feed: nothing waits for it.
      if (S().on !== true) put({ outbox: [], offWaiting: false });
      return 'missing';
    }
    fails += 1;
    if (fails < FEED_TRIES) deps.later(() => void flush(), FEED_RETRY_MS);
    return 'failed';
  }

  /** The switch-off that the server has not heard. true = it has. */
  async function tellOff(key: string, still: () => Promise<void>): Promise<FeedCall<true>> {
    await still();
    const { epoch } = S();
    const r = await deps.off(key);
    if ((r.ok || r.why === 'missing') && S().epoch === epoch) put({ offWaiting: false });
    return r;
  }

  /** Which own workouts have a post and which are kept private. null = known now, or the feed is not on. */
  async function learn(key: string, still: () => Promise<void>, mine: boolean): Promise<FeedOutcome | null> {
    const h = mine ? await deps.history(today()) : null;
    await still();
    const { epoch } = S();
    const r = await deps.ask(key, { posts: [], faces: [], ...(mine ? { mine: true as const } : {}) });
    if (!r.ok) return failed(r.why);
    const taken = await takeAnswer(r.data, epoch, { at: deps.now(), dayOf: new Map(h?.all.map((w) => [w.id, w.dateISO])) });
    if (!taken || r.data.state !== 'on') {
      if (taken) put(afterClosed(S(), today(), deps.now()));
      return 'closed';
    }
    if (!mine) return null;
    if (!r.data.mine) return failed('failed');
    if (S().epoch === epoch) put({ onAt: 0 });
    return null;
  }

  /** Drops and keeps alone, without a number: the rest may not go now. */
  async function sendAway(key: string, still: () => Promise<void>): Promise<FeedOutcome> {
    const of = S().outbox.filter(takesAway).slice(0, FEED_SEND_MAX);
    const { epoch } = S();
    await still();
    const items = of.map((x): FeedSendItem => ({ op: x.op as 'drop' | 'keep', id: x.id, day: x.day }));
    const r = await deps.send(key, { items });
    if (!r.ok) return failed(r.why);
    // `baseSent` null: the numbers without these workouts go as soon as they may.
    if (S().epoch === epoch) put({ ...afterSend(S(), { of, send: { items } }, r.data, deps.now()), baseSent: null });
    return 'sent';
  }

  async function sendAll(key: string, still: () => Promise<void>): Promise<FeedOutcome | 'again'> {
    const { epoch, outbox, kept } = S();
    const day = today();
    const workouts = new Map<string, OwnWorkout>();
    let history: OwnHistory;
    try {
      history = await deps.history(day);
      for (const x of outbox) if (!takesAway(x)) workouts.set(x.id, await deps.workout(x.id));
    } catch (e) {
      // A workout that cannot be read never holds back what takes away.
      if (!S().outbox.some(takesAway)) throw e;
      return sendAway(key, still);
    }
    const built = buildSend(S(), { workouts, history, serverNow: serverNow(), today: day });
    if (built.of.length === 0 && built.send.base === baseNow(S().baseSent, day)) return 'nothing';
    await still();
    const s = S();
    if (s.epoch !== epoch || s.outbox !== outbox || s.kept !== kept || !open()) return 'again';
    const r = await deps.send(key, built.send);
    if (!r.ok) {
      if (r.why !== 'CLOSED') return failed(r.why);
      if (S().epoch === epoch) put(afterClosed(S(), day, deps.now()));
      // Why is it closed? Switched off on another phone: nothing more goes from here.
      return (await learn(key, still, false)) ?? 'closed';
    }
    if (S().epoch === epoch) put(afterSend(S(), built, r.data, deps.now()));
    return 'sent';
  }

  async function work(): Promise<FeedOutcome> {
    const gym = await ready();
    if (!gym) return 'nothing';
    const still = deps.begin(gym.key);
    let end: FeedOutcome = 'nothing';
    if (S().offWaiting) {
      const r = await tellOff(gym.key, still);
      if (!r.ok) return failed(r.why);
      end = 'sent';
    }
    // The outbox holds 50; one that changes all the time ends this too, and its own call follows.
    for (let i = 0; i < 12; i += 1) {
      const s = S();
      const known = open() && s.onAt != null;
      /** The server gave no line for any of them: they wait for the next start. */
      const stuck = (): boolean => s.outbox.length > 0 && s.outbox.every((x) => S().outbox.includes(x));
      if (!known && s.outbox.some(takesAway)) {
        end = await sendAway(gym.key, still);
        if (end !== 'sent' || stuck()) return end;
        continue;
      }
      if (!known) {
        const mayAsk = s.on !== false && !deps.under18() && !deps.termsWait() && (s.outbox.length > 0 || s.on === true);
        if (!mayAsk) break;
        const no = await learn(gym.key, still, true);
        if (no) return no;
        continue;
      }
      const r = await sendAll(gym.key, still);
      if (r === 'again') continue;
      if (r === 'nothing') break;
      end = r;
      if (r !== 'sent') return r;
      if (S().outbox.length === 0 || stuck()) break;
    }
    fails = 0;
    return end;
  }

  async function quiet(fn: () => Promise<FeedOutcome>): Promise<FeedOutcome> {
    try {
      return await fn();
    } catch (e) {
      if (e instanceof GymJobStopped) return 'failed';
      console.warn('[feed] the send did not run', e);
      return failed('failed');
    }
  }

  const flush = (): Promise<FeedOutcome> => alone(async () => (missing || fails >= FEED_TRIES ? 'failed' : quiet(work)));

  /** Something about an own workout: into the outbox, and out 2 seconds later. */
  async function note(make: () => Promise<FeedOut | null>): Promise<void> {
    try {
      if (!(await ready()) || S().on === false || (missing && S().on !== true)) return;
      const x = await make();
      // Looked at again: nothing is written down after a switch-off.
      if (!x || S().on === false || (!takesAway(x) && deps.under18())) return;
      const next = queued({ ...S(), serverNow: serverNow() }, x);
      if (next.outbox === S().outbox) return;
      put(next);
      deps.later(() => void flush(), FEED_SEND_AFTER_MS);
    } catch (e) {
      console.warn('[feed] a workout was not noted', e);
    }
  }

  /** The likes that wait, the final state of each. */
  async function tellLikes(): Promise<FeedOutcome> {
    const gym = await ready();
    if (!gym) return 'nothing';
    const still = deps.begin(gym.key);
    for (;;) {
      await still();
      const { epoch, likes } = S();
      const of = Object.entries(likes).slice(0, FEED_LIKES_MAX);
      if (of.length === 0 || !open()) return 'nothing';
      const r = await deps.like(gym.key, of.map(([id, on]) => [Number(id), on]));
      if (S().epoch !== epoch) return 'closed';
      const sent = Object.fromEntries(of);
      if (!r.ok) {
        // Never good, however often it goes.
        if (r.why === 'INVALID') useFeedStore.setState((s) => ({ likes: Object.fromEntries(Object.entries(s.likes).filter(([id]) => !(id in sent))) }));
        else if (r.why !== 'CLOSED' && r.why !== 'missing') {
          likeFails += 1;
          if (likeFails < FEED_TRIES) deps.later(() => void likesNow(), FEED_RETRY_MS, 'likes');
        }
        return r.why === 'CLOSED' ? 'closed' : 'failed';
      }
      likeFails = 0;
      useFeedStore.setState(afterLikes(S(), sent, r.data, deps.now()));
      if (of.length < FEED_LIKES_MAX) return 'sent';
    }
  }
  /** Feed or the app closes: the likes go now. No call when none waits. */
  async function likesNow(): Promise<FeedOutcome> {
    if (Object.keys(S().likes).length === 0) return 'nothing';
    return alone(async () => {
      try {
        return await tellLikes();
      } catch (e) {
        if (!(e instanceof GymJobStopped)) console.warn('[feed] the likes were not sent', e);
        return 'failed';
      }
    });
  }
  const item = (op: FeedOut['op'], id: string, day: string): FeedOut => ({ op, id, day, at: deps.now() });

  return {
    /** After a finish, a past workout and a saved edit. */
    workoutSaved: (id: string): Promise<void> =>
      note(async () => {
        const w = await deps.saved(id);
        return w && item(w.newest && !(id in S().posted) ? 'put' : 'edit', id, w.day);
      }),
    workoutDeleted: (id: string): Promise<void> => note(async () => item('drop', id, today())),
    /** "Hide" and "Show in the Gym feed". */
    hide: (id: string, day: string): Promise<void> => note(async () => item('keep', id, day)),
    show: (id: string, day: string): Promise<void> => note(async () => item('show', id, day)),
    /** The start of the app and each return to it. */
    wake: async (): Promise<FeedOutcome> => {
      fails = 0;
      likeFails = 0;
      const end = await alone<FeedOutcome>(async () => {
        if (missing) return 'missing';
        return quiet(async () => {
          if (!(await ready())) return 'nothing';
          const s = S();
          return s.offWaiting || s.outbox.length > 0 || (open() && s.onAt != null) ? work() : 'nothing';
        });
      });
      await likesNow();
      return end;
    },
    /** A tap on the thumbs up: on the phone at once; the call has the final state of all taps. */
    like: (post: number, on: boolean): void => {
      useFeedStore.setState((s) => ({ likes: { ...s.likes, [String(post)]: on } }));
      deps.later(() => void likesNow(), FEED_LIKE_AFTER_MS, 'likes');
    },
    likesNow,
    /** The switch goes off: at once here, then at the server. */
    turnOff: async (): Promise<FeedSwitched> => {
      if (!(await ready())) return 'failed';
      await switchedOff(true);
      fails = 0;
      await flush();
      return S().offWaiting ? 'waits' : 'off';
    },
    /** The switch goes on. `post` = the workout of the preview; it is the first post. */
    turnOn: (me: { terms: string; photo: string | null; line: string | null; post: string | null; /** "Show my photo". */ show: boolean }): Promise<FeedSwitched> =>
      alone(async () => {
        try {
          const gym = await ready();
          // Nothing is shared before the yes to new terms (their page stands before the switch).
          if (!gym || deps.under18() || deps.termsWait()) return 'failed';
          const still = deps.begin(gym.key);
          // An off that still waits goes first, or the server says that the feed is on already.
          if (S().offWaiting && !(await tellOff(gym.key, still)).ok) return 'failed';
          const day = today();
          const { epoch, kept } = S();
          const [history, w] = await Promise.all([deps.history(day), me.post && !kept.includes(me.post) ? deps.workout(me.post) : null]);
          const first = w && w.post.day >= addDays(day, -7) ? feedItemFrom(w.post) : null;
          const without = new Set([...kept, ...(first ? [first.id] : [])]);
          const base = baseText(history.lifted, without, day);
          let send: FeedOnSend = {
            terms: me.terms,
            photo: me.photo,
            line: me.line,
            post: first && { ...first, sum: sumText(history, new Set(kept), day) },
            sum: sumText(history, without, day),
            base,
          };
          await still();
          if (S().epoch !== epoch || S().kept !== kept || deps.termsWait()) return 'failed';
          const at = deps.now();
          let r = await deps.on(gym.key, send);
          let refused = false;
          // A bio that the word filter refuses, or a photo that the server does not take, never stops the switch.
          for (let i = 0; i < 2 && !r.ok && (r.why === 'LINE' || r.why === 'PHOTO'); i += 1) {
            if (r.why === 'LINE') refused = true;
            send = { ...send, ...(r.why === 'LINE' ? { line: null } : { photo: null }) };
            r = await deps.on(gym.key, send);
          }
          if (!r.ok || r.data.state !== 'on' || !(await takeAnswer(r.data, epoch, { at: deps.now() }))) return 'failed';
          const a = r.data;
          const own = first ? a.posts.find((p) => p.person === a.me.person) : undefined;
          put({ self: { ...NO_SELF, refused, show: me.show && a.me.photoV == null ? true : null }, onAt: at, baseSent: base, posted: first && own ? { [first.id]: { showAt: own.showAt, at } } : {} });
          return 'on';
        } catch (e) {
          if (!(e instanceof GymJobStopped)) console.warn('[feed] the switch did not go on', e);
          return 'failed';
        }
      }),
    /** The own posts that gym mates do not see yet. */
    waiting: (): string[] => waitingPosts({ ...S(), serverNow: serverNow() }),
  };
}

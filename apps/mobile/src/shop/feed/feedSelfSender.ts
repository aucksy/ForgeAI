/**
 * F153 Gym feed: one `member_feed_me` after a change of the photo or the bio in Profile, and for the two switches of "Gym feed
 * settings" (design D2.3). As feedSender.ts: everything comes in as `deps`, one call at a time, never throws.
 *
 *  - Nothing leaves the phone while the feed is off. The photo goes only while "Show my photo" is on.
 *  - What takes away (no photo, no bio, a switch) always goes. A photo or a bio waits for an open feed, the terms and 18 years.
 *  - The photo and the bio are read at the moment of the call.
 *  - A failed call goes again after 1 minute, at most 3 tries in one opening, then at the next start or return.
 */
import { GymJobStopped } from '../gymJobStopped';
import type { FeedCall } from './feedApi';
import { showsPhoto, type FeedSelf } from './feedSelf';
import { FEED_RETRY_MS, FEED_SEND_AFTER_MS, FEED_TRIES } from './feedSender';
import { feedForGym, useFeedStore, type FeedStore } from './feedStore';
import type { FeedMe } from './feedTypes';

export interface FeedSelfDeps {
  now: () => number;
  gym: () => Promise<{ key: string; gymId: string } | null>;
  isDemo: () => Promise<boolean>;
  under18: () => boolean;
  termsWait: () => boolean;
  begin: (key: string) => () => Promise<void>;
  /** The photo (its address) and the bio of Profile. Throws when they cannot be read. */
  profile: () => Promise<{ photoUri: string | null; bio: string | null }>;
  /** The small picture for the feed; null = none can be made of this photo. Never throws. */
  small: (uri: string) => Promise<string | null>;
  me: (key: string, change: { photo?: string | null; line?: string | null; likesPush?: boolean }) => Promise<FeedCall<FeedMe>>;
  later: (fn: () => void, ms: number) => void;
}

/** 'waits' = it goes later by itself. 'refused' = an answer that is no yes. */
export type FeedSelfEnd = 'sent' | 'nothing' | 'waits' | 'refused';

const S = (): FeedStore => useFeedStore.getState();
const put = (next: Partial<FeedSelf>): void => void useFeedStore.setState((s) => ({ self: { ...s.self, ...next } }));
const waits = (x: FeedSelf): boolean => x.photo > 0 || x.line > 0 || x.likes != null;

export function createFeedSelfSender(deps: FeedSelfDeps) {
  let fails = 0;
  let line: Promise<unknown> = Promise.resolve();

  async function ready(): Promise<{ key: string } | null> {
    const gym = await deps.gym();
    if (!gym || (await deps.isDemo())) return null;
    await feedForGym(gym.gymId);
    return S().gymId === gym.gymId ? { key: gym.key } : null;
  }

  async function work(): Promise<FeedSelfEnd> {
    const gym = await ready();
    if (!gym) return 'nothing';
    const still = deps.begin(gym.key);
    let end: FeedSelfEnd = 'nothing';
    let noPhoto = false;
    // A change during the call has its own call; one that changes all the time goes at the next start.
    for (let i = 0; i < 6; i += 1) {
      const { on, self, epoch, state } = S();
      if (on !== true || !waits(self)) return end;
      /** May a photo or a bio go now? */
      const open = (): boolean => S().state === 'on' && !deps.under18() && !deps.termsWait();
      const shows = showsPhoto(S());
      const own = (self.photo > 0 && shows !== false) || (self.line > 0 && !self.refused) ? await deps.profile() : null;
      const change: Parameters<FeedSelfDeps['me']>[1] = {};
      if (self.photo > 0) {
        if (shows === false || !own?.photoUri) change.photo = null;
        else if (shows && state === 'on' && open()) change.photo = noPhoto ? null : await deps.small(own.photoUri);
      }
      if (self.line > 0) {
        if (self.refused || !own?.bio) change.line = null;
        else if (state === 'on' && open()) change.line = own.bio;
      }
      if (self.likes != null) change.likesPush = self.likes;
      if (Object.keys(change).length === 0) return 'waits';
      await still();
      // Looked at again: switched off, "Show my photo" off or a newer photo meanwhile.
      if (S().epoch !== epoch || S().self !== self || ((change.photo != null || change.line != null) && !open())) continue;
      const r = await deps.me(gym.key, change);
      if (S().epoch !== epoch || S().on !== true) return 'nothing';
      if (!r.ok) {
        if (r.why === 'LINE' && change.line != null) {
          // The feed has no bio; the rest goes again. A bio that was changed during the call is not refused yet.
          if (S().self.line === self.line) put({ refused: true });
          continue;
        }
        if (r.why === 'PHOTO' && change.photo != null) {
          noPhoto = true;
          continue;
        }
        if (r.why === 'CLOSED' || r.why === 'missing') return 'refused';
        fails += 1;
        if (fails < FEED_TRIES) deps.later(() => void flush(), FEED_RETRY_MS);
        return r.why === 'offline' ? 'waits' : 'refused';
      }
      fails = 0;
      end = 'sent';
      useFeedStore.setState((s) => {
        const photo = 'photo' in change && s.self.photo === self.photo ? 0 : s.self.photo;
        return {
          list: s.list && { ...s.list, me: r.data },
          self: {
            ...s.self,
            photo,
            line: 'line' in change && s.self.line === self.line ? 0 : s.self.line,
            likes: s.self.likes === change.likesPush ? null : s.self.likes,
            // The answer says it from here on; only "on, without a photo" it cannot say.
            show: photo > 0 ? s.self.show : shows && r.data.photoV == null ? true : null,
            at: deps.now(),
          },
        };
      });
    }
    return 'waits';
  }

  function flush(): Promise<FeedSelfEnd> {
    const mine = line.then(async (): Promise<FeedSelfEnd> => {
      if (fails >= FEED_TRIES) return 'waits';
      try {
        return await work();
      } catch (e) {
        if (!(e instanceof GymJobStopped)) console.warn('[feed] the own card was not sent', e);
        return 'waits';
      }
    });
    line = mine;
    return mine;
  }

  return {
    /** The photo or the bio of Profile changed. One call 2 seconds after the newest change. */
    profileChanged: async (what: 'photo' | 'line'): Promise<void> => {
      try {
        if (!(await ready()) || S().on === false) return;
        // "Show my photo" is off and the server knows it: a new photo is no news.
        if (what === 'photo' && S().self.photo === 0 && showsPhoto(S()) === false) return;
        put(what === 'photo' ? { photo: S().self.photo + 1 } : { line: S().self.line + 1, refused: false });
        deps.later(() => void flush(), FEED_SEND_AFTER_MS);
      } catch (e) {
        console.warn('[feed] a change of the profile was not noted', e);
      }
    },
    /** A switch of "Gym feed settings": here at once, then at the server. false = the server said no, and it stands as before. */
    setSelf: async (to: { show?: boolean; likes?: boolean }): Promise<boolean> => {
      const s = S();
      if (s.on !== true) return false;
      const { photo, show } = s.self;
      const mine = photo + 1;
      put({ ...(to.show == null ? {} : { show: to.show, photo: mine }), ...(to.likes == null ? {} : { likes: to.likes }) });
      fails = 0;
      if ((await flush()) !== 'refused' || S().epoch !== s.epoch) return true;
      const now = S().self;
      // Tapped again meanwhile: that tap has its own answer.
      if (to.show != null && now.photo === mine) put({ show, photo });
      if (to.likes != null && now.likes === to.likes) put({ likes: null });
      return false;
    },
    /** The start of the app and each return to it. No call when nothing waits. */
    wakeSelf: (): Promise<FeedSelfEnd> => {
      fails = 0;
      return waits(S().self) ? flush() : Promise.resolve('nothing');
    },
  };
}

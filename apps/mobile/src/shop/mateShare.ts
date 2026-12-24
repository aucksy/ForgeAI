/**
 * When the phone shares its workouts with gym mates (R-164). No native imports: everything comes in
 * as `deps`, so the rules are tested without a phone or a server (mateSync.ts wires the real ones).
 *
 *  - Only a phone that joined a gym.
 *  - Switch ON: after a saved workout and when the switch is flipped on: at once. On app start and on
 *    coming back to the app: at most once every 6 hours (a workout saved since was already sent).
 *    Never with the sample (demo) data.
 *  - Switch OFF: the gym is told to delete everything at once. Until it has heard (no signal), the
 *    "off" is kept on the phone and sent again on the next start or return, with no wait.
 *  - One at a time; a second request while one is out runs right after it.
 *  - A failure is one quiet log line. After a failure the next start/return waits a minute. A server
 *    without 0040 (not live yet) is left alone for the rest of this run, and an "off" needs nothing.
 *  - R-1132: a share belongs to the phone, the sign-in and the gym it began with (`begin`, gymJob.ts). When one of
 *    them changed before the send, nothing goes, and the next start or return shares with no wait.
 */
import { GymJobStopped } from './gymJobStopped';
import type { MateShare } from './mateProfile';

export type MateTrigger = 'start' | 'active' | 'workout' | 'setting';
export type MateOutcome = 'sent' | 'cleared' | 'off' | 'throttled' | 'no-gym' | 'demo' | 'stopped' | 'failed' | 'busy';
export type MateSendResult = 'ok' | 'missing' | 'failed';

export const MATE_EVERY_MS = 6 * 60 * 60 * 1000;
export const MATE_RETRY_MS = 60 * 1000;

/** Throws GymJobStopped when the phone, the sign-in or the gym is not the one the share began with. */
export type StillMine = () => Promise<void>;

export interface MateDeps<S = MateShare> {
  /** The log lines' first word (default '[mates]'); F109's trainer share (trainerSync.ts) uses '[trainer]'. */
  tag?: string;
  now: () => number;
  memberKey: () => Promise<string | null>;
  isDemo: () => Promise<boolean>;
  /** The member's switch, "Let my gym mates see my workouts". */
  shareOn: () => boolean;
  /** The switch changed and the gym has not heard yet (kept on the phone). */
  pending: () => boolean;
  clearPending: () => void;
  /** Called with the gym key, before anything is read (gymJob.beginGymJob). */
  begin?: (key: string) => StillMine;
  build: (stillMine: StillMine) => Promise<S>;
  /** `stillMine` was looked at right before this; one that sends again (a shorter share) looks again. */
  send: (key: string, share: S, stillMine: StillMine) => Promise<MateSendResult>;
  stop: (key: string) => Promise<MateSendResult>;
  log: (message: string, detail?: unknown) => void;
}

/** Does this trigger wait for the 6 hours? PURE. */
export function mateWaits(t: MateTrigger): boolean {
  return t === 'start' || t === 'active';
}

/** May a waiting trigger send now? PURE. */
export function mateDue(now: number, sentAt: number | null, retryAt: number | null, pending: boolean): boolean {
  if (retryAt != null && now < retryAt) return false;
  return pending || sentAt == null || now - sentAt >= MATE_EVERY_MS;
}

export function createMateSharer<S = MateShare>(deps: MateDeps<S>): { share: (t: MateTrigger) => Promise<MateOutcome>; stopped: () => boolean } {
  const tag = deps.tag ?? '[mates]';
  let stopped = false;
  let inFlight = false;
  let again = false;
  let sentAt: { key: string; at: number } | null = null;
  let retryAt: { key: string; at: number } | null = null;

  async function attempt(t: MateTrigger): Promise<MateOutcome> {
    const key = await deps.memberKey();
    if (!key) return 'no-gym';
    const on = deps.shareOn();
    const pending = deps.pending();
    const now = deps.now();
    if (mateWaits(t) && !mateDue(now, on ? (sentAt?.key === key ? sentAt.at : null) : null, retryAt?.key === key ? retryAt.at : null, pending)) {
      return on ? 'throttled' : 'off';
    }
    if (!on) {
      if (!pending) return 'off';
      const r = await deps.stop(key);
      if (r === 'failed') {
        retryAt = { key, at: deps.now() + MATE_RETRY_MS };
        return 'failed';
      }
      // 'missing': the server never had sharing, so there is nothing to delete.
      sentAt = null;
      if (!deps.shareOn()) deps.clearPending();
      return 'cleared';
    }
    // Nothing waited since the key was read.
    const stillMine: StillMine = deps.begin?.(key) ?? (async () => undefined);
    if (await deps.isDemo()) return 'demo';
    const share = await deps.build(stillMine);
    await stillMine();
    const r = await deps.send(key, share, stillMine);
    if (r === 'missing') {
      stopped = true;
      deps.log(`${tag} the gym server cannot hold shared workouts yet; not trying again this time`);
      return 'stopped';
    }
    if (r === 'failed') {
      retryAt = { key, at: deps.now() + MATE_RETRY_MS };
      return 'failed';
    }
    sentAt = { key, at: deps.now() };
    if (deps.shareOn()) deps.clearPending();
    return 'sent';
  }

  async function guarded(t: MateTrigger): Promise<MateOutcome> {
    try {
      return await attempt(t);
    } catch (e) {
      if (e instanceof GymJobStopped) {
        // Not a fault: nothing of this share counts, so the next start or return does not wait.
        sentAt = null;
        deps.log(`${tag} the phone, the account or the gym changed; this share was not sent`);
        return 'failed';
      }
      deps.log(`${tag} share failed`, e);
      return 'failed';
    }
  }

  async function share(t: MateTrigger): Promise<MateOutcome> {
    // A stopped run (0040 not live) still lets an "off" through: it is answered 'missing' and cleared.
    if (stopped && deps.shareOn()) return 'stopped';
    if (inFlight) {
      if (!mateWaits(t)) again = true;
      return 'busy';
    }
    inFlight = true;
    let result: MateOutcome;
    try {
      result = await guarded(t);
      while (again) {
        again = false;
        if (stopped && deps.shareOn()) break;
        await guarded('setting');
      }
    } finally {
      inFlight = false;
      again = false;
    }
    return result;
  }

  return { share, stopped: () => stopped };
}

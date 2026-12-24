/**
 * R-1099 F445 (design W6): the next open after the desk added her. When the app is ready or comes to the front and the
 * kept membership answer says her "Ask the desk to add me" request waits (`deskAsk`), one fresh read of it
 * (gymApi.apiDeskRead), at most once a minute. 'in': the Workout tab's "Your {gym} membership is verified." card
 * (shop/verifiedNote.ts; at most once per app run) and the new answer is kept. 'waiting' or offline: nothing (the next
 * front tries again). The app stays where it is (it opens on the Workout tab). This is how the iPhone member, who gets
 * no note until F444, learns it.
 */
import { AppState } from 'react-native';

import { apiDeskRead, apiMembership } from './gymApi';
import { beginGymJob, GymJobStopped } from './gymJob';
import { useGymShop } from './gymStore';
import { keepMembership, readKeptMembership } from './membershipKept';
import { showVerifiedNote } from './verifiedNote';

/** At most one read a minute (two fronts close together read once). */
export const DESK_ASK_FRONT_EVERY_MS = 60_000;

let lastReadAt: number | null = null;
let running = false;

/** One front: reads only when the kept answer has `deskAsk`. Returns what it did (for tests). Never throws. */
export async function deskAskFrontOnce(now: number = Date.now()): Promise<'noLink' | 'noAsk' | 'tooSoon' | 'busy' | 'in' | 'waiting' | 'other'> {
  const link = useGymShop.getState().link;
  if (!link) return 'noLink';
  if (running) return 'busy';
  running = true;
  const stillMine = beginGymJob(link.memberKey);
  try {
    const kept = await readKeptMembership(link.memberId);
    if (!kept || kept.answer.ok || !kept.answer.deskAsk) return 'noAsk';
    if (lastReadAt != null && now - lastReadAt < DESK_ASK_FRONT_EVERY_MS) return 'tooSoon';
    lastReadAt = now;
    const r = await apiDeskRead(link.memberKey);
    if (r === 'waiting' || r === 'offline') return 'waiting';
    await stillMine(); // R-1132: the phone, the account or the gym changed while the desk answered
    if (r === 'in') showVerifiedNote(link.gymName);
    // Keep the new answer (quiet: the card above already showed), so the next front reads nothing more.
    const m = await apiMembership(link.memberKey);
    if (m.ok) await keepMembership(link.memberId, m.data, { quiet: true, stillMine });
    return r === 'in' ? 'in' : 'other';
  } catch (e) {
    if (e instanceof GymJobStopped) {
      lastReadAt = null; // the next front asks again
      return 'other';
    }
    console.warn('[ForgeErr] desk request: the front read failed', e);
    return 'other';
  } finally {
    running = false;
  }
}

/** Started in app/_layout.tsx when the app is 'ready': now, and every time the app comes back to the front. */
export function startDeskAskFront(): () => void {
  void deskAskFrontOnce();
  const sub = AppState.addEventListener('change', (s) => {
    if (s === 'active') void deskAskFrontOnce();
  });
  return () => sub.remove();
}

/** Tests only: a fresh app run. */
export function resetDeskAskFrontForTests(): void {
  lastReadAt = null;
  running = false;
}

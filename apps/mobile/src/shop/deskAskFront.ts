/**
 * R-1099 F445 (design W6): the next open after the desk added her. When the app is ready or comes to the front and the
 * kept membership answer says her "Ask the desk to add me" request waits (`deskAsk`), or a finished join is still saved
 * that never ended (F477: the phone closed the app on its card), one fresh read of it
 * (gymApi.apiDeskRead), at most once a minute. 'in': the Workout tab's "Your {gym} membership is verified." card
 * (shop/verifiedNote.ts; at most once per app run) and the new answer is kept. 'waiting' or offline: nothing (the next
 * front tries again); a slow or failed gym counts as waiting too. 'gone' (join-one-journey F475: the gym removed this
 * join): the phone lets the gym go, and the Gym tab says so. The app stays where it is (it opens on the Workout tab). This is how the iPhone member, who gets
 * no note until F444, learns it.
 */
import { AppState } from 'react-native';

import { forgetJoinedHeld, joinedHeldWaits } from '@/onboarding/gymFirstApi';

import { gymLetGo } from './gymActions';
import { apiDeskRead, apiMembership } from './gymApi';
import { beginGymJob, GymJobStopped } from './gymJob';
import { useGymShop } from './gymStore';
import { keepMembership, readKeptMembership } from './membershipKept';
import { showVerifiedNote, verifiedShown } from './verifiedNote';

/** At most one read a minute (two fronts close together read once). */
export const DESK_ASK_FRONT_EVERY_MS = 60_000;

let lastReadAt: number | null = null;
let running = false;

/** One front: reads only when the kept answer has `deskAsk`, or a finished join still waits (F477). Returns what it did (for tests). Never throws. */
export async function deskAskFrontOnce(now: number = Date.now()): Promise<'noLink' | 'noAsk' | 'tooSoon' | 'busy' | 'in' | 'waiting' | 'gone' | 'other'> {
  const link = useGymShop.getState().link;
  if (!link) return 'noLink';
  if (running) return 'busy';
  running = true;
  // R-1132: the phone was erased, the account changed, or she left or joined another gym while the gym was asked: the answer is not hers any more.
  const stillMine = beginGymJob(link.memberKey);
  try {
    const kept = await readKeptMembership(link.memberId);
    const asked = kept != null && !kept.answer.ok && kept.answer.deskAsk != null;
    // F477: the phone closed the app on her card before the membership was read again: only the saved join knows it.
    if (!asked) {
      // Her card showed already (a tapped note): the finished join is not news for the next scan.
      if (verifiedShown(link.gymName)) await forgetJoinedHeld(link.joinCode);
      if (!(await joinedHeldWaits(link.joinCode))) return 'noAsk';
    }
    if (lastReadAt != null && now - lastReadAt < DESK_ASK_FRONT_EVERY_MS) return 'tooSoon';
    lastReadAt = now;
    const r = await apiDeskRead(link.memberKey);
    await stillMine();
    if (r === 'waiting' || r === 'offline' || r === 'noAnswer') return 'waiting';
    if (r === 'gone') {
      gymLetGo(link.memberKey);
      return 'gone';
    }
    if (r === 'in') {
      // The card also takes an open join page to the Workout tab (inviteLanding.verifiedMeanwhile).
      showVerifiedNote(link.gymName);
      await forgetJoinedHeld(link.joinCode);
    }
    // Keep the new answer (quiet: the card above already showed), so the next front reads nothing more.
    const m = await apiMembership(link.memberKey);
    await stillMine();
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

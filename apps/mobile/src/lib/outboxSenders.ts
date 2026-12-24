/**
 * R-764 (D-46): who sends each kind of work kept in the outbox (lib/outbox.ts), and when the app tries again.
 *
 * Each sender is loaded only when its work is sent, so this file stays light (the background job loads it too).
 *  - 'health-delete': a workout removed from Health Connect (tracker/phone/healthConnect.ts).
 *  - 'help-rating': a "Did this solve it?" tap (lib/feedback.ts).
 *  - 'records-rebuild': records worked out again after a restore, an import Undo or a cloud bring-back
 *    (tracker/services/prRebuild.ts); no limit of tries (a phone can stay full for days), only the outbox's 30 days.
 *  - 'gym-link': a gym link that got no clear answer (R-1140, shop/gymLinkOwed.ts). It is tried only while the app is open.
 *
 * startOutbox (root layout, once the database is open): tries every waiting item at start, when the app comes
 * back to the front and when the internet comes back (each skips the long waits, never within 30 s of the last
 * try), and between those at the item's own next try while the app is open. Keeping an item asks for the Android
 * catch-up job (catchUpSync.ts). Never throws.
 */
import { AppState } from 'react-native';

import { drainOutbox, onOutboxKept, readOutbox, registerOutboxSender } from './outbox';

let registered = false;
/** The kinds registered below. */
const SENT_KINDS: readonly string[] = ['health-delete', 'help-rating', 'records-rebuild', 'gym-link'];

/** Every kind and its sender. Safe to call more than once (the background job calls it too). */
export function registerOutboxSenders(): void {
  if (registered) return;
  registered = true;
  registerOutboxSender('health-delete', async (data) => (await import('@/tracker/phone/healthConnect')).sendHealthRemovals(data));
  registerOutboxSender('help-rating', async (data) => (await import('./feedback')).sendHelpRating(data));
  registerOutboxSender('records-rebuild', async (data) => (await import('@/tracker/services/prRebuild')).sendRecordsRebuild(data));
  registerOutboxSender('gym-link', async (data) => (await import('@/shop/gymLinkOwed')).sendGymLink(data));
}

/** The timer to the next due item while the app is open (at least 30 s, at most an hour away). */
let timer: ReturnType<typeof setTimeout> | null = null;

async function planNextTry(): Promise<void> {
  if (timer) clearTimeout(timer);
  timer = null;
  // Only kinds this build can send: an unknown kind (a newer build's, kept) waits for its own build, never a timer.
  const items = (await readOutbox()).filter((x) => SENT_KINDS.includes(x.kind));
  if (items.length === 0) return;
  const next = Math.min(...items.map((x) => x.nextAt));
  const wait = Math.min(Math.max(next - Date.now(), 30_000), 60 * 60_000);
  timer = setTimeout(() => {
    timer = null;
    void drain(false, 'timer');
  }, wait);
}

async function drain(force: boolean, why: string): Promise<void> {
  try {
    const r = await drainOutbox({ force });
    if (r.sent > 0 || r.dropped > 0) console.log(`[outbox] ${why}: ${r.sent} sent, ${r.dropped} dropped, ${r.left} waiting`);
    await planNextTry();
    const { syncCatchUp } = await import('./catchUpSync');
    await syncCatchUp();
  } catch (e) {
    console.warn(`[ForgeErr] outbox: trying again (${why})`, e);
  }
}

let started = false;

/** Root layout, once the database is open. */
export function startOutbox(): void {
  if (started) return;
  started = true;
  registerOutboxSenders();
  void drain(true, 'start');
  onOutboxKept(() => {
    void planNextTry().catch((e: unknown) => console.warn('[ForgeErr] outbox: planning the next try', e));
    void import('./catchUpSync')
      .then((m) => m.syncCatchUp())
      .catch((e: unknown) => console.warn('[ForgeErr] outbox: asking for the catch-up job', e));
  });
  void (async () => {
    AppState.addEventListener('change', (s) => {
      if (s === 'active') void drain(true, 'back in the app');
    });
    const NetInfo = (await import('@react-native-community/netinfo')).default;
    let reachable = false;
    NetInfo.addEventListener((state) => {
      const now = state.isInternetReachable === true;
      if (now && !reachable) void drain(true, 'internet back');
      reachable = now;
    });
  })().catch((e: unknown) => console.warn('[ForgeErr] outbox: could not start watching', e));
}

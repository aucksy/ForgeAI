/**
 * R-1058 S2 (D28): the upgrade ask's state and its real reads. The rule itself is pure, in upgradeAsk.ts.
 * Asked once per run, after the R-1054 restore gate is open and start-up is ready; the root layout holds the start
 * (the same blank start frame as the restore gate) while it is 'checking'. Phone reads only, never the network; a read
 * that fails or takes longer than CHECK_LIMIT_MS opens the app as before (never a stuck start).
 */
import { create } from 'zustand';

import { upgradeAsk, UPGRADE_SEEN_KEY } from './upgradeAsk';

export type UpgradeView = 'open' | 'checking' | 'ask';

interface UpgradeAskStore {
  view: UpgradeView;
  /** Asked in this run, or the welcome showed in this run (a phone set up just now is never asked). */
  asked: boolean;
}

export const useUpgradeAsk = create<UpgradeAskStore>()(() => ({ view: 'open', asked: false }));

/** At most this long on the blank start frame; then the app opens as before. */
export const CHECK_LIMIT_MS = 3000;

/** Is the ask due now? Once per run, when start-up is ready and the restore gate is open. PURE. */
export function upgradeDue(i: { status: string; restoreOpen: boolean; asked: boolean }): boolean {
  return i.status === 'ready' && i.restoreOpen && !i.asked;
}

/** The welcome showed in this run: never asked in this run (finishing setup must not show the sign-in again). */
export function upgradeWelcomeSeen(): void {
  if (!useUpgradeAsk.getState().asked) useUpgradeAsk.setState({ asked: true, view: 'open' });
}

export async function askUpgrade(canSignIn: boolean): Promise<void> {
  if (useUpgradeAsk.getState().asked) return;
  if (!canSignIn) {
    useUpgradeAsk.setState({ asked: true, view: 'open' });
    return;
  }
  useUpgradeAsk.setState({ asked: true, view: 'checking' });
  const limit = setTimeout(() => {
    if (useUpgradeAsk.getState().view === 'checking') {
      console.warn('[upgrade] the sign-in check took too long; the app opens as before');
      useUpgradeAsk.setState({ view: 'open' });
    }
  }, CHECK_LIMIT_MS);
  try {
    const { getMeta } = await import('@/db');
    const { getStoredAccount } = await import('@/cloud/accountMeta');
    const { profileUnder18 } = await import('@/cloud/copySync');
    const [seen, stored, under18] = await Promise.all([getMeta(UPGRADE_SEEN_KEY), getStoredAccount(), profileUnder18()]);
    const ask = upgradeAsk({
      onboarded: true,
      storedAccount: stored != null,
      // A signed-in phone always holds a stored account: storedAccount already covers it.
      signedIn: stored != null,
      under18,
      canSignIn,
      seen: (seen ?? '') !== '',
      restoreView: 'open',
    });
    if (useUpgradeAsk.getState().view !== 'checking') return;
    if (ask) console.log('[upgrade] used with no account: the sign-in screen shows once, with "Not now"');
    useUpgradeAsk.setState({ view: ask ? 'ask' : 'open' });
  } catch (e) {
    console.warn('[upgrade] could not read the phone; the app opens as before', e);
    useUpgradeAsk.setState({ view: 'open' });
  } finally {
    clearTimeout(limit);
  }
}

/**
 * Leave the upgrade ask. `seen`: "Not now" or a finished sign-in (never asked again on this phone); without it
 * (offline "Start a workout") the next start asks again.
 */
export async function openUpgrade(seen: boolean): Promise<void> {
  useUpgradeAsk.setState({ view: 'open' });
  if (!seen) return;
  try {
    const { setMeta } = await import('@/db');
    await setMeta(UPGRADE_SEEN_KEY, String(Date.now()));
  } catch (e) {
    console.warn('[upgrade] could not save the answer; the next start asks once more', e);
  }
}

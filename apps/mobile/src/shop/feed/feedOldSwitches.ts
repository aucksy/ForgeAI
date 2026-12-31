/**
 * F153: the end of the two switches of the old ranking, at each start of the app and each return to it, until the server said
 * yes (design D3.3).
 *  - "Show my name on my gym's leaderboard" on, or its change not told yet: the day totals go at once, with the name off.
 *  - "Let my gym mates see my workouts" on, or its change not told yet: the server deletes what was shared in the old way.
 * A setting is cleared only after a yes; a failure tries again at the next start or return. The new switch of the feed is not touched.
 */
import { usePhonePrefs } from '@/tracker/phone/phonePrefs';

import { apiMateStop } from '../gymApi';
import { useGymShop } from '../gymStore';
import { pushBoard } from '../leaderboardSync';
import { ageAllows } from '../termsReask';

export interface OldSwitchParts {
  /** The gym key (null: in no gym) and what is still to end. */
  read: () => Promise<{ key: string | null; name: boolean; mates: boolean }>;
  /** True after a yes of the server. */
  nameOff: () => Promise<boolean>;
  matesStop: (key: string) => Promise<boolean>;
  clearName: () => void;
  clearMates: () => void;
}

const real: OldSwitchParts = {
  read: async () => {
    // At the start the phone may not have read its settings and its gym yet.
    if (!usePhonePrefs.persist.hasHydrated()) await usePhonePrefs.persist.rehydrate();
    if (!useGymShop.persist.hasHydrated()) await useGymShop.persist.rehydrate();
    const p = usePhonePrefs.getState();
    return {
      key: useGymShop.getState().link?.memberKey ?? null,
      name: p.showNameOnBoard || p.boardNamePending,
      mates: p.shareWorkoutsWithGym || p.mateSharePending,
    };
  },
  nameOff: async () => {
    // The day totals wait until the age is read (leaderboardSync.ts), and every send of them has the name off.
    await ageAllows();
    return (await pushBoard('setting')) === 'sent';
  },
  matesStop: async (key) => (await apiMateStop(key)).ok,
  clearName: () => {
    usePhonePrefs.getState().setShowNameOnBoard(false);
    usePhonePrefs.getState().setBoardNamePending(false);
  },
  clearMates: () => {
    usePhonePrefs.getState().setShareWorkoutsWithGym(false);
    usePhonePrefs.getState().setMateSharePending(false);
  },
};

/** What is asked right now: a return to the app does not ask a second time. */
const asking = new Set<string>();

async function end(what: string, ask: () => Promise<boolean>, clear: () => void): Promise<void> {
  if (asking.has(what)) return;
  asking.add(what);
  try {
    if (await ask()) clear();
  } catch (e) {
    console.warn(`[feed] the old switch was not ended: ${what}`, e);
  } finally {
    asking.delete(what);
  }
}

/** Called at each start and each return to the app (phoneSync.ts). Never throws. */
export async function endOldSwitches(parts: OldSwitchParts = real): Promise<void> {
  try {
    const { key, name, mates } = await parts.read();
    if (!key) return;
    await Promise.all([
      mates ? end('workouts', () => parts.matesStop(key), parts.clearMates) : null,
      name ? end('name', parts.nameOff, parts.clearName) : null,
    ]);
  } catch (e) {
    console.warn('[feed] the old switches were not read', e);
  }
}

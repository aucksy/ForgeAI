/**
 * R-1206 (F401): the pause of the plan, kept on the phone per member ({ memberId, from, to }), so "Your plan is paused
 * until 9 Nov." shows as soon as the membership card shows, also with no internet. Only MembershipCard writes it.
 * Leave the gym and Erase all data remove it.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

import { GymJobStopped } from './gymJobStopped';
import { planPauseFrom, type PlanPause } from './planRequest';

export const PAUSE_STORAGE_KEY = 'forgeai-plan-pause';

export async function readKeptPause(memberId: string): Promise<PlanPause | null> {
  try {
    const raw = await AsyncStorage.getItem(PAUSE_STORAGE_KEY);
    const v: unknown = raw ? JSON.parse(raw) : null;
    return v && typeof v === 'object' && (v as { memberId?: unknown }).memberId === memberId ? planPauseFrom(v) : null;
  } catch (e) {
    console.warn('[ForgeErr] pause: reading the kept one', e);
    return null;
  }
}

/** `stillMine` (gymJob.beginGymJob, taken before the gym was asked): after an erase or another gym nothing is kept. */
export async function keepPause(memberId: string, pause: PlanPause | null, stillMine: () => Promise<void>): Promise<void> {
  try {
    await stillMine();
    if (pause) await AsyncStorage.setItem(PAUSE_STORAGE_KEY, JSON.stringify({ memberId, from: pause.from, to: pause.to }));
    else await AsyncStorage.removeItem(PAUSE_STORAGE_KEY);
  } catch (e) {
    if (e instanceof GymJobStopped) return; // not a fault: this phone, account or gym changed meanwhile
    console.warn('[ForgeErr] pause: keeping it', e);
  }
}

/**
 * R-1340: what a returning member keeps when her saved profile comes to a new phone: her unit (kg or lb), and the name
 * of the gym that she is in now. The names of the marks (small values in `meta`, an erase takes them all) and the pure
 * rules. Who writes them: unitKeeper.ts, copySync.ts, gymNameFill.ts, dataActions.ts (completeOnboarding), account.ts.
 * PURE.
 */
import type { UnitSystem } from '@/types/models';

/**
 * The unit that she picked in Settings on this phone. 'metric' refuses the saved pounds. Also 'metric' when the copy forgot
 * its records of a profile that it knew (copySync.scanCopy). The setup never sets it: it asks each person.
 */
export const UNIT_PICKED_KEY = 'unit_picked';
/** 'imperial' = the saved copy says pounds; the setting takes it at the next start (unitKeeper.takeWaitingUnit). */
export const UNIT_WAITING_KEY = 'unit_waiting';
/** '1' = the saved profile knows the real unit of this phone; a later 'metric' there is a real choice. */
export const UNIT_SENT_KEY = 'unit_sent';
/** The gym name in Profile that came from the saved copy: she did not type it on this phone. */
export const GYM_NAME_FROM_COPY_KEY = 'gym_name_from_copy';
/** The member id of a gym link that belongs to an earlier account: its name is not written for this account. */
export const GYM_LINK_OF_OTHER_KEY = 'gym_link_of_other';
/** At a sign-out: the member id of the gym link on this phone, or NO_LINK. A link made after it belongs to the next account. */
export const GYM_LINK_AT_SIGN_OUT_KEY = 'gym_link_at_sign_out';
export const NO_LINK = 'none';
/** '1' = the saved profile and the one on this phone met already. It stays when the copy forgets its records. */
export const PROFILE_MET_KEY = 'profile_met';

/** The saved unit as the app knows it. Older versions saved 'metric' for everyone; nothing saved reads the same. */
export function unitOf(saved: string | null | undefined): UnitSystem {
  return saved === 'imperial' ? 'imperial' : 'metric';
}

/**
 * The unit that the setting takes from the saved profile, or null = it stays. Only pounds ever come from there: a saved
 * 'metric' can be an old version that did not know better. `setting` null = the settings could not be read.
 */
export function unitAfterBack(o: { saved: string | null | undefined; setting: UnitSystem | null; picked: boolean }): 'imperial' | null {
  return unitOf(o.saved) === 'imperial' && o.setting !== 'imperial' && !o.picked ? 'imperial' : null;
}

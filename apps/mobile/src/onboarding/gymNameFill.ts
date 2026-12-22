/**
 * R-1081 owner bug (21 Dec 2026, simpleapps108 on the Preview app): a member who joined a gym through the app signs in
 * on a new or cleared phone and goes straight to the Workout tab with no "Welcome back" and no WhatsApp verify.
 *
 * Cause: the server copy knows her gym only from Profile's gym name (`user_profile.gym_name`); the gym link itself
 * (shop/gymStore) is never in the copy. D33 (welcomeBackMark.welcomeBackFrom) opens back mode only when that name is
 * set. But no join path wrote it: not the welcome's "Start training" (its form never sets the gym), not the Gym tab's
 * verify, not a join link or QR, not "gym added you". Only phone sign-in's straight-in and finishing back mode did.
 *
 * Fix: whenever the app is set up and the phone has a gym link, the link's gym name fills Profile's gym name when that
 * box is EMPTY (never over a name she typed or edited). The write goes through the write queue, so the copy sends it
 * like any Profile edit. Leaving a gym keeps the name (D33 then offers the verify step on a new phone). Shared code:
 * Android and iPhone alike.
 */
import { GYM_NAME_MAX } from './form';

export type GymNameFillResult = 'filled' | 'kept' | 'noProfile' | 'none';

export interface GymNameDeps {
  /** The gym link's name on this phone, or null with no link. */
  linkGymName: () => string | null | undefined;
  /** Writes the name only into an EMPTY Profile gym name (one SQL statement: the empty check is in the WHERE). */
  fill: (gymName: string) => Promise<'filled' | 'kept' | 'noProfile'>;
}

/** The gym name to write, or null when there is no usable link name. Spaces tidied, cut to the form's limit. PURE. */
export function gymNameToFill(linkGymName: string | null | undefined): string | null {
  const name = (linkGymName ?? '').trim().replace(/\s+/g, ' ').slice(0, GYM_NAME_MAX).trim();
  return name || null;
}

/** Fills an empty Profile gym name from the gym link. 'none' = no link name. Never throws. */
export async function applyGymName(d: GymNameDeps): Promise<GymNameFillResult> {
  try {
    const name = gymNameToFill(d.linkGymName());
    if (!name) return 'none';
    return await d.fill(name);
  } catch (e) {
    console.warn('[ForgeErr] gym name: could not fill Profile', e);
    return 'none';
  }
}

/** The phone's own parts: the caller gives the gym link's name; the database is loaded only when called. */
export function deviceGymNameDeps(linkGymName: () => string | null | undefined): GymNameDeps {
  return {
    linkGymName,
    fill: async (gymName) => {
      const { enqueueWrite } = await import('@/db/writeQueue');
      const { getDb } = await import('@/db');
      return enqueueWrite(async () => {
        const db = getDb();
        const row = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM user_profile');
        if (!row || row.n === 0) return 'noProfile' as const;
        const r = await db.runAsync("UPDATE user_profile SET gym_name = ? WHERE gym_name IS NULL OR TRIM(gym_name) = ''", [gymName]);
        return r.changes > 0 ? ('filled' as const) : ('kept' as const);
      });
    },
  };
}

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
 *
 * R-1340: a name that came from the saved copy (GYM_NAME_FROM_COPY_KEY: she did not type it on this phone) gives way to
 * the gym that she is in now. Before, a returning member who joined gym B still read her old gym A in Profile.
 */
import { GYM_LINK_OF_OTHER_KEY, GYM_NAME_FROM_COPY_KEY } from '@/cloud/profileKeeps';

import { GYM_NAME_MAX } from './form';

export type GymNameFillResult = 'filled' | 'kept' | 'noProfile' | 'none';

export interface GymNameDeps {
  /** The gym link's name on this phone, or null with no link. */
  linkGymName: () => string | null | undefined;
  /** Writes the name into an EMPTY Profile gym name, or over one that came from the saved copy. Never over one she typed. */
  fill: (gymName: string) => Promise<'filled' | 'kept' | 'noProfile'>;
}

/** The gym name to write, or null when there is no usable link name. Spaces tidied, cut to the form's limit. PURE. */
export function gymNameToFill(linkGymName: string | null | undefined): string | null {
  const name = (linkGymName ?? '').trim().replace(/\s+/g, ' ').slice(0, GYM_NAME_MAX).trim();
  return name || null;
}

/** The rule of `fill`: does the link's name go into Profile, and is it noted as not typed here? PURE. */
export function gymNameWrite(inProfile: string | null, fromCopy: string | null, link: string): 'fill' | 'replace' | 'keep' {
  const now = gymNameToFill(inProfile);
  if (!now) return 'fill';
  return now !== link && now === gymNameToFill(fromCopy) ? 'replace' : 'keep';
}

/** Profile's gym name from the gym link (see `fill`). 'none' = no link name. Never throws. */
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

/**
 * The phone's own parts: the caller gives the gym link's name and its member id; the database is loaded only when
 * called. R-1340: a link of an earlier account writes nothing.
 */
export function deviceGymNameDeps(linkGymName: () => string | null | undefined, linkMember: () => string | null | undefined): GymNameDeps {
  return {
    linkGymName,
    fill: async (gymName) => {
      const { enqueueWrite } = await import('@/db/writeQueue');
      const { getDb, getMeta, setMeta } = await import('@/db');
      return enqueueWrite(async () => {
        const db = getDb();
        const row = await db.getFirstAsync<{ gym_name: string | null }>('SELECT gym_name FROM user_profile LIMIT 1');
        if (!row) return 'noProfile' as const;
        const member = linkMember();
        if (member && member === (await getMeta(GYM_LINK_OF_OTHER_KEY))) return 'kept' as const;
        const write = gymNameWrite(row.gym_name, await getMeta(GYM_NAME_FROM_COPY_KEY), gymName);
        if (write === 'keep') return 'kept' as const;
        await db.withTransactionAsync(async () => {
          await db.runAsync('UPDATE user_profile SET gym_name = ?', [gymName]);
          // Still not a name that she typed: a later change of gym replaces it too.
          if (write === 'replace') await setMeta(GYM_NAME_FROM_COPY_KEY, gymName);
        });
        return 'filled' as const;
      });
    },
  };
}

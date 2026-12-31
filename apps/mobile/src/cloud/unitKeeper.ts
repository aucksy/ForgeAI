/**
 * R-1340: the unit (kg or lb) goes with the member. `useSettings.unitSystem` is what the screens show;
 * `user_profile.unit_system` is its copy for her account. Before, that column was always 'metric', so a new phone showed
 * kg to a member who uses lb. Weights are stored in kg always: no number changes here.
 */
import { getDb, getMeta, setMeta } from '@/db';
import { enqueueWrite } from '@/db/writeQueue';
import type { UnitSystem } from '@/types/models';

import { getStoredAccount } from './accountMeta';
import { unitOf, UNIT_PICKED_KEY, UNIT_SENT_KEY, UNIT_WAITING_KEY } from './profileKeeps';

/** How long to wait for the saved settings before going on without them. Never without an end: the copy waits for this. */
const READY_MS = 3000;

/** The unit that the screens show, or null when the settings of this phone could not be read (in time). Never throws. */
export async function settingNow(): Promise<UnitSystem | null> {
  try {
    const { useSettings } = await import('@/store/settingsStore');
    const p = useSettings.persist;
    if (!p.hasHydrated()) {
      const read = await new Promise<boolean>((resolve) => {
        let off: () => void = () => undefined;
        const timer = setTimeout(() => {
          off();
          resolve(false);
        }, READY_MS);
        off = p.onFinishHydration(() => {
          clearTimeout(timer);
          off();
          resolve(true);
        });
      });
      if (!read) {
        console.warn('[unit] the settings could not be read in time; the unit stays as it is');
        return null;
      }
    }
    return useSettings.getState().unitSystem;
  } catch (e) {
    console.warn('[unit] the settings could not be read; the unit stays as it is', e);
    return null;
  }
}

async function setSetting(u: UnitSystem): Promise<void> {
  const { useSettings } = await import('@/store/settingsStore');
  useSettings.getState().setUnitSystem(u);
}

/** The unit in the profile on this phone, or null with no profile. */
export async function profileUnit(): Promise<UnitSystem | null> {
  const row = await getDb().getFirstAsync<{ unit_system: string | null }>('SELECT unit_system FROM user_profile LIMIT 1');
  return row ? unitOf(row.unit_system) : null;
}

/** Inside a queued job: the profile on this phone says `u`. A row that says it already is not touched. */
export async function writeProfileUnit(u: UnitSystem): Promise<void> {
  await getDb().runAsync('UPDATE user_profile SET unit_system = ? WHERE unit_system IS NOT ?', [u, u]);
}

/**
 * A tap on Settings, "Units": her profile takes the unit too, so the next copy holds it, and no later copy changes it on
 * this phone. The demo and a phone with no profile keep nothing. Never throws: the tap counts on the phone in any case.
 */
export async function keepUnit(u: UnitSystem): Promise<void> {
  try {
    const { isDemoData } = await import('@/onboarding/db/dataActions');
    await enqueueWrite(async () => {
      if ((await isDemoData()) || (await profileUnit()) === null) return;
      await getDb().withTransactionAsync(async () => {
        await writeProfileUnit(u);
        await setMeta(UNIT_PICKED_KEY, u);
        await setMeta(UNIT_WAITING_KEY, '');
      });
    });
  } catch (e) {
    console.warn('[ForgeErr] unit: the picked unit was not written into the profile', e);
  }
}

/**
 * This phone uses pounds, but its profile says kg (each version before this one wrote that): the copy corrects it one
 * time (copySync.ts). The marks first, so a phone with nothing to do never waits for the settings.
 */
export async function unitCorrectionOwed(): Promise<boolean> {
  if ((await getMeta(UNIT_SENT_KEY)) === '1') return false;
  if (!(await getStoredAccount())) return false;
  if ((await profileUnit()) !== 'metric') return false;
  const { isDemoData } = await import('@/onboarding/db/dataActions');
  if (await isDemoData()) return false;
  const setting = await settingNow();
  if (setting === null) return false;
  return setting === 'imperial' || (await getMeta(UNIT_WAITING_KEY)) === 'imperial';
}

/**
 * At a start, before any page shows: pounds that came with her saved copy while the app was open. With a workout in
 * progress it waits for the next start. The mark stays until a start finds the setting in pounds, so a setting that was
 * not saved is written again. Never throws.
 */
export async function takeWaitingUnit(): Promise<void> {
  try {
    if ((await getMeta(UNIT_WAITING_KEY)) !== 'imperial') return;
    const setting = await settingNow();
    if (setting === null) return;
    if (setting === 'imperial') {
      await enqueueWrite(() => setMeta(UNIT_WAITING_KEY, ''));
      return;
    }
    const { workoutInProgress } = await import('@/onboarding/db/dataActions');
    if (await workoutInProgress()) return;
    await setSetting('imperial');
  } catch (e) {
    console.warn('[ForgeErr] unit: the unit of the saved copy was not taken; the next start tries again', e);
  }
}

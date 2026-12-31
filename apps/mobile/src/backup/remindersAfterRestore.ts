/**
 * R-1300: a backup brings "Workout reminders" back switched on, but the phone's own permission does not travel with it.
 * After such a restore, and only once the app is open on the restored data, the member hears when the phone keeps the
 * reminders silent. Android only: reminders.ts knows no block on an iPhone.
 *
 * The app parts are loaded when they are needed, so a restore that brings no reminders loads nothing more.
 */
import type { SettingsBlob } from './backupFormat';

/** In memory only: a restart takes it away, and Settings still shows the block under the reminders' own switch. */
let restoredOn = false;

/** backupSettings.ts apply, for a backup's own settings (never for an Undo): were the reminders on in that file? */
export function noteRestoredReminders(blob: SettingsBlob): void {
  restoredOn = blob['forgeai-phone-prefs']?.remindersOn === true;
}

/** Called by every place that restores, after the app shows the restored data. Speaks at most once. Never throws. */
export async function askAboutRestoredReminders(): Promise<void> {
  if (!restoredOn) return;
  restoredOn = false;
  try {
    const [{ usePhonePrefs }, { useOnboarding }] = await Promise.all([
      import('@/tracker/phone/phonePrefs'),
      import('@/onboarding/store/onboardingStore'),
    ]);
    if (!usePhonePrefs.getState().remindersOn || useOnboarding.getState().status !== 'ready') return;
    const { refreshReminders, remindersBlockedBy } = await import('@/tracker/phone/reminders');
    let by = await remindersBlockedBy();
    if (by === null) return;
    if (by === 'all') {
      // The phone's own question first (once in one run of the app). Allowed: the reminders are set, nothing more to say.
      const { ensureAlertPermission } = await import('@/tracker/services/workoutAlerts');
      await ensureAlertPermission();
      by = await remindersBlockedBy();
      if (by === null) {
        await refreshReminders({ force: true });
        return;
      }
    }
    const { askConfirm, useConfirmStore } = await import('@/components/ui/confirmStore');
    // A new question closes the one that stands there. One from the app's start (the under-18 one) gets its answer first.
    while (useConfirmStore.getState().request) {
      await new Promise<void>((done) => {
        const stop = useConfirmStore.subscribe((s) => {
          if (s.request) return;
          stop();
          done();
        });
      });
    }
    const open = await askConfirm({
      title: 'Your workout reminders are silent', // member-words
      body:
        by === 'all'
          ? 'They were on in your backup, but this phone blocks notifications from MettleUp. Allow them to get your reminders.' // member-words
          : 'They were on in your backup, but “Workout reminders” is off in this phone’s settings. Turn it on to get your reminders.', // member-words
      confirmLabel: 'Open settings',
      cancelLabel: 'Not now',
    });
    if (!open) return;
    // The same pages as the reminders' own row in Settings (PhoneCard.tsx, AlertKindRow.tsx).
    if (by === 'kind' && (await import('@/tracker/services/restCard')).openChannelSettings('workout-reminders')) return;
    (await import('@/tracker/services/restAlertAccess')).openFixFor('off');
  } catch (e) {
    console.warn('[backup] the restored reminders were not checked (Settings shows a block)', e);
  }
}

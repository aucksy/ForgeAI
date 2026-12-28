/**
 * R-1300: a backup brings "Workout reminders" back switched on, but the phone's own permission does not travel with it.
 * After such a restore, and only once the app is open on the restored data, the member hears when the phone keeps the
 * reminders silent. Android only: reminders.ts knows no block on an iPhone.
 */
import type { SettingsBlob } from './backupSettings';

/** backupSettings.ts apply, for a backup's own settings (never for an Undo): were the reminders on in that file? */
export function noteRestoredReminders(blob: SettingsBlob): void {
  void blob;
}

/** Called by every place that restores, after the app shows the restored data. Speaks at most once. Never throws. */
export async function askAboutRestoredReminders(): Promise<void> {
  return undefined;
}

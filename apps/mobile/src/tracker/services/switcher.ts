/**
 * Audit Phase 4 (point 6): the app a switcher picked on the welcome screen ("Coming from Hevy or
 * Strong?"). The welcome screen shows before the app's screens exist, so the choice is kept here
 * and Home opens the import once it first shows. PURE (this session only).
 */
export type SwitchApp = 'hevy' | 'strong';

let pending: SwitchApp | null = null;

/** Welcome: open the import for this app once the member is in (null = not now). */
export function choosePendingImport(app: SwitchApp | null): void {
  pending = app;
}

/** Home: the app chosen on the welcome screen, once. */
export function takePendingImport(): SwitchApp | null {
  const app = pending;
  pending = null;
  return app;
}

/**
 * The card's line under "Coming from Hevy or Strong?". PURE.
 * R-910 (owner approved the words, 5 Dec 2026): one true line for everyone. The old second sentence
 * for members not signed in (R-598) was untrue: a gym member's gym gets daily totals without any sign-in,
 * and the phone's own backup may hold a copy. `signedIn` is no longer read (kept so callers need no change).
 */
export function switcherLine({
  later,
  selected,
}: {
  /** Welcome: the import opens after "Start training". */
  later: boolean;
  selected: SwitchApp | null;
  /** No longer used (R-910). */
  signedIn?: boolean;
}): string {
  if (later) {
    return selected
      ? `Your ${selected === 'hevy' ? 'Hevy' : 'Strong'} workouts and routines come in right after you tap Start training.`
      : 'Bring your workouts, records and routines with you. Pick your app; it opens right after you start.';
  }
  return 'Bring your workouts, records and routines into MettleUp.';
}

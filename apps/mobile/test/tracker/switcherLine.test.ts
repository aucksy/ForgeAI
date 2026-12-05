/**
 * The Workout tab's "Coming from Hevy or Strong?" card line. R-598 (16 Nov 2026) showed "Everything stays on
 * this phone." to members not signed in; R-910 (owner approved, 5 Dec 2026) replaced it with one true line for
 * everyone (a gym member's gym gets daily totals without sign-in, and the phone's backup may hold a copy).
 */
import { describe, expect, it } from 'vitest';

import { switcherLine } from '@/tracker/services/switcher';

describe('the import card line (R-910)', () => {
  it('one true line, whatever the account state', () => {
    for (const signedIn of [false, true, undefined]) {
      const line = switcherLine({ later: false, selected: null, signedIn });
      expect(line).toBe('Bring your workouts, records and routines into MettleUp.');
      expect(line).not.toContain('on this phone');
    }
  });

  it('the welcome screen words are unchanged either way', () => {
    for (const signedIn of [true, false]) {
      expect(switcherLine({ later: true, selected: null, signedIn })).toBe(
        'Bring your workouts, records and routines with you. Pick your app; it opens right after you start.',
      );
      expect(switcherLine({ later: true, selected: 'strong', signedIn })).toBe(
        'Your Strong workouts and routines come in right after you tap Start training.',
      );
    }
  });
});

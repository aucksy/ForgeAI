/**
 * R-1060 (whole run 49411933271, U-M2): a "From Hevy / Strong" pick on the welcome is remembered ONCE for the
 * landing tab after "Start training", even after the Workout tab took the pick to open the import.
 */
import { describe, expect, it } from 'vitest';

import { choosePendingImport, takeImportChosen, takePendingImport } from '@/tracker/services/switcher';

describe('R-1060 the welcome import pick and the landing tab', () => {
  it('a pick is still known after the Workout tab took it, and only once', () => {
    choosePendingImport('hevy');
    expect(takePendingImport()).toBe('hevy');
    expect(takeImportChosen()).toBe(true);
    expect(takeImportChosen()).toBe(false);
  });

  it('Must NOT: a pick taken back (or never made) keeps her off the Workout tab rule', () => {
    choosePendingImport('strong');
    choosePendingImport(null);
    expect(takeImportChosen()).toBe(false);
    expect(takePendingImport()).toBe(null);
  });
});

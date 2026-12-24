/**
 * F438 part B, tasks 9.3, 9.4 and 9.6 (still-works checks for named neighbours, 19 Dec 2026).
 * 9.3/9.4: the F186 guide card "Make your first routine" is no longer drawn on the Workout tab (owner pick A,
 * 18 Dec 2026), so no flow can tap it. 9.6: every short button word in narrowWindow.ts belongs to a long label that
 * a buttonLabel caller really draws (the Finish sheet's "Save as routine and finish" included).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

const src = (p: string): string => readFileSync(join(__dirname, '../../src', p), 'utf8');

describe('F438 part B neighbours', () => {
  it('9.3: the Workout tab never draws the F186 guide card', () => {
    const tab = src('tracker/components/WorkoutRoutines.tsx');
    expect(tab).not.toContain('<FirstRoutineCard');
  });

  it('9.6: each short word in narrowWindow.ts has its long label drawn by a buttonLabel caller', () => {
    const lib = src('tracker/lib/narrowWindow.ts');
    const block = lib.slice(lib.indexOf('const SHORT'), lib.indexOf('};', lib.indexOf('const SHORT')));
    const longs = [...block.matchAll(/^\s*'([^']+)':\s*'[^']+',/gm)].map((m) => m[1]);
    expect(longs).toContain('Save as routine and finish');
    const callers = ['app/session/active.tsx', 'app/session/add-exercise.tsx', 'app/session/pick.tsx', 'tracker/components/FinishSheet.tsx']
      .map(src)
      .join('\n');
    for (const long of longs) expect(callers, long).toContain(`'${long}'`);
  });
});

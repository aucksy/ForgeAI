// F438 brainstorm (owner, 19 Dec 2026: "we are mixing two different journeys"): the 2 Routines-section options are
// drawn only when the QA-only switch asks for them; members always get today's layout ('now').
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { useLabLayout } from '../../src/tracker/store/labLayoutStore';

const routines = readFileSync(join(__dirname, '../../src/tracker/components/WorkoutRoutines.tsx'), 'utf8');
const qaPlan = readFileSync(join(__dirname, '../../src/app/qa-plan.tsx'), 'utf8');

describe('F438 brainstorm layouts', () => {
  it("starts at today's layout", () => {
    expect(useLabLayout.getState().layout).toBe('now');
  });

  it('is set only by the QA link, in QA builds', () => {
    expect(qaPlan).toContain('if (p.layout && isQaPlanBuild()) {');
  });

  it('keeps one whole Routines section: folders only after "See all", the closed card after the section in b', () => {
    expect(routines).toContain("const tidy = lab !== 'now' && !active && bodySize === 'short' && allRoutines.length >= 1;");
    expect(routines).toContain('{tidy && !showAll ? null : folders == null && loadFailed ? (');
    expect(routines).toContain('{bodyAfter ? <BodyPartCard size="closed" onNext={onPickNext} onStartEmpty={onStartEmpty} /> : null}');
  });
});

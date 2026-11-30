/**
 * R-708 (item 22, 30 Nov 2026): the own-exercises limit pop-up and the line above Name on New exercise say the same
 * words, and the pop-up heading fits the sheet's two title lines on a 360 dp phone with large text. It used to be
 * cut to "You have made 7 exercises of your own. ..." (R-702 G5, owner run 46349261782, rel-r702-02-limit-popup):
 * at text 1.3 the two lines held about 37 characters, so the reason after it was lost.
 */
import { describe, expect, it, vi } from 'vitest';

const asked = vi.hoisted(() => ({ last: null as null | { title: string; body?: string; confirmLabel: string; cancelLabel?: string } }));

vi.mock('@/components/ui/confirmStore', () => ({
  askConfirm: async (o: { title: string; body?: string; confirmLabel: string; cancelLabel?: string }) => {
    asked.last = o;
    return false;
  },
}));
vi.mock('@/plan/memberPlanStore', () => ({ canUseNow: () => false }));
vi.mock('@/cloud/limitsFlag', () => ({ reachedLimit: async () => true }));
vi.mock('@/db', () => ({ getDb: () => ({ getFirstAsync: async () => ({ n: 9 }) }) }));

import * as W from '@/plan/planWords';

/** What two heading lines hold at 360 dp, text 1.3 (measured on rel-r702-02: "exercises of your own. ..." filled one). */
const TWO_LINES = 37;

describe('R-708: the own-exercises pop-up heading', () => {
  it('is only the count, short enough for two lines', () => {
    expect(W.lockedTitle('ownExercises')).toBe('You have 7 exercises of your own');
    expect(W.lockedTitle('ownExercises').length).toBeLessThanOrEqual(TWO_LINES - 4);
  });

  it('names the real count, never under the limit', () => {
    expect(W.lockedTitle('ownExercises', 9)).toBe('You have 9 exercises of your own');
    expect(W.lockedTitle('ownExercises', 3)).toBe('You have 7 exercises of your own');
    expect(W.lockedTitle('ownExercises', null)).toBe('You have 7 exercises of your own');
    expect(W.lockedTitle('ownExercises', Number.NaN)).toBe('You have 7 exercises of your own');
  });

  it('the limit and where more are move to the body; the other pop-ups keep theirs', () => {
    expect(W.lockedBody('ownExercises')).toBe(
      // R-721: "On Basic", and routines are no longer promised free (Basic keeps 4 of your own).
      'On Basic you can have 7, so this one is not saved. More are part of MettleUp Plus. "Not now" keeps what you typed. Your workouts and history stay free, and nothing is deleted. Members of a gym that uses MettleUp get every feature free.',
    );
    expect(W.lockedBody('ownExercises')).toContain(`"${W.NOT_NOW}"`);
    for (const f of ['watch', 'olderCharts', 'weightSuggestions', 'calculators'] as const) expect(W.lockedBody(f)).toBe(W.LOCKED_BODY);
    expect(W.lockedBody('ownExercises')).not.toMatch(/upgrade|premium/i);
  });

  it('family guard: no locked heading grows past today; the four still over two lines are written down on R-708', () => {
    const today: Record<string, number> = { watch: 47, olderCharts: 52, weightSuggestions: 51, calculators: 41 };
    for (const [f, max] of Object.entries(today)) expect(W.lockedTitle(f as 'watch').length).toBeLessThanOrEqual(max);
  });
});

describe('R-708: the line above Name and the pop-up say the same', () => {
  it('the line is the heading plus the limit, word for word', async () => {
    const { ownLimitWords } = await import('@/tracker/ownLimitNote');
    for (const n of [7, 9, 12]) expect(ownLimitWords(n)).toBe(`${W.lockedTitle('ownExercises', n)}. On Basic you can have 7.`);
  });

  it('the pop-up on Save gets the count, its heading and its body', async () => {
    const { explainLimit } = await import('@/cloud/limitsPrompt');
    const { ownExercisesNow } = await import('@/tracker/ownLimitNote');
    await explainLimit('customExercises', () => undefined, await ownExercisesNow());
    expect(asked.last).toEqual({
      title: 'You have 9 exercises of your own',
      body: W.lockedBody('ownExercises'),
      confirmLabel: 'See your plan', // R-721: the lock pop-ups open the Plan page
      cancelLabel: 'Not now',
    });
  });

  it('"See MettleUp Plus" still opens the Plus screen (item 22d: the form passes its router push)', async () => {
    const { readFileSync } = await import('node:fs');
    const { resolve } = await import('node:path');
    const form = readFileSync(resolve(__dirname, '../../src/app/library/new.tsx'), 'utf8');
    expect(form).toMatch(/explainLimit\('customExercises', \(\) => router\.push\('\/plus'\), await ownExercisesNow\(\)\)/);
  });

  it('the line is read again when the plan changes, so it goes once Plus is bought (R-702 G5 review)', async () => {
    const { readFileSync } = await import('node:fs');
    const { resolve } = await import('node:path');
    const form = readFileSync(resolve(__dirname, '../../src/app/library/new.tsx'), 'utf8');
    expect(form).toMatch(/const access = useMemberAccess\(\);/);
    expect(form).toMatch(/if \(editId \|\| access\.all\) \{\s*setLimitNote\(null\);/);
    expect(form).toMatch(/\}, \[editId, access\.all, access\.why\]\);/);
  });
});

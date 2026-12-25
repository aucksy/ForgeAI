/**
 * R-1287 (task 1.7, design 3.4): one notice for each visit to the Workout tab. After the first picture nothing comes in
 * above Up next: a late or a more important notice waits for the next visit, a closed one leaves its place empty. The
 * answer to a tap, a verified membership, a stopped backup and "added you as a member" show at once.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const phone = vi.hoisted(() => ({ front: [] as ((s: string) => void)[] }));
vi.mock('react', async (original) => ({ ...(await original<object>()), ...(await import('../helpers/hookScreen')).hooks }));
vi.mock('expo-router', async () => {
  const { hooks } = await import('../helpers/hookScreen');
  return { useFocusEffect: (run: () => () => void) => hooks.useEffect(run, [run]) };
});
vi.mock('react-native', () => ({
  AppState: {
    addEventListener: (_: string, f: (s: string) => void) => {
      phone.front.push(f);
      return { remove: () => undefined };
    },
  },
}));
vi.mock('@/db', () => ({ getMeta: async () => null, setMeta: async () => undefined }));
vi.mock('@/db/writeQueue', () => ({ enqueueWrite: async (f: () => Promise<void>) => f() }));

import { useHeldValue } from '@/lib/useHeldValue';
import { useNoticeForVisit, useVisitOpen } from '@/lib/useNoticeForVisit';
import { useVisit } from '@/lib/useVisit';
import { AT_ONCE, noticeForVisit, pickNotice, type NoticeKind } from '@/lib/workoutNotices';

import { fakeClock, type FakeClock } from '../helpers/fakeClock';
import { hookScreen, type HookScreen } from '../helpers/hookScreen';

type Wants = Partial<Record<NoticeKind, boolean>>;
const DAY = '2026-12-26';
let clock: FakeClock;
beforeEach(() => {
  phone.front = [];
  clock = fakeClock();
});
afterEach(() => clock.stop());

describe('noticeForVisit', () => {
  const at = (o: Partial<Parameters<typeof noticeForVisit>[0]>) => noticeForVisit({ picked: null, held: null, open: true, heldStillWants: false, ...o });
  it('before the first picture: the one that is picked', () => {
    expect(at({ picked: 'whatsNew', open: false })).toBe('whatsNew');
    expect(at({ picked: 'planEnds', held: 'watch', heldStillWants: true, open: false })).toBe('planEnds');
    expect(at({ picked: null, held: 'watch', heldStillWants: true, open: false })).toBeNull();
  });
  it('late: nothing comes in', () => expect(at({ picked: 'whatsNew' })).toBeNull());
  it('a more important one later: the one on screen stays', () => {
    expect(at({ picked: 'planEnds', held: 'watch', heldStillWants: true })).toBe('watch');
  });
  it('closed: no other takes its place', () => expect(at({ picked: 'backup', held: 'whatsNew' })).toBeNull());
  it('the link answer, verified, backup stopped and gym added you show at once', () => {
    expect([...AT_ONCE].sort()).toEqual(['backupStopped', 'gymAdded', 'link', 'verified']);
    for (const picked of AT_ONCE) {
      expect(at({ picked })).toBe(picked);
      expect(at({ picked, held: 'watch', heldStillWants: true })).toBe(picked);
    }
  });
});

/** The tab's own order: visit, picture, notices. The test says when the first picture is drawn. */
function tab(first: { wants?: Wants; inHand?: boolean } = {}) {
  const now = { wants: first.wants ?? ({} as Wants), rest: null as string | null | undefined, drawnVisit: 0, inHand: first.inHand ?? false, line: false };
  const screen: HookScreen<{ visit: number; notice: NoticeKind | null; line: boolean }> = hookScreen(() => {
    const visit = useVisit();
    const open = useVisitOpen({ visit, drawn: visit > 0 && now.drawnVisit === visit, inHand: now.inHand });
    const notice = useNoticeForVisit({ picked: pickNotice(now.wants, now.rest, DAY), wants: now.wants, open });
    const line = useHeldValue(now.line, { open });
    return { visit, notice, line };
  });
  const set = async (p: Partial<typeof now>): Promise<void> => {
    Object.assign(now, p);
    screen.again();
    await clock.settle();
  };
  const app = (s: string): void => phone.front.forEach((f) => f(s));
  return {
    screen,
    set,
    draw: () => set({ drawnVisit: screen.now().visit }),
    away: async (ms: number) => {
      app('background');
      await clock.advance(ms);
      app('active');
      await clock.settle();
    },
  };
}

describe('on the tab', () => {
  it('ready in time: part of the first picture; late: the next visit', async () => {
    const t = tab({ wants: { watch: true } });
    await clock.settle();
    await t.draw();
    expect(t.screen.now().notice).toBe('watch');
    await t.set({ wants: { watch: true, setupGuess: true } });
    expect(t.screen.now().notice).toBe('watch');
    await t.away(60_000);
    await t.draw();
    expect(t.screen.now().notice).toBe('setupGuess');
  });
  it('late, then away for 59 seconds: nothing comes; 60 seconds: part of that first picture', async () => {
    const t = tab();
    await clock.settle();
    await t.draw();
    await t.set({ wants: { whatsNew: true }, line: true });
    expect(t.screen.now()).toMatchObject({ notice: null, line: false });
    await t.away(59_000);
    expect(t.screen.now()).toMatchObject({ visit: 1, notice: null, line: false });
    await t.away(60_000);
    expect(t.screen.now()).toMatchObject({ visit: 2, notice: null, line: false });
    await t.draw();
    expect(t.screen.now()).toMatchObject({ visit: 2, notice: 'whatsNew', line: true });
  });
  it('a later visit changes in one step, with its picture', async () => {
    const t = tab({ wants: { watch: true } });
    await clock.settle();
    await t.draw();
    await t.away(60_000);
    await t.set({ wants: { watch: true, whatsNew: true } });
    expect(t.screen.now().notice).toBe('watch');
    await t.draw();
    expect(t.screen.now().notice).toBe('whatsNew');
  });
  it('closed: its place stays empty until the next visit, but a verified membership still shows', async () => {
    const t = tab({ wants: { whatsNew: true, planEnds: true } });
    await clock.settle();
    await t.draw();
    await t.set({ wants: { planEnds: true }, rest: DAY });
    expect(t.screen.now().notice).toBeNull();
    await t.set({ wants: { planEnds: true, verified: true } });
    expect(t.screen.now().notice).toBe('verified');
    await t.set({ wants: { planEnds: true } });
    expect(t.screen.now().notice).toBeNull();
    await t.away(60_000);
    await t.draw();
    expect(t.screen.now().notice).toBe('planEnds');
  });
  it('an open workout: nothing comes in above Resume when the rest of the page comes; the next visit shows it', async () => {
    const t = tab({ inHand: true });
    await clock.settle();
    await t.set({ wants: { whatsNew: true }, line: true });
    await t.draw();
    expect(t.screen.now()).toMatchObject({ notice: null, line: false });
    await t.set({ wants: { whatsNew: true, backupStopped: true } });
    expect(t.screen.now().notice).toBe('backupStopped');
    await t.set({ wants: { whatsNew: true } });
    expect(t.screen.now().notice).toBeNull();
    await t.away(60_000);
    expect(t.screen.now()).toMatchObject({ visit: 2, notice: 'whatsNew', line: true });
    await t.draw();
    expect(t.screen.now().notice).toBe('whatsNew');
  });
  it('the workout is known a moment after the notice: both are in the same picture', async () => {
    const t = tab({ wants: { whatsNew: true } });
    await clock.settle();
    await t.set({ inHand: true });
    await t.set({ wants: { whatsNew: true, setupGuess: true } });
    expect(t.screen.now().notice).toBe('whatsNew');
  });
});

describe('the wiring [source-text check]', () => {
  const src = (p: string): string => readFileSync(join(__dirname, '../../src', p), 'utf8').replace(/\r\n/g, '\n');
  const tabSrc = src('app/(tabs)/workout.tsx');
  it('the tab holds the picked notice and the update line for the visit, also under an open workout', () => {
    expect(tabSrc).toContain('const visitOpen = useVisitOpen({ visit, drawn, inHand });');
    expect(tabSrc).toContain('notice: useNoticeForVisit({ picked, wants: allWants, open: visitOpen }),');
    expect(tabSrc).toContain('<UpdateLine open={visitOpen} ready={view.above} />');
    expect(src('components/UpdateLine.tsx')).toContain('const shows = useHeldValue(ready && line != null, { open: visitOpen });');
  });
  it('"Monday’s workout" is held too; an offer that is not true any more goes at once', () => {
    const card = src('tracker/components/NotSavedCard.tsx');
    expect(card).toContain('const remembered = useHeldValue(answer.found, { open, now: answer.asked || answer.found == null });');
    expect(src('tracker/components/WorkoutRoutines.tsx')).toContain('open={drawn}');
  });
  it('the video row takes its count from the first round, and not the count of before the workout', () => {
    expect(src('tracker/services/workoutFirstView.ts')).toMatch(/getMeta\(MERGE_PENDING_KEY\)[\s\S]*getWorkoutCounts\(day\)/);
    expect(tabSrc).toContain('if (inHand) oldCounts.current = counts;');
    expect(tabSrc).toContain('<FirstWorkoutVideo active={inHand} counts={counts === oldCounts.current ? null : counts} />');
    expect(src('tracker/components/FirstWorkoutVideo.tsx')).not.toMatch(/useState|useFocusEffect|setTimeout/);
  });
});

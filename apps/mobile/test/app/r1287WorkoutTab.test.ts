/**
 * R-1287 (task 1.5): the Workout tab only draws what `workoutTabView` says (r1287TabView.test.ts proves the decision),
 * and Resume and Discard work while the saved workout still opens.
 * [source-text check] No test draws the page; the films and UAT do.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

const src = (p: string): string => readFileSync(join(__dirname, '../../src', p), 'utf8').replace(/\r\n/g, '\n');
const tab = src('app/(tabs)/workout.tsx');
const routines = src('tracker/components/WorkoutRoutines.tsx');
const part = (s: string, from: string, to: string): string => {
  const at = s.indexOf(from);
  expect(at, from).toBeGreaterThan(-1);
  return s.slice(at, s.indexOf(to, at) + to.length);
};
const inOrder = (s: string, ...words: string[]): void => {
  let at = -1;
  for (const w of words) {
    const next = s.indexOf(w, at + 1);
    expect(next, w).toBeGreaterThan(at);
    at = next;
  }
};

describe('the tab reads in one round and draws one decision', () => {
  it('all parts come from workoutReads, with a kept place for Up next, the way to start and the routines', () => {
    expect(tab).toContain("useFirstView(workoutReads(day, guests.tipAsk), { visit, placeKeys: ['up', 'kinds', 'folders', 'restDay']");
    for (const own of ['getTodayPlan(', 'recentRoutineIds(', 'getWorkoutCounts(', 'getPlanNow', 'readPlanGoal', 'readNoticeRestDay']) expect(tab).not.toContain(own);
  });
  it('each card is behind a field of TabView', () => {
    expect(tab).toContain("{view.upNext === 'grey' ? <Skeleton width=\"100%\" height={176} radius={radius.lg} /> : null}");
    expect(tab).toContain("{view.upNext === 'card' && card.kind !== 'none' ? (\n            <UpNextCard");
    expect(tab).toContain("{view.upNext === 'card' && card.discard ? <DangerLink");
    expect(tab).toContain("today: view.card === 'plan' ? today : null,");
    expect(tab).toContain('{view.savedCard ? <SavedWorkoutCard');
    expect(tab).toContain('const notice = view.notice;');
    expect(tab).toContain('<GymWodCard hidden={!view.wod}');
    expect(tab).toContain("view.bodyPart === 'nothing' ? null : fullCard ? 'full' : 'slim'");
    const list = part(tab, '<WorkoutRoutines', '/>\n\n');
    for (const p of ['routines={view.routines}', 'bodyPart={view.bodyPart}', "loadFailed={view.routines === 'failed'}", 'folders={data.folders}', 'savedFrom={', 'onRetry={']) expect(list).toContain(p);
  });
  it('a list that was read before stays when a later read fails', () => {
    expect(tab).toContain("folders: data.folders ? 'ok' : answers.folders");
  });
  it('a change made on the page reads everything again, and the cards with their own read follow a new day', () => {
    expect(tab).toMatch(/if \(tick > 0\) reread\(\);\n {2}\}, \[tick, reread\]\);/);
    expect(tab).toContain("const fresh = Number(day.replace(/-/g, '')) + tick;");
    expect(tab.match(/refreshKey=\{fresh\}/g)).toHaveLength(2);
  });
  it('a held "Save as routine" is made at each visit, and the list is read again only when one was made', () => {
    inOrder(tab, 'makePendingRoutine().then((made) => {', 'if (!made) return;', 'forgetWorkoutFolders();', 'setTick(');
  });
});

describe('the workout that still opens', () => {
  it('counts as open: no gym workout, no body-part card and no first-workout video', () => {
    expect(tab).toContain('const inHand = active || opening != null;');
    expect(tab).toContain('active={inHand}\n');
    expect(tab).toContain('<FirstWorkoutVideo active={inHand}');
    expect(tab).toContain("countsLine: opening ? '' : countsLine");
  });
  it('Resume: an open workout at once; else it hurries before the guard, waits, and opens only a workout', () => {
    const f = part(tab, 'const onResume = ', '\n  };\n');
    inOrder(f, '.active) {', 'goActive();', 'hurryRestore();', 'runGuarded(', 'startGuard,', 'setSettling(true);', 'await hydrate();', '.active) goActive();', 'else setTick(', 'setSettling(false);');
    expect(tab).toMatch(/action === 'resume'\) \{\n {6}onResume\(\);/);
  });
  it('Discard: hurries, waits for the workout, then throws it away; a failure frees the buttons', () => {
    const f = part(tab, 'const discardNow = ', '\n  };\n');
    inOrder(f, 'setSettling(true);', 'hurryRestore();', 'await hydrate();', 'await discard();', 'setTick(', 'catch (e)', 'finally {', 'setSettling(false);');
    expect(tab.match(/\bdiscard\(\)/g)).toHaveLength(1);
    expect(tab).toContain('if (ok) void discardNow();');
  });
  it('both buttons are off meanwhile', () => {
    expect(tab).toContain('starting={starting || settling || (leaving && startTapped.current)}');
    expect(tab).toContain('disabled={settling}');
    expect(src('tracker/components/UpNextCard.tsx')).toContain("loading={starting && (primary.action === 'start' || primary.action === 'resume')}");
  });
});

describe('the routines part', () => {
  it('has no first read of its own', () => {
    for (const own of ['getWorkoutFolders', 'readSavedFrom', 'takePendingRoutineSave', 'readWithRetry', 'useRereadWhenFailed']) expect(routines).not.toMatch(new RegExp(`\\b${own}\\b`));
  });
  it('before the page: only the heading with its new-folder button', () => {
    expect(routines).toContain("const buttons = routines === 'nothing' ? null : (");
    expect(routines).toContain("routines === 'nothing' ? null : <View");
    expect(routines).toContain("wait={routines === 'nothing' || routines === 'bars'}");
  });
  it('a body-part card whose size is not known yet keeps a grey place', () => {
    expect(routines).toContain("{!active && bodyPart === 'grey' && !bodySize ? <Skeleton width=\"100%\" height={176} radius={radius.lg} /> : null}");
  });
  it('a dragged order stays while its save runs, and goes when the save fails', () => {
    expect(routines).toContain('if (savingOrder.current === 0) setLocalFolders(null);');
    const f = part(routines, 'const saveOrder = ', '\n  };\n');
    inOrder(f, 'setLocalFolders(next);', 'savingOrder.current += 1;', 'savingOrder.current -= 1;', 'changed();', 'savingOrder.current -= 1;', 'setLocalFolders(null);', "failed('Could not save the new order')(e);");
    expect(routines).toContain('saveOrder([...lead,');
    expect(routines).toContain('() => reorderRoutines(order)');
  });
});

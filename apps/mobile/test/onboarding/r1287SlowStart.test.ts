/**
 * R-1287 (task 1.13, design 5.3): a start-up that gives no answer. After 15 seconds the page says that MettleUp is still
 * starting. "Try again" joins the start that still runs: the database is never opened a second time meanwhile (a slow
 * upgrade may still be writing). When start-up answers, the app opens by itself, or the page of a failed start shows.
 *
 * Real SQLite (sql.js) and the real store, as startup.test.ts.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/store/chatStore', () => ({ useChat: { getState: () => ({ load: async () => undefined }) } }));
vi.mock('@/store/dashboardStore', () => ({ useDashboard: { getState: () => ({ refresh: async () => undefined }) } }));
vi.mock('@/tracker/store/activeWorkoutStore', () => ({ useActiveWorkout: { getState: () => ({ discard: async () => undefined }) } }));
vi.mock('@/tracker/store/restTimerStore', () => ({ useRestTimer: { getState: () => ({ skip: () => undefined }) } }));
vi.mock('@/tracker/store/trackerPrefsStore', () => ({ useTrackerPrefs: { getState: () => ({ setBodyFigure: () => undefined }) } }));
vi.mock('@/tracker/phone/phoneSync', () => ({ phoneAfterErase: async () => undefined }));

import { START_SLOW_MS } from '@/lib/firstView';
import { bootMessage, bootSlowMessage, joinStart, SLOW_RETRY_BUSY_MS } from '@/onboarding/bootFailure';

import { fakeClock } from '../helpers/fakeClock';
import { bootRealApp, uninstallRealDb } from '../helpers/realDb';

afterEach(() => uninstallRealDb());

describe('the words', () => {
  it('say what happens, that nothing is lost, and what to do', () => {
    expect(bootSlowMessage()).toEqual({
      title: 'MettleUp is still starting',
      body: 'This is taking longer than usual. Your workouts are still on this phone. If MettleUp does not open, close it fully, then open it again.',
    });
  });
});

/** A start whose database does not open until `answer` or `fail`. */
async function hangingStart() {
  const db = await bootRealApp();
  await bootRealApp({ db, startup: false }); // a relaunch: fresh modules on the same file
  const { useOnboarding } = await import('@/onboarding/store/onboardingStore');
  let opens = 0;
  let closes = 0;
  db.closeAsync = async () => void (closes += 1);
  let answer: () => void = () => undefined;
  let fail: (e: Error) => void = () => undefined;
  (globalThis as Record<string, unknown>).__forgeaiOpenDatabase = () => {
    opens += 1;
    return new Promise((yes, no) => {
      answer = () => yes(db);
      fail = no;
    });
  };
  const state = () => useOnboarding.getState();
  return { state, opens: () => opens, closes: () => closes, answer: () => answer(), fail: (e: Error) => fail(e) };
}

describe('"Try again" while the first start still runs', () => {
  it('joins it: the database is opened one time; the button is free after 10 s; an answer after 20 s opens the app', async () => {
    const s = await hangingStart();
    const clock = fakeClock();
    try {
      const run = s.state().start();
      await clock.advance(START_SLOW_MS);
      expect(s.state().status).toBe('loading');
      let free = 0;
      void joinStart(s.state().retry).then(() => (free += 1));
      await clock.advance(SLOW_RETRY_BUSY_MS - 1);
      expect(free).toBe(0);
      await clock.advance(1);
      expect(free).toBe(1);
      void joinStart(s.state().retry).then(() => (free += 1));
      await clock.settle();
      expect([s.opens(), s.closes(), s.state().status]).toEqual([1, 0, 'loading']);
      s.answer();
      await run;
      await clock.settle();
      expect(['ready', 'welcome']).toContain(s.state().status);
      expect([s.opens(), free]).toEqual([1, 2]);
    } finally {
      clock.stop();
    }
  });

  it('an error after 20 s: the page of a failed start, with its own Try again that opens the database anew', async () => {
    const s = await hangingStart();
    const run = s.state().start();
    void joinStart(s.state().retry);
    s.fail(new Error('unable to open database file'));
    await run;
    expect(s.state().status).toBe('error');
    expect(bootMessage(s.state().bootError!).title).toBe('MettleUp could not start');
    const again = [s.state().retry(), s.state().retry()]; // a double tap
    await new Promise((r) => setTimeout(r, 20));
    expect(s.opens()).toBe(2);
    s.answer();
    await Promise.all(again);
    expect([s.opens(), s.state().bootError]).toEqual([2, null]);
  });

  it('a retry that throws still frees the button', async () => {
    await joinStart(async () => {
      throw new Error('no');
    });
  });
});

/** [source-text check] No test draws these; the film with a start that hangs and UAT do. */
describe('the page', () => {
  const src = (p: string): string => readFileSync(join(__dirname, '../../src', p), 'utf8').replace(/\r\n/g, '\n');
  const layout = src('app/_layout.tsx');
  const page = src('onboarding/components/BootErrorScreen.tsx');
  it('15 s without an answer: the page shows and the fonts count as failed; an answer takes the page away', () => {
    expect(layout).toContain('const ready = (fontsLoaded || fontsLate) && status !== \'loading\' && themeReady;');
    expect(layout).toMatch(/if \(ready\) \{\n {6}setStartSlow\(false\);\n {6}return undefined;\n {4}\}\n {4}const t = setTimeout\(\(\) => \{\n {6}setFontsLate\(true\);\n {6}setStartSlow\(true\);\n {4}\}, START_SLOW_MS\);\n {4}return \(\) => clearTimeout\(t\);\n {2}\}, \[ready\]\);/);
    expect(layout.indexOf('}, START_SLOW_MS);')).toBeLessThan(layout.indexOf('splash.current.set(splashNow)'));
    expect(layout).toMatch(/if \(!ready && startSlow\)[\s\S]{0,260}<BootErrorScreen slow \/>/);
    expect(layout).toContain('if (!ready) return <View style={{ flex: 1, backgroundColor: color.bg }} />;');
  });
  it('one button only; the page of a failed start keeps "Save my data file" and "Details"', () => {
    expect(page).toContain('slow ? bootSlowMessage() : bootMessage(failure)');
    expect(page).toContain('await (slow ? joinStart(retry) : retry());');
    expect(page).toContain('{slow ? null : <GhostButton label={saving ? \'Preparing your file…\' : \'Save my data file\'}');
    expect(page).toMatch(/\{slow \? null : \(\n {10}<Pressable\n[\s\S]*testID="boot-error-screen-details"/);
  });
});

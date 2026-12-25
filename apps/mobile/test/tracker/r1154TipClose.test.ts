/**
 * R-1154 part 2 (F352): every tip in the box of an exercise can be closed with an X, stays closed for that exercise in
 * every workout, and comes back with the "i". The rules and the keys are design.md X1 to X10.
 */
import fs from 'node:fs';
import path from 'node:path';

import { describe, expect, it, vi } from 'vitest';

// The pretend storage of the phone. Every native package is ONE stub in the cloud run (vitest.config.ts), so this mock
// answers for all of them: the storage works, and any other native call still throws.
vi.mock('@react-native-async-storage/async-storage', () => {
  const fixed: Record<string, unknown> = {
    getItem: async () => null,
    setItem: async () => undefined,
    removeItem: async () => undefined,
  };
  const stub: unknown = new Proxy(
    {},
    {
      has: () => true,
      get(_t, k) {
        if (k === 'default') return stub;
        if (k === '__esModule') return true;
        if (k === 'then' || typeof k === 'symbol') return undefined;
        if (k in fixed) return fixed[k];
        return () => {
          throw new Error(`native ${String(k)} in a unit test`);
        };
      },
    },
  );
  return stub as Record<string, unknown>;
});

import { SETTINGS_KEYS } from '@/backup/backupFormat';
import type { ProgressionTarget } from '@/tracker/engine/progression';
import { boxHead, boxNews, whyText, type Why } from '@/tracker/lib/kgTarget';
import { cleanClosedTips, splitTips, tipBox, tipKey, withClosed } from '@/tracker/lib/tipClose';

const read = (p: string): string => fs.readFileSync(path.join(__dirname, '../../src', p), 'utf8');
const text = (w: Why): string => whyText(w, (kg) => `${kg} kg`);

const BREAK8: Why = { kind: 'break', weeks: 8, lighter: true };
const EXTRA1: Why = { kind: 'extra', sets: [1], most: 1 };
const STEP: Why = { kind: 'stepBack', text: 'You did under 8 reps in 2 workouts in a row, so the weight goes down.' };

/** One reason of every kind, with the key of the table X3. A kind missing here fails the type check. */
const KINDS: { [K in Why['kind']]: [Extract<Why, { kind: K }>, string] } = {
  break: [{ kind: 'break', weeks: 8, lighter: true }, 'break:8'],
  stepBack: [{ kind: 'stepBack', text: 'x' }, 'stepBack'],
  heavier: [{ kind: 'heavier' }, 'heavier'],
  said: [{ kind: 'said', text: 'x' }, 'said:B1:none'],
  notAbove: [{ kind: 'notAbove', todaySets: 2, lastSets: 3 }, 'notAbove'],
  cannotReach: [{ kind: 'cannotReach' }, 'cannotReach'],
  counting: [{ kind: 'counting' }, 'counting'],
  again: [{ kind: 'again', sets: [2], goals: [10] }, 'again'],
  extra: [{ kind: 'extra', sets: [1], most: 1 }, 'extra'],
  held: [{ kind: 'held', sets: [3] }, 'held'],
  catchUp: [{ kind: 'catchUp', sets: [2, 3], most: 2 }, 'catchUp'],
  liftUp: [{ kind: 'liftUp', sets: [3], weightKg: 40 }, 'liftUp'],
};
const all = Object.values(KINDS) as [Why, string][];
type T = Parameters<typeof tipKey>[1];
const B1 = { rule: 'B1' as ProgressionTarget['rule'], easy: false, version: null } as T;

/** The box of 3 working sets, none done, with these keys closed. */
const box = (why: Why[], closed: string[] = [], o: Partial<Parameters<typeof tipBox>[3]> = {}, t: T = B1) =>
  tipBox(why, closed, t, { workingSets: 3, doneSets: [], finished: false, seenKey: null, ...o }, text);

describe('X3: a tip is the same tip by its key, never by its words', () => {
  it('each of the 12 kinds has its key', () => {
    for (const [w, key] of all) expect(tipKey(w, B1)).toBe(key);
  });
  it('the app knows 12 kinds; a 13th turns this red until it has a key and a row in the table', () => {
    const src = read('tracker/lib/kgTarget.ts');
    const type = src.slice(src.indexOf('export type Why ='), src.indexOf('export interface KgPlan {'));
    const kinds = [...type.matchAll(/\| \{ kind: '(\w+)'/g)].map((m) => m[1]);
    expect(kinds).toHaveLength(12);
    expect([...kinds].sort()).toEqual(Object.keys(KINDS).sort());
  });
  it('the words of an easy week, and a version tip by its rule and its version', () => {
    const said: Why = { kind: 'said', text: 'x' };
    expect(tipKey(said, { easy: true } as T)).toBe('easy');
    expect(tipKey(said, { rule: 'B1easy', version: { kind: 'easier', id: 'ex-9', name: 'Assisted Pull-Up' } } as unknown as T)).toBe('said:B1easy:ex-9');
    expect(tipKey(said, null)).toBe('said::none');
  });
});

describe('F352: the X closes a tip, the "i" brings it back', () => {
  it('every kind of tip can be closed: it goes, and the box has the "i"', () => {
    for (const [w, key] of all) {
      const whole = { ...w, ...('sets' in w ? { sets: [1, 2, 3], ...(w.kind === 'again' ? { goals: [10, 10, 10] } : {}) } : {}) } as unknown as Why;
      const open = box([whole]);
      expect(open.notes).toEqual([text(whole)]);
      expect(open.showI).toBe(false);
      expect(open.openKeys).toEqual([key]);
      const shut = box([whole], open.openKeys);
      expect(shut.notes).toEqual([]);
      expect(shut.more).toEqual([]);
      expect(shut.showI).toBe(true);
      // Still and in the accent colour: nothing new waits behind it.
      expect(shut.state).toBe('seen');
      // The "i" takes these keys out again.
      expect(shut.closedKeys).toEqual([key]);
    }
  });
  it('a tip with other words but the same key stays closed; a new week count shows again', () => {
    expect(box([{ kind: 'stepBack', text: 'other words' }], ['stepBack']).notes).toEqual([]);
    expect(box([BREAK8], ['break:8']).notes).toEqual([]);
    expect(box([{ kind: 'break', weeks: 7, lighter: true }], ['break:8']).notes).toEqual(['Back after 7 weeks, so a lighter start.']);
    expect(box([{ kind: 'heavier' }], ['break:8']).notes).toHaveLength(1);
  });
  it('one tip closed, a new one open: the new one shows, and the "i" too', () => {
    const b = box([BREAK8, { kind: 'cannotReach' }], ['break:8']);
    expect(b.notes).toEqual([text({ kind: 'cannotReach' })]);
    expect(b.showI).toBe(true);
    expect(b.openKeys).toEqual(['cannotReach']);
    expect(b.closedKeys).toEqual(['break:8']);
  });
  it('reasons that together cover every set: closing one never hides the new other one behind the "i"', () => {
    const b = box([EXTRA1, { kind: 'liftUp', sets: [2, 3], weightKg: 40 }], ['extra']);
    expect(b.notes).toEqual(['Sets 2 and 3 reached the top of their range, so they move up to 40 kg.']);
    expect(b.more).toEqual([]);
  });
  it('the order stays, open and closed apart', () => {
    const s = splitTips([BREAK8, EXTRA1, STEP], ['extra'], B1);
    expect(s.open).toEqual([BREAK8, STEP]);
    expect(s.closed).toEqual([EXTRA1]);
  });
});

describe('X6: a reason about some sets only waits behind the "i"', () => {
  it('closed it waits; the X on it needs no saved key', () => {
    const b = box([EXTRA1]);
    expect(b.notes).toEqual([]);
    expect(b.more).toEqual(['Set 1 gets an extra rep so the total beats previous.']);
    expect(b.showI).toBe(true);
    expect(b.waits).toBe(true);
    expect(b.state).toBe('standout');
    expect(b.openKeys).toEqual([]);
  });
  it('a tip is open while a reason about one set waits: the X closes the tip, the "i" opens the reason', () => {
    const b = box([STEP, EXTRA1]);
    expect(b.notes).toEqual([text(STEP)]);
    expect(b.more).toHaveLength(1);
    expect(b.showI).toBe(true);
    expect(b.openKeys).toEqual(['stepBack']);
    const shut = box([STEP, EXTRA1], b.openKeys, { seenKey: b.key });
    expect(shut.notes).toEqual([]);
    expect(shut.more).toHaveLength(1);
    expect(shut.showI).toBe(true);
    expect(shut.state).toBe('seen');
  });
  it('a closed tip alone leaves nothing waiting, so a later reason never arrives already open', () => {
    expect(box([BREAK8], ['break:8']).waits).toBe(false);
  });
  it('a closed reason whose sets are all done is history: no "i" for it; the finished box has none', () => {
    expect(box([EXTRA1], ['extra']).showI).toBe(true);
    expect(box([EXTRA1], ['extra'], { doneSets: [1] }).showI).toBe(false);
    const done = box([BREAK8, STEP], ['break:8'], { finished: true, doneSets: [1, 2, 3] });
    expect(done.showI).toBe(false);
    expect(done.notes).toEqual([]);
  });
});

describe('the tip was the only line of the box', () => {
  it('an easy week keeps its short line', () => {
    const t = { action: 'hold', easy: true };
    const shut = box([{ kind: 'said', text: 'Easy week: half the sets.' }], ['easy'], {}, { easy: true } as T);
    expect(shut.showI).toBe(true);
    expect(boxHead(boxNews(t, '60 kg · 8', false, true), shut.notes)).toEqual({ head: 'This is an easy week.', notes: [], note: false });
  });
  it('a version tip keeps its short line', () => {
    const t = { action: 'hold', logType: 'reps_only', version: { kind: 'harder' as const } };
    const why: Why[] = [{ kind: 'said', text: "You did 65, 40. That's plenty: try Pistol Squat next." }];
    const shut = box(why, box(why).openKeys);
    expect(boxHead(boxNews(t, 'Try a harder version', false, true), shut.notes).head).toBe('Try a harder version');
  });
  it('with no short line to say, the card draws the Target line, so the box and its "i" never go', () => {
    expect(boxNews({ action: 'hold', countingChanged: true }, '60 kg · 8', false, true)).toBeNull();
    expect(read('tracker/components/ExerciseLogCard.tsx')).toContain('(plainHead.head ?? (boxed.showI ? line : null))');
  });
});

describe('X4: where it is kept', () => {
  it('a bad saved value is empty; good keys stay, once each, at most the 5 newest', () => {
    for (const bad of [null, undefined, 'x', 4, ['a']]) expect(cleanClosedTips(bad)).toEqual({});
    expect(cleanClosedTips({ a: ['heavier', 3, '', 'heavier', null], b: 'heavier', c: [], '': ['x'] })).toEqual({ a: ['heavier'] });
    expect(cleanClosedTips({ a: ['1', '2', '3', '4', '5', '6'] })).toEqual({ a: ['2', '3', '4', '5', '6'] });
  });
  it('a key closed again is the newest', () => {
    expect(withClosed([], ['a'])).toEqual(['a']);
    expect(withClosed(['a', 'b'], ['a'])).toEqual(['b', 'a']);
    expect(withClosed(['1', '2', '3', '4', '5'], ['6'])).toEqual(['2', '3', '4', '5', '6']);
  });
  it('close and open on one exercise; another exercise stays as it was', async () => {
    const { useTrackerPrefs } = await import('@/tracker/store/trackerPrefsStore');
    const now = () => useTrackerPrefs.getState();
    expect(now().closedTips).toEqual({});
    now().closeTips('pull-up', ['said:B1easy:ex-9']);
    now().closeTips('squat', ['stepBack', 'heavier']);
    now().closeTips('', ['stepBack']);
    now().closeTips('row', []);
    expect(now().closedTips).toEqual({ 'pull-up': ['said:B1easy:ex-9'], squat: ['stepBack', 'heavier'] });
    now().openTips('squat', ['stepBack']);
    expect(now().closedTips).toEqual({ 'pull-up': ['said:B1easy:ex-9'], squat: ['heavier'] });
    now().openTips('squat', ['heavier']);
    now().openTips('bench', ['heavier']);
    expect(now().closedTips).toEqual({ 'pull-up': ['said:B1easy:ex-9'] });
  });
  it('a saved value is read through cleanClosedTips, and the backup carries it', () => {
    expect(read('tracker/store/trackerPrefsStore.ts')).toContain('closedTips: cleanClosedTips(p.closedTips),');
    expect(SETTINGS_KEYS['forgeai-tracker-prefs']).toContain('closedTips');
  });
});

describe('X8 and X10: the card', () => {
  const card = read('tracker/components/ExerciseLogCard.tsx');
  const from = card.indexOf('R-1154 (X8): the box is a plain View');
  const drawn = card.slice(from, card.indexOf('R-308: a stuck lift asks first', from));
  const totals = drawn.indexOf('testID={`target-box-${exercise.name}`}');
  /** The View that holds the totals block closes here: nothing after it is inside the accessible block. */
  const totalsEnd = drawn.indexOf('{/* The totals block ends here. */}');

  it('the box is a plain View: no press, no label and not accessible', () => {
    expect(from).toBeGreaterThan(0);
    const box = drawn.slice(drawn.indexOf('<View'), drawn.indexOf('>\n', drawn.indexOf('<View')));
    expect(box).toContain('backgroundColor: color.surfaceSunken');
    for (const no of ['accessible', 'accessibilityLabel', 'onPress', 'testID']) expect(box).not.toContain(no);
    expect(card).not.toContain('Tap for why');
  });
  it('the X and the "i" are buttons beside the accessible blocks, with their spoken words', () => {
    expect(card).toContain('testID={`target-tip-close-${name}`}');
    expect(card).toContain('accessibilityLabel="Close this tip"');
    expect(drawn).toContain('testID={`target-tip-open-${exercise.name}`}');
    expect(drawn).toContain('accessibilityLabel="Show the tip again"');
    expect(totals).toBeGreaterThan(0);
    expect(totalsEnd).toBeGreaterThan(totals);
    const inside = drawn.slice(totals, totalsEnd);
    expect(inside).not.toContain('<Pressable');
    expect(inside).not.toContain('<TipClose');
    expect(inside).not.toContain('<WhyIcon');
  });
  it('the "i" stands at the bottom right, on the done line, which has room for it only while it shows', () => {
    const i = drawn.slice(totalsEnd, drawn.indexOf('testID={`target-tip-open-${exercise.name}`}'));
    expect(i).toContain("position: 'absolute', right: 0, bottom: 0");
    expect(drawn.slice(totals, totalsEnd)).toContain('paddingRight: showI ? 32 : 0');
  });
  it('the bar stands outside the accessible block and is hidden from a screen reader', () => {
    const bar = drawn.indexOf('testID={`target-bar-${exercise.name}`}');
    expect(bar).toBeGreaterThan(drawn.indexOf('testID={`target-tip-open-${exercise.name}`}'));
    expect(drawn.slice(totalsEnd, bar)).toContain('importantForAccessibility="no-hide-descendants"');
  });
  it('the tips are spoken in their own block, and Switch stands under its open tip', () => {
    expect(drawn).toContain("accessible accessibilityLabel={tipLines.join(' ')}");
    expect(drawn.indexOf('{showSwitch && version ? (')).toBeGreaterThan(drawn.indexOf('testID={`target-reason-${exercise.name}`}'));
  });
});

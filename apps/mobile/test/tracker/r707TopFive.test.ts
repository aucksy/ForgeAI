/**
 * R-707 (fix queue top 5, the owner's own finds on the live workout screen, 30 Nov 2026).
 *
 * F223: the rest time button must look like a button (it was a grey outline with grey words, like a label).
 * F251 (O-08): a reason about the WHOLE exercise is one note in the box at the top, never an "i" on every set;
 *       a set carries an "i" only when that set alone is the exception.
 * F252 (O-09): the text behind the "i" says only why; it never lists the suggested sets and weights again
 *       (the set rows show them).
 * F253 (O-10): every "i" looks different open and closed.
 * F255 (O-12): a finished exercise (every working set ticked) and its done sets say each thing once: no plan
 *       reasons, no marks, no "i" left over from before the sets were done.
 *
 * Written before the fix: every test is it.fails until the build lands, then flipped to it.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import * as kgMod from '@/tracker/lib/kgTarget';
import * as restMod from '@/tracker/lib/restButton';
import type { Why } from '@/tracker/lib/kgTarget';

// Until the build lands these helpers do not exist: typed here so the type check stays green meanwhile.
interface Future {
  boxWhy(
    why: readonly Why[],
    o: { workingSets: number; doneSets: readonly number[]; finished: boolean; canSwitch: boolean; seenKey: string | null },
    text: (w: Why) => string,
  ): { notes: string[]; more: string[]; marks: number[]; showI: boolean; state: 'plain' | 'standout' | 'seen'; key: string };
  infoLook(state: 'plain' | 'standout' | 'seen', open: boolean): { disc: string; glyph: string; border: string };
}
const kg = kgMod as unknown as typeof kgMod & Future;
const rest = restMod as unknown as typeof restMod & { restButtonLook(custom: boolean): { fill: string; border: string; ink: string } };

const src = (p: string) => readFileSync(join(__dirname, '../../src', p), 'utf8');
const text = (w: Why) => kg.whyText(w, (k) => `${k} kg`);
const box = (why: Why[], o: Partial<{ workingSets: number; doneSets: number[]; finished: boolean; canSwitch: boolean; seenKey: string | null }> = {}) =>
  kg.boxWhy(why, { workingSets: 3, doneSets: [], finished: false, canSwitch: false, seenKey: null, ...o }, text);

describe('F251: an "i" on a set only when that set alone is the exception', () => {
  it.fails('a reason for the whole exercise is a note, with no "i" and no set marks', () => {
    const b = box([{ kind: 'heavier', lower: true }]);
    expect(b.notes).toEqual(['Heavier weight, so the target total is lower than your previous total.']);
    expect(b.more).toEqual([]);
    expect(b.marks).toEqual([]);
    expect(b.showI).toBe(false);
  });
  it.fails('a reason about every working set is a note too (no "i" on every set)', () => {
    const b = box([{ kind: 'extra', sets: [1, 2, 3], most: 1 }]);
    expect(b.notes).toHaveLength(1);
    expect(b.marks).toEqual([]);
    expect(b.showI).toBe(false);
  });
  it.fails('reasons that together cover every set are notes, not marks', () => {
    const b = box([
      { kind: 'liftUp', sets: [1, 2], weightKg: 12 },
      { kind: 'extra', sets: [3], most: 1 },
    ]);
    expect(b.marks).toEqual([]);
    expect(b.notes).toHaveLength(2);
  });
  it.fails('a reason about some sets marks only those sets and sits behind the "i"', () => {
    const b = box([
      { kind: 'liftUp', sets: [3], weightKg: 12 },
      { kind: 'extra', sets: [1], most: 1 },
    ]);
    expect(b.marks).toEqual([1, 3]);
    expect(b.notes).toEqual([]);
    expect(b.more).toEqual(['Set 3 reached the top of its range, so it moves up to 12 kg.', 'Set 1 gets an extra rep so the total beats previous.']);
    expect(b.showI).toBe(true);
    expect(b.state).toBe('standout');
  });
  it.fails('once opened, the same reasons are "seen"; a new one stands out again', () => {
    const why: Why[] = [{ kind: 'catchUp', sets: [3, 4], most: 1 }];
    const first = kg.boxWhy(why, { workingSets: 4, doneSets: [1, 2], finished: false, canSwitch: false, seenKey: null }, text);
    expect(first.marks).toEqual([3, 4]);
    const seen = kg.boxWhy(why, { workingSets: 4, doneSets: [1, 2], finished: false, canSwitch: false, seenKey: first.key }, text);
    expect(seen.state).toBe('seen');
    const next = kg.boxWhy([{ kind: 'catchUp', sets: [4], most: 2 }], { workingSets: 4, doneSets: [1, 2, 3], finished: false, canSwitch: false, seenKey: first.key }, text);
    expect(next.state).toBe('standout');
  });
  it.fails('a switch to another version keeps the "i" (it opens the switch), plain', () => {
    const b = box([], { canSwitch: true });
    expect(b.showI).toBe(true);
    expect(b.state).toBe('plain');
  });
});

describe('F252: the "i" says only why, never the plan again', () => {
  it.fails('a normal day has nothing behind an "i", so no "i"', () => {
    const b = box([]);
    expect(b.showI).toBe(false);
    expect(b.notes).toEqual([]);
    expect(b.more).toEqual([]);
  });
  it.fails('the box no longer draws the "Suggested:" plan line or the plan told again in italics', () => {
    const card = src('tracker/components/ExerciseLogCard.tsx');
    expect(card).not.toMatch(/Suggested: \{line\}/);
    expect(card).not.toMatch(/\{reasonShown\}/);
  });
});

describe('F253: every "i" shows whether it is open', () => {
  it.fails('open is a solid disc with a light "i"; closed is not, in every state', () => {
    for (const s of ['plain', 'standout', 'seen'] as const) {
      const open = kg.infoLook(s, true);
      const closed = kg.infoLook(s, false);
      expect(open.disc).toBe('solid');
      expect(open.glyph).toBe('onAccent');
      expect(closed.disc).not.toBe('solid');
      expect(closed.glyph).not.toBe('onAccent');
    }
  });
  it.fails('every "i" that opens text uses the one icon (the box, section headings, the easy-week note, the muscle tip)', () => {
    for (const f of ['tracker/components/ExerciseLogCard.tsx', 'tracker/components/InfoHeading.tsx', 'tracker/components/EasyWeekNote.tsx', 'tracker/components/MuscleTipNote.tsx']) {
      expect(src(f)).toMatch(/<WhyIcon\b/);
      expect(src(f)).not.toMatch(/<Glyph name="info"/);
    }
  });
});

describe('F255: a finished exercise says each thing once', () => {
  it.fails('every working set ticked: no reasons, no marks, no "i"', () => {
    const b = box([{ kind: 'break', weeks: 7, lighter: true }, { kind: 'extra', sets: [2], most: 1 }], { finished: true, doneSets: [1, 2, 3] });
    expect(b.notes).toEqual([]);
    expect(b.more).toEqual([]);
    expect(b.marks).toEqual([]);
    expect(b.showI).toBe(false);
  });
  it.fails('a done set loses its mark; the open set keeps it', () => {
    const b = box([{ kind: 'liftUp', sets: [1, 3], weightKg: 12 }], { doneSets: [1] });
    expect(b.marks).toEqual([3]);
  });
});

describe('F223: the rest time button looks like a button', () => {
  it.fails('filled like the card\'s other round buttons, a firm edge, dark words (accent when chosen for this exercise)', () => {
    expect(rest.restButtonLook(false)).toEqual({ fill: 'surfaceRaised', border: 'borderStrong', ink: 'ink' });
    expect(rest.restButtonLook(true)).toEqual({ fill: 'surfaceRaised', border: 'accent', ink: 'accent' });
  });
});

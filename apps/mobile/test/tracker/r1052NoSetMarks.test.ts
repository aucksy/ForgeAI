/**
 * R-1052 (owner, 14 Dec 2026: "yes remove those i marks on set numbers"). The small orange "i" on a set number
 * (R-576's per-set why-mark, testID set-why-<exercise>-<set>) is gone. Set numbers only: the "i" on the target box
 * above the sets stays and still opens the reason, and each reason names its sets ("Set 3 ...").
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import * as kg from '@/tracker/lib/kgTarget';
import type { Why } from '@/tracker/lib/kgTarget';

const src = (p: string) => readFileSync(join(__dirname, '../../src', p), 'utf8');
const text = (w: Why) => kg.whyText(w, (k) => `${k} kg`);

describe('R-1052: no "i" on set numbers', () => {
  it('a set row draws no why-mark and takes no why props', () => {
    const row = src('tracker/components/SetRow.tsx');
    expect(row).not.toContain('set-why-');
    expect(row).not.toMatch(/\bwhyMark\b/);
    expect(row).not.toMatch(/\bonOpenWhy\b/);
    expect(row).not.toContain('aims this way');
  });
  it('the exercise card passes no mark to its set rows', () => {
    const card = src('tracker/components/ExerciseLogCard.tsx');
    expect(card).not.toMatch(/\bwhyMark=/);
    expect(card).not.toMatch(/\bonOpenWhy=/);
    expect(card).not.toMatch(/\bmarkedSets\b/);
  });
});

describe('R-1052: the "i" on the target box stays', () => {
  it('the box still draws its WhyIcon (in the button target-tip-open-<exercise>) when it has something behind it, and opens it', () => {
    const card = src('tracker/components/ExerciseLogCard.tsx');
    // R-1154 (X8): the "i" is a button of its own beside the words; a tap on the box itself does nothing.
    expect(card).toMatch(/\{showI \? \(\s*<Pressable\s*onPress=\{openAllTips\}/);
    // The name stands on the button alone: an iPhone hides a name inside a button (tap lint R-874).
    expect(card).toMatch(/testID=\{`target-tip-open-\$\{exercise\.name\}`\}\s*>[^<]*<WhyIcon state=\{iconState\} open=\{false\} \/>/);
  });
  it('a reason about some sets only still gives the box its "i", and its words name the set', () => {
    const b = kg.boxWhy([{ kind: 'liftUp', sets: [3], weightKg: 12 }], { workingSets: 3, doneSets: [], finished: false, closedTips: false, seenKey: null }, text);
    expect(b.showI).toBe(true);
    expect(b.state).toBe('standout');
    expect(b.more).toEqual(['Set 3 reached the top of its range, so it moves up to 12 kg.']);
  });
  it('a reason about the whole exercise stays a plain note with no "i" (unchanged)', () => {
    const b = kg.boxWhy([{ kind: 'heavier', lower: true }], { workingSets: 3, doneSets: [], finished: false, closedTips: false, seenKey: null }, text);
    expect(b.showI).toBe(false);
    expect(b.notes).toHaveLength(1);
  });
});

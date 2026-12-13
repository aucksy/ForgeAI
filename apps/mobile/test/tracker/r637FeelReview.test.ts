/**
 * R-637 G5 feel review (30 Nov 2026), findings a-g on the exercise card's second row and its rest button.
 * (a, the menu's "Body part" line, is pinned in auditC1LiveWorkout.test.ts "R-637: the ••• menu".)
 * Each test here fails on the code before these fixes.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { restChoiceSelected, restGridTimes, supersetRestOf } from '@/tracker/lib/restButton';
import { NAME_KEEP_WHOLE, shownSourceText } from '@/tracker/lib/previousSource';
import { REST_CHOICES } from '@/tracker/services/restRules';

const read = (p: string): string => readFileSync(join(__dirname, '../..', p), 'utf8').replace(/\r\n/g, '\n');
const NB = String.fromCharCode(0xa0);
const EN = String.fromCharCode(0x2002);
/** The places a line may break: the plain spaces left in it. */
const breaks = (s: string): string[] => s.split(' ');

describe('R-637 G5 (b): the Previous line never splits the workout name', () => {
  it('"Previous: 22 Feb · Push A" can break only after "Previous:" and after "·"', () => {
    const shown = shownSourceText('Previous: 22 Feb · Push A');
    expect(breaks(shown)).toEqual(['Previous:', `22${NB}Feb${NB}·`, `Push${NB}A`]);
    // The same letters as the plain line: only the spaces changed.
    expect(shown.split(NB).join(' ')).toBe('Previous: 22 Feb · Push A');
  });
  it('the year stays with its day; a line without a name keeps the day whole', () => {
    expect(breaks(shownSourceText('Previous: 3 Oct 2025 · Legs B'))).toEqual(['Previous:', `3${NB}Oct${NB}2025${NB}·`, `Legs${NB}B`]);
    expect(breaks(shownSourceText('Previous: 21 Nov'))).toEqual(['Previous:', `21${NB}Nov`]);
  });
  it('a long name keeps at least its last two words together (no word alone on a line)', () => {
    const name = 'Upper Body Strength Day';
    expect(name.length).toBeGreaterThan(NAME_KEEP_WHOLE);
    const parts = breaks(shownSourceText(`Previous: 22 Feb · ${name}`));
    expect(parts.slice(2)).toEqual(['Upper', 'Body', `Strength${NB}Day`]);
  });
  it('anything else is drawn as it is', () => {
    expect(shownSourceText('Something else')).toBe('Something else');
  });
  it('the card draws the held-together line; what it says aloud is unchanged', () => {
    const card = read('src/tracker/components/ExerciseLogCard.tsx');
    expect(card).toContain('{shownSourceText(sourceLine.text)}');
    expect(card).not.toMatch(/\{sourceLine\.text\}/);
    expect(card).toContain('accessibilityLabel={sourceLine.spoken}');
  });
});

describe('R-637 G5 (c): every superset card shows the rest that really runs, after the round', () => {
  const ex = (key: string, supersetGroup: number | null, restSec: number | null) => ({ key, supersetGroup, restSec });
  // Round 2 (review items 1-2): a round rest picked in this workout (`roundRestSec`) comes first; with none, the
  // last exercise's own rest. r637FeelReview2.test.ts pins the rest that runs to the same rule.
  it('the round rest is the last exercise\'s own rest (its tick ends the round), the same on every card', () => {
    const list = [ex('a', null, 120), ex('b', 1, null), ex('c', 1, 30), ex('d', null, null)];
    expect(supersetRestOf(list, 'b')).toEqual({ keys: 'b\nc', restSec: 30 });
    expect(supersetRestOf(list, 'c')).toEqual({ keys: 'b\nc', restSec: 30 });
  });
  it('the last exercise on the default: the round rests the default (null)', () => {
    expect(supersetRestOf([ex('b', 2, 45), ex('c', 2, null)], 'b')).toEqual({ keys: 'b\nc', restSec: null });
  });
  it('not a superset (or one left alone): no round rest, the card shows its own', () => {
    const list = [ex('a', null, 120), ex('b', 3, 60)];
    expect(supersetRestOf(list, 'a')).toBeNull();
    expect(supersetRestOf(list, 'b')).toBeNull();
    expect(supersetRestOf(list, 'zzz')).toBeNull();
  });
  it('the card: "Round rest 0:30", spoken "Rest timer after each round 0:30. Change", set for every exercise', () => {
    const card = read('src/tracker/components/ExerciseLogCard.tsx');
    expect(card).toContain('useShallow((s) => supersetRestOf(s.exercises, exercise.key))');
    expect(card).toContain("const restWord = roundRest ? 'Round rest' : 'Rest';");
    expect(card).toContain('`Rest timer after each round ${fmtRest(restSec)}. Change`');
    expect(card).toContain("'Rest timer after each round off. Change'");
    expect(card).toContain('const ownRest = roundRest ? roundRest.restSec : (exercise.restSec ?? null);');
    // The picker: its own title and line for a superset. Round 2 (review item 2): the choice is the superset's
    // round rest in this workout (setRoundRest); no exercise's saved rest changes.
    expect(card).toContain("title={roundRest ? 'Rest after each round' : 'Rest timer'}");
    expect(card).toContain('`For Superset ${supersetLabel(group)} in this workout. Each exercise keeps its own rest.`');
    expect(card).toContain('setRoundRest(exercise.key, sec);');
    expect(card).toContain('void pickRestSec(exercise.key, sec, restSavedLine({ sec, defaultSec: defaultRest })).then((kept) => {');
  });
});

describe('R-637 G5 (d): the rest picker shows one choice per time', () => {
  // Round 3 (F5): one cell per time, the default's own time included and marked "Default" (no second "Default ·
  // 1:30" row, and no hole in the grid).
  it('with a default of 1:30 there is one 1:30, and it is the default\'s cell', () => {
    expect(restGridTimes(90).filter((s) => s === 90)).toHaveLength(1);
    expect(restGridTimes(90)).toHaveLength(REST_CHOICES.length - 1);
    expect(restGridTimes(0)).not.toContain(0);
  });
  it('a default that is not in the list takes its place; no default (Profile) shows every time', () => {
    expect(restGridTimes(75)).toContain(75);
    expect(restGridTimes(undefined)).toEqual(REST_CHOICES.filter((s) => s > 0));
  });
  it('no own rest: the default\'s cell is the chosen one; an own rest of another time is that time', () => {
    expect(restChoiceSelected(90, null, 90)).toBe(true);
    expect(restChoiceSelected(60, 60, 90)).toBe(true);
    expect(restChoiceSelected(90, 60, 90)).toBe(false);
  });
  it('the picker uses them, and an own rest in the list is never called "Custom"', () => {
    const sheet = read('src/tracker/components/RestPickerSheet.tsx');
    expect(sheet).toContain("restGridRows([...restGridTimes(defaultSec), 'custom' as const], columns)");
    expect(sheet).not.toContain('{REST_CHOICES.map(');
    expect(restChoiceSelected('custom', 120, 90)).toBe(false);
    expect(restChoiceSelected('custom', 165, 90)).toBe(true);
  });
});

describe('R-637 G5 (e): no menu word breaks mid-word at the largest text', () => {
  const sheet = read('src/tracker/components/TrackerSheet.tsx');
  // Round 2 (review item 6): only the card's ••• menu uses this row (MenuRow); every other sheet keeps the shared one.
  const row = sheet.slice(sheet.indexOf('export function MenuRow'), sheet.indexOf('export function TrackerSheet'));
  it('the card menu has its own row, not the shared one that squeezed the label', () => {
    expect(read('src/tracker/components/ExerciseLogCard.tsx')).toContain('<MenuRow');
    expect(row.length).toBeGreaterThan(0);
  });
  it('label and value share a wrapping line: the value moves under the label rather than squeeze it', () => {
    expect(row).toMatch(/flexDirection: 'row', flexWrap: 'wrap'/);
    // The label no longer takes `flex: 1` (which let a long value squeeze it narrower than one word).
    expect(row).not.toMatch(/\bflex: 1,\s*fontFamily/);
    expect(row).toMatch(/flexGrow: 1,\s*flexShrink: 1,\s*fontFamily: type\.bodySemi/);
    // Round 2 (finding 19): a value that moved down sits at the left, under its label.
    expect(row).toMatch(/flexShrink: 1, fontFamily: type\.monoBold/);
  });
  it('the same spoken label and 48 dp height as before', () => {
    expect(row).toContain('accessibilityLabel={value ? `${label}, ${value}` : label}');
    expect(row).toContain('minHeight: 48');
  });
});

describe('R-637 G5 (f): the countdown reads differently from the card\'s setting, and its hint can be read', () => {
  const bar = read('src/tracker/components/RestTimerBar.tsx');
  it('the bar says "Resting 0:11" (the card button says "Rest 0:30")', () => {
    expect(bar).toContain(`>Resting${EN}</Text>`);
    expect(bar).not.toContain(`>Rest${EN}</Text>`);
  });
  it('the hint line sits under the countdown inside the clock button, the small-text size, never shrunk', () => {
    // The drawn line (the clock's spoken hint, earlier in the file, uses the same words).
    const at = bar.lastIndexOf('{inUseClockHint(autoInUse, kit)}');
    expect(at).toBeGreaterThan(bar.indexOf('accessibilityHint={inUseClockHint(autoInUse, kit)}'));
    // R-1047 (approved card layout, 13 Dec 2026): one row for the bar; the line is under "Resting 1:14", inside the
    // clock's own tap target, so a tap on it opens In use as the clock does.
    const clock = bar.slice(bar.indexOf('const clock = ('), bar.indexOf('</Pressable>', at));
    expect(clock).toContain('onPress={openInUse}');
    expect(at).toBeGreaterThan(bar.indexOf('{fmtClock(remaining)}', bar.indexOf('const clock = (')));
    const hint = bar.slice(bar.lastIndexOf('<Text', at), at);
    expect(hint).toContain('numberOfLines={2}');
    expect(hint).toContain('fontSize: type.size.sub');
    expect(hint).not.toContain('adjustsFontSizeToFit');
    expect(hint).not.toContain('type.size.caption');
    // The separate full-width line under the buttons is gone.
    expect(bar).not.toContain('rest-timer-bar-open-in-use');
  });
});

describe('R-637 G5 (g): the accent colour on the rest button means one thing', () => {
  it('only "a rest chosen for this exercise (or superset)", never "a rest is running"', () => {
    const card = read('src/tracker/components/ExerciseLogCard.tsx');
    const at = card.indexOf('accessibilityLabel={restSpoken}');
    const button = card.slice(card.lastIndexOf('<Pressable', at), card.indexOf('</Pressable>', at));
    // R-707: every colour of the button comes from restButtonLook(restIsCustom) (accent only for a chosen rest).
    expect(button).not.toMatch(/\? color\.accent/);
    // R-1047 (approved card layout, 13 Dec 2026): no fill and no border any more; the words and icons keep the colour.
    expect(button).toContain('color[restLook.ink]');
    expect(button).not.toContain('restLook.fill');
    expect(button).not.toContain('restLook.border');
    expect(card).toContain('const restLook = restButtonLook(restIsCustom);');
    // The card reads no running-timer state for the button.
    expect(card).not.toMatch(/useRestTimer\(\(s\) => s\.(endsAt|remaining|source)/);
  });
});

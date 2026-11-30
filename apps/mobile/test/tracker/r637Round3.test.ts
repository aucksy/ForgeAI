/**
 * R-637 G5 round 3 (30 Nov 2026): the round-2 feel review and code review triage, points C1-C7 and F1-F10, on the
 * exercise card's second row, its rest button and the rest picker. Written from the triage and the design note
 * (docs/designs/R-637.md), before the code. The store points (C1 Undo, C2 past workouts, C4 superset changes)
 * drive the real store in r637Round3Store.test.ts. Each test here fails on the code before these fixes.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import * as rb from '@/tracker/lib/restButton';
import { REST_CHOICES } from '@/tracker/services/restRules';

const read = (p: string): string => readFileSync(join(__dirname, '../..', p), 'utf8').replace(/\r\n/g, '\n');
const card = read('src/tracker/components/ExerciseLogCard.tsx');
const picker = read('src/tracker/components/RestPickerSheet.tsx');
const sheet = read('src/tracker/components/TrackerSheet.tsx');
const flow = read('qa/uat-rel-r637-card-row.yaml');

// The helpers this round adds (looked up by name, so this file loads on the code before them).
type Cell = number | 'off' | 'custom';
const lib = rb as unknown as {
  restGridTimes: (defaultSec?: number) => number[];
  restCellWidth: (gridW: number, cols: number, gap?: number) => number;
  restChoiceSelected: (cell: Cell, value: number | null, defaultSec?: number) => boolean;
  restNowLine: (value: number | null, defaultSec?: number) => string;
  restSavedLine: (p: { sec: number | null; defaultSec: number; round?: boolean }) => string;
  measuredWidth: (m: { w: number; win: number } | null, win: number) => number;
  freshDigits: (prev: string, next: string) => string;
};

/** The opening tag (up to its accessibilityLabel) of the Pressable whose label contains `label`. */
function pressableWith(src: string, label: string): string {
  const at = src.indexOf(label);
  expect(at).toBeGreaterThan(0);
  const start = src.lastIndexOf('<Pressable', at);
  return src.slice(start, src.indexOf('</Pressable>', at));
}

describe('C3: no sheet row breaks a label mid-word at the largest text', () => {
  it('every sheet row that shows a value uses the wrapping row; a row without one keeps the shared row', () => {
    expect(sheet).not.toContain("export { SheetRow } from '@/components/ui/Sheet';");
    expect(sheet).toMatch(/export function SheetRow\(props: SheetRowProps\)/);
    expect(sheet).toContain('props.value ? <MenuRow {...props} /> : <SharedRow {...props} />');
    // The superset sheet ("Join superset A, Leg Curl + Leg Extension") takes its row from here.
    expect(read('src/tracker/components/SupersetSheet.tsx')).toMatch(/import \{[^}]*SheetRow[^}]*\} from '\.\/TrackerSheet'/);
  });
});

describe('C5: the name, the "Superset A" chip and the rest button are 48 dp real tap targets', () => {
  // A touch outside a parent's box never reaches the child on Android, so a hitSlop that sticks out does nothing.
  it('no hitSlop stands in for size; each Pressable itself is at least 48 dp tall', () => {
    expect(card).not.toContain('hitSlop={{ top: 13');
    const name = pressableWith(card, 'Open its history and how-to');
    expect(name).toContain('minHeight: 48');
    // The body-part tag sits inside the name link, so the link is the name plus the tag.
    expect(name).toContain('testID="card-muscle-tag"');
    expect(pressableWith(card, 'accessibilityLabel="Edit superset"')).toContain('minHeight: 48');
    const rest = pressableWith(card, 'accessibilityLabel={restSpoken}');
    expect(rest).toContain('minHeight: 48');
    // The drawn pill stays 32 dp inside the 48 dp target.
    expect(rest).toContain('minHeight: 32');
  });
  it('the phone test measures them on the real screen (r637_targets.py, in dp from the screen tree)', () => {
    expect(existsSync(join(__dirname, '../../qa/r637_targets.py'))).toBe(true);
    const sh = read('qa/run-device-qa.sh');
    const part = sh.slice(sh.indexOf('part_u637() {'), sh.indexOf('}', sh.indexOf('part_u637() {') + 400));
    expect(part).toContain('r637_targets.py');
  });
});

describe('C6, F3, F4: the saved line is one short line and says one thing', () => {
  const own = (sec: number | null, defaultSec = 90) => lib.restSavedLine({ sec, defaultSec });
  const round = (sec: number | null, defaultSec = 90) => lib.restSavedLine({ sec, defaultSec, round: true });
  it('"Rest 2:00 saved", "Rest timer off"; a round rest says "Round rest 0:30" / "No round rest"', () => {
    expect(own(120)).toBe('Rest 2:00 saved');
    expect(own(0)).toBe('Rest timer off');
    expect(own(null)).toBe('Rest 1:30 saved');
    // C6: the default is Off: never "default rest Off".
    expect(own(null, 0)).toBe('Rest timer off');
    expect(round(30)).toBe('Round rest 0:30');
    expect(round(0)).toBe('No round rest');
    expect(round(null)).toBe('Round rest 1:30');
    expect(round(null, 0)).toBe('No round rest');
  });
  it('F3: every line fits one line beside Undo at the largest text (16 letters at most)', () => {
    for (const d of [0, 75, 90, 600])
      for (const s of [null, 0, 5, 45, 90, 165, 600]) {
        expect(own(s, d).length).toBeLessThanOrEqual(16);
        expect(round(s, d).length).toBeLessThanOrEqual(16);
        expect(`${own(s, d)} ${round(s, d)}`).not.toMatch(/from now on|in this workout|[Dd]efault [Oo]ff|Off/);
      }
  });
  it('F4: one phrase for the same act: the picker says "Saved for next time.", the line "saved"', () => {
    expect(card).toContain('`For ${exercise.name}. Saved for next time.`');
    expect(card).not.toContain('Remembered for next time');
    expect(read('src/tracker/lib/restButton.ts')).not.toContain('from now on');
    // No phone test waits on the old words.
    const dir = join(__dirname, '../../qa');
    const stale = readdirSync(dir)
      .filter((f) => f.endsWith('.yaml'))
      .filter((f) => /Remembered for next time|from now on\$/.test(readFileSync(join(dir, f), 'utf8')));
    expect(stale).toEqual([]);
  });
});

describe('F5, F6, F7: the picker grid has no hole, even cells, and "Off" on its own row', () => {
  it('F5: the default\'s own time is in the grid (marked "Default"), so 1:30 sits between 1:00 and 2:00', () => {
    expect(lib.restGridTimes(90)).toEqual(REST_CHOICES.filter((s) => s > 0));
    expect(lib.restGridTimes(90)).toContain(90);
    // A default that is not one of the times takes its place in order.
    const odd = lib.restGridTimes(75);
    expect(odd).toContain(75);
    expect([...odd].sort((a, b) => a - b)).toEqual(odd);
    expect(lib.restGridTimes(undefined)).toEqual(REST_CHOICES.filter((s) => s > 0));
    expect(picker).toContain('`Rest ${fmtRest(s)}, default`');
    expect(picker).not.toContain('`Default · ${fmtRest(defaultSec)}`');
  });
  it('F7: "Off" is never a grid cell beside 0:30; it has its own row above the times', () => {
    expect(lib.restGridTimes(90)).not.toContain(0);
    expect(lib.restGridTimes(0)).not.toContain(0);
    const off = picker.indexOf("'Rest timer off'");
    expect(off).toBeGreaterThan(0);
    expect(off).toBeLessThan(picker.indexOf('restGridRows('));
  });
  it('F6: every cell has the same width, worked out from the measured grid (10:00 never grows)', () => {
    expect(lib.restCellWidth(328, 4, 8)).toBe(76);
    expect(lib.restCellWidth(296, 2, 8)).toBe(144);
    expect(lib.restCellWidth(0, 4, 8)).toBe(0);
    const chip = picker.slice(picker.indexOf('function Chip('), picker.indexOf('function NumBox('));
    expect(chip).not.toMatch(/\bflex: 1,/);
    expect(chip).toContain('width,');
    expect(picker).toContain('restCellWidth(');
    // "Custom" is the grid's last cell, the same width as the times.
    expect(picker).toContain("[...restGridTimes(defaultSec), 'custom' as const]");
  });
});

describe('F1, F8: one choice looks chosen, and it says so', () => {
  const cells = (d?: number): Cell[] => ['off', ...lib.restGridTimes(d), 'custom'];
  it('F1: exactly one choice is selected for every rest, the default and a custom one included', () => {
    for (const d of [90, 0, 75, undefined])
      for (const v of [null, 0, 30, 90, 120, 165, 600, 75]) {
        if (v === null && d === undefined) continue; // the Profile default picker always has a time
        const on = cells(d).filter((c) => lib.restChoiceSelected(c, v, d));
        expect({ d, v, on: on.length }).toEqual({ d, v, on: 1 });
      }
    // Opening the custom boxes does not make "Custom" look chosen too.
    expect(picker).not.toContain('custom || editing');
    expect(picker).toContain('restChoiceSelected(');
  });
  it('F8: a line above the choices names the one now in use', () => {
    expect(lib.restNowLine(120, 90)).toBe('Now: 2:00');
    expect(lib.restNowLine(null, 90)).toBe('Now: 1:30, the default');
    expect(lib.restNowLine(0, 90)).toBe('Now: rest timer off');
    expect(lib.restNowLine(null, 0)).toBe('Now: rest timer off, the default');
    expect(picker).toContain('restNowLine(value, defaultSec)');
  });
});

describe('F2: the custom entry is clear and stays above the keyboard', () => {
  it('the times step aside while typing; big boxes, the range, a filled "Use 2:45" and a way back', () => {
    const at = picker.indexOf('{editing ? (');
    expect(at).toBeGreaterThan(0);
    const entry = picker.slice(at);
    expect(entry).toContain('autoFocus');
    expect(entry).toContain('From 0:05 to 10:00');
    expect(entry).toContain('`Use ${fmtRest(typed)}`');
    expect(entry).toContain('accessibilityLabel="Use this rest"');
    expect(entry).toContain('backgroundColor: color.accent');
    expect(entry).toContain('Back to the list');
  });
});

describe('C7: no tappable or spoken chip before the grid is measured (or after a turn)', () => {
  it('a width measured for another window size counts as not measured', () => {
    expect(lib.measuredWidth(null, 400)).toBe(0);
    expect(lib.measuredWidth({ w: 328, win: 400 }, 400)).toBe(328);
    expect(lib.measuredWidth({ w: 328, win: 400 }, 860)).toBe(0);
  });
  it('until then the grid draws no chip, takes no touch and is hidden from TalkBack', () => {
    expect(picker).not.toContain('opacity: gridW > 0 ? 1 : 0');
    expect(picker).toContain('measuredWidth(');
    expect(picker).toContain("pointerEvents={ready ? 'auto' : 'none'}");
    expect(picker).toContain("importantForAccessibility={ready ? 'auto' : 'no-hide-descendants'}");
    expect(picker).toContain('accessibilityElementsHidden={!ready}');
    expect(picker).toMatch(/\{ready\s*\?\s*\(/);
  });
});

describe('C1, C2: the card hands the pick to the store, which knows the saved rest and past workouts', () => {
  it('the card calls pickRestSec with the line; it no longer builds the own-rest Undo itself', () => {
    expect(card).toContain('pickRestSec(exercise.key, sec, restSavedLine({ sec, defaultSec: defaultRest }))');
    expect(card).not.toMatch(/kind: 'own', exKey: exercise\.key, restSec: before/);
  });
});

describe('F9 and the new words in the phone test', () => {
  it('pictures of a rest running, then the rest changed while it runs; the new words', () => {
    expect(flow).toContain('takeScreenshot: rel-637-08-rest-running');
    expect(flow).toContain('takeScreenshot: rel-637-09-rest-changed');
    expect(flow).toContain("'^Rest 2:45 saved$'");
    expect(flow).toContain("'^Undo: Rest 2:45 saved$'");
    expect(flow).toContain('Saved for next time');
    expect(flow).not.toContain('Default · 1:30');
    expect(read('qa/run-conditions.sh')).toContain('REST="Rest 1:30, default"');
  });
});

describe('F10: the ••• menu keeps no rest row and no body part line (design note, G5 a)', () => {
  it('the note says so, and the menu follows it', () => {
    const note = read('../../docs/designs/R-637.md');
    expect(note).toContain('WITHOUT "Rest timer" and WITHOUT a "Body part" line');
    expect(flow).toContain("assertNotVisible: '^Body part.*'");
    expect(flow).toContain("assertNotVisible: '^Rest timer$'");
  });
});

describe('H: the first digit typed after a tap replaces the number (Device QA 46324459560: 2 became "22 min")', () => {
  it('a fresh box keeps only what was typed, wherever the cursor was', () => {
    expect(lib.freshDigits('2', '22')).toBe('2');
    expect(lib.freshDigits('2', '52')).toBe('5');
    expect(lib.freshDigits('00', '400')).toBe('4');
    expect(lib.freshDigits('00', '004')).toBe('4');
    expect(lib.freshDigits('', '2')).toBe('2');
    expect(lib.freshDigits('2', '245')).toBe('45');
    // A selected number typed over, or a deletion, is kept as it is.
    expect(lib.freshDigits('2', '3')).toBe('3');
    expect(lib.freshDigits('45', '4')).toBe('4');
  });
  it('the boxes mark a tap (focus or press) as fresh and no longer stop a third key natively', () => {
    expect(picker).toContain('onPressIn={() => {');
    expect(picker).toContain('freshDigits(value, t)');
    expect(picker).not.toContain('maxLength={2}');
  });
  it('the phone test checks "Rest 3:00 saved" straight after the pick, while the rest runs', () => {
    const at = flow.indexOf("text: '^Rest 3:00$'");
    expect(at).toBeGreaterThan(0);
    const after = flow.slice(at, flow.indexOf('takeScreenshot: rel-637-09-rest-changed'));
    const saved = after.indexOf("visible: '^Rest 3:00 saved$'");
    expect(saved).toBeGreaterThan(0);
    expect(saved).toBeLessThan(after.indexOf("notVisible: 'For .*Saved for next time"));
  });
});

describe('H2: Undo is tapped inside its 6 s (Device QA 46327679566: the tap came as the line went)', () => {
  it.fails('after "Use this rest" the flow sees the saved line, photographs it and taps Undo, with no slow check between', () => {
    const at = flow.indexOf("- tapOn: '^Use this rest$'");
    expect(at).toBeGreaterThan(0);
    const between = flow.slice(at, flow.indexOf("- tapOn: '^Undo: Rest 2:45 saved$'"));
    expect(between).toContain("visible: '^Rest 2:45 saved$'");
    expect(between).toContain('takeScreenshot: rel-637-07-saved-line');
    expect(between).not.toContain('notVisible');
    expect(between).not.toContain('sub-see.yaml');
    expect(between).not.toContain('assertVisible');
  });
});

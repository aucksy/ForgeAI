/**
 * R-637 round 4 (30 Nov 2026).
 *  1. Item 19d (the owner's trust yes): at the largest text with the keyboard up, the rest picker's custom entry hid
 *     its "Use 2:00" button half under the sheet's lower edge (Device QA 46327676839, rel-637-06). Cause: the main
 *     button sat in the sheet's scrolling body. Family: every tracker sheet with a text box pins its main button
 *     under the scrolling body (the sheet's footer, as the frozen shared Sheet does), so the keyboard or large text
 *     can never scroll it away. The phone proof is part u637 (qa/uat-rel-r637-keyboard.yaml, qa/r637_keyboard.py).
 *  2. The tap-size checker qa/r637_targets.py called the second card's chip and rest button 3 dp tall: the list's
 *     lower edge (above "Finish workout") slices them, and the checker knew only the screen's edge (u637 red in
 *     Device QA 46340951449 and 46335925801). A view cut by the list's edge is skipped; a real small one still fails.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, describe, expect, it } from 'vitest';

import * as rb4 from '@/tracker/lib/restButton';

const ROOT = join(__dirname, '../..');
const read = (p: string): string => readFileSync(join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');

// ------------------------------------------------------------------ 1. the main button stays in view
const PINNED = "{footer ? <View style={{ paddingHorizontal: space.xl, paddingTop: space.md }}>{footer}</View> : null}";

describe('19d: a sheet with a text box pins its main button under the scrolling body', () => {
  it('DoneSheet (the copy of the shared Sheet) has the same footer, drawn after the scrolling body', () => {
    const done = read('src/tracker/components/DoneSheet.tsx');
    expect(done).toContain('footer?: ReactNode;');
    const at = done.indexOf('</ScrollView>');
    expect(at).toBeGreaterThan(0);
    expect(done.slice(at)).toContain(PINNED);
    // Kept in step with the frozen Sheet, which already draws it this way.
    expect(read('src/components/ui/Sheet.tsx')).toContain(PINNED);
  });

  it('TrackerSheet hands the footer to both sheets it can draw', () => {
    const sheet = read('src/tracker/components/TrackerSheet.tsx');
    const body = sheet.slice(sheet.indexOf('export function TrackerSheet'));
    expect(body).toContain('footer?: ReactNode;');
    expect(body.match(/footer=\{footer\}/g)?.length).toBe(2);
  });

  it('the rest picker: only "Use 2:45" is the footer while typing; the error lines and "Back to the list" stay by the boxes', () => {
    const picker = read('src/tracker/components/RestPickerSheet.tsx');
    const at = picker.indexOf('footer={editing ? (');
    expect(at).toBeGreaterThan(0);
    const end = picker.indexOf(') : undefined}', at);
    expect(end).toBeGreaterThan(at);
    const footer = picker.slice(at, end);
    expect(footer).toContain('accessibilityLabel="Use this rest"');
    expect(footer).toContain('`Use ${fmtRest(typed)}`');
    // Review (G5): error lines in the footer would take room from the boxes above the keyboard.
    expect(footer).not.toContain('InlineError');
    const rest = picker.slice(end);
    expect(rest).not.toContain('accessibilityLabel="Use this rest"');
    expect(rest).toContain('Back to the list');
    expect(rest).toContain('Pick a rest from 0:05 to 10:00.');
    expect(rest).toContain('{error ? (');
  });

  it('family: every tracker sheet that holds a text box passes its main button as the footer', () => {
    const dir = join(ROOT, 'src/tracker/components');
    const sheets = readdirSync(dir)
      .filter((f) => f.endsWith('.tsx'))
      .map((f) => ({ f, src: read(`src/tracker/components/${f}`) }))
      // A sheet component: it returns a sheet as its whole screen (maybe in a fragment), and it has a box to type in.
      // PlateCalcSheet draws its own Modal (no shared sheet, no main button): not in this family.
      .filter(({ src }) => /return \(\s*(?:<>\s*)?<(Sheet|TrackerSheet|DoneSheet)\b/.test(src) && /<TextInput\b|<TapSelectInput\b|<NumBox\b/.test(src));
    expect(sheets.map((s) => s.f).sort()).toEqual(
      ['BodyEntrySheet.tsx', 'FinishSheet.tsx', 'LogPastSheet.tsx', 'NameSheet.tsx', 'RestPickerSheet.tsx'].sort(),
    );
    const bare = sheets.filter(({ src }) => !/\bfooter=\{/.test(src)).map((s) => s.f);
    expect(bare).toEqual([]);
  });

  it('NameSheet: its one button is the footer, never in the body under the box', () => {
    const src = read('src/tracker/components/NameSheet.tsx');
    expect(src).toMatch(/footer=\{<PrimaryButton label=\{action\}/);
    expect(src.match(/<PrimaryButton\b/g)?.length).toBe(1);
  });

  it('the phone run photographs the entry with the keyboard up and measures the button (part u637)', () => {
    const sh = read('qa/run-device-qa.sh');
    const part = sh.slice(sh.indexOf('part_u637() {'), sh.indexOf('\n}\n', sh.indexOf('part_u637() {')));
    expect(part).toContain('uat-rel-r637-keyboard.yaml');
    expect(part).toContain('feel_shot r637-keyboard');
    expect(part).toContain('r637_keyboard.py');
    expect(part).toContain('uat-rel-r637-keyboard-use.yaml');
    const flow = read('qa/uat-rel-r637-keyboard.yaml');
    expect(flow).toContain("tapOn: '^Custom rest$'");
    expect(flow).toContain('takeScreenshot: rel-637-11-keyboard-up');
    // The keyboard stays up: the flow never hides it, and nothing scrolls the entry before the tree is read.
    expect(flow).not.toContain('hideKeyboard');
    const after = flow.slice(flow.indexOf("tapOn: '^Custom rest$'"));
    expect(after).not.toContain('sub-see');
    expect(after).not.toContain('scroll');
    // Measured the moment the entry opens (where the old sheet cut the button); a keystroke laid the old sheet out
    // again and hid the bug, so the typing lives in the next flow.
    expect(after).not.toContain('inputText');
    // The seconds go in one key at a time, each checked on the button (a quick '45' came out as 5 twice), so a lost
    // or replaced key shows at the key that lost it.
    const use = read('qa/uat-rel-r637-keyboard-use.yaml');
    expect(use).toContain("inputText: '4'");
    expect(use).toContain("visible: '^Use 2:04$'");
    expect(use).toContain("inputText: '5'");
    expect(use).toContain("visible: '^Use 2:45$'");
    expect(use).not.toContain("inputText: '45'");
  });
});

// ------------------------------------------------------------------ 2. the tap-size checkers
const tmp = mkdtempSync(join(tmpdir(), 'r637r4-'));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

/** A uiautomator tree: [label, x1, y1, x2, y2] per view (density 480: 3 px = 1 dp). */
function tree(name: string, views: [string, number, number, number, number][]): string {
  const nodes = views
    .map(([d, x1, y1, x2, y2]) => `<node text="" content-desc="${d}" clickable="true" bounds="[${x1},${y1}][${x2},${y2}]" />`)
    .join('');
  const p = join(tmp, `${name}.xml`);
  writeFileSync(p, `<?xml version="1.0"?><hierarchy rotation="0"><node text="" content-desc="" clickable="false" bounds="[0,0][1080,2400]">${nodes}</node></hierarchy>`);
  return p;
}

function run(script: string, ...args: string[]): { code: number | null; out: string } {
  const r = spawnSync('python3', [join(ROOT, 'qa', script), ...args], { encoding: 'utf8' });
  if (r.error) throw r.error; // no python3: fail, never pass quietly
  return { code: r.status, out: `${r.stdout}${r.stderr}` };
}

// The workout screen of Device QA 46340951449, cut down: the first card whole, the second card's chip and rest button
// sliced to 3 dp by the list's lower edge (2130), the pinned Finish bar below it (2166).
const CARD = [
  ['Leg Extension. Open its history and how-to', 60, 400, 512, 595],
  ['Seated Leg Curl. Open its history and how-to', 60, 1900, 568, 2095],
  ['Edit superset', 117, 698, 415, 842],
  ['Rest timer after each round 1:30. Change', 494, 866, 969, 1010],
  ['Edit superset', 117, 2121, 415, 2130],
  ['Rest timer after each round 1:30. Change', 494, 2121, 969, 2130],
  ['Finish workout', 60, 2166, 1020, 2328],
] as [string, number, number, number, number][];

describe('r637_targets.py: a view the list edge cuts is skipped, a small whole one still fails', () => {
  it('the sliced copies above "Finish workout" are skipped; the whole ones measure 48 dp: ok', () => {
    const r = run('r637_targets.py', '480', tree('sliced', CARD));
    expect(r.out).toContain('U637 targets: ok');
    expect(r.out).toMatch(/cut {2}superset chip/);
    expect(r.code).toBe(0);
  });

  it('a whole rest button only 30 dp tall, in the middle of the list, still fails', () => {
    const small = CARD.map((v) => (v[0].startsWith('Rest timer') && v[2] === 866 ? ([v[0], 494, 866, 969, 956] as typeof v) : v));
    const r = run('r637_targets.py', '480', tree('small', small));
    expect(r.out).toContain('U637 targets: FAIL');
    expect(r.code).toBe(1);
  });

  it('only sliced copies on screen: nothing whole to measure, so it fails', () => {
    const r = run('r637_targets.py', '480', tree('none', CARD.filter((v) => v[2] !== 698 && v[2] !== 866)));
    expect(r.out).toMatch(/superset chip: not on the screen whole/);
    expect(r.code).toBe(1);
  });
});

// The custom entry with the keyboard up (density 480). Before: the button half under the sheet's lower edge (24 dp).
const ENTRY = (useTop: number, useBottom: number): [string, number, number, number, number][] => [
  ['Minutes', 60, 900, 400, 1100],
  ['Seconds', 460, 900, 800, 1100],
  ['Use this rest', 60, useTop, 1020, useBottom],
];

describe('r637_keyboard.py: the Use button is whole on screen while the keyboard is up', () => {
  it('a 48 dp button with the keyboard shown: ok', () => {
    const ime = join(tmp, 'ime-up.txt');
    writeFileSync(ime, 'mInputShown=true\n');
    const r = run('r637_keyboard.py', '480', tree('kb-ok', ENTRY(1150, 1300)), ime);
    expect(r.out).toContain('U637 keyboard: ok');
    expect(r.code).toBe(0);
  });

  it('the button cut to 24 dp by the sheet edge: fails', () => {
    const ime = join(tmp, 'ime-up2.txt');
    writeFileSync(ime, 'mInputShown=true\n');
    const r = run('r637_keyboard.py', '480', tree('kb-cut', ENTRY(1150, 1222)), ime);
    expect(r.out).toContain('U637 keyboard: FAIL');
    expect(r.code).toBe(1);
  });

  it('the keyboard was not up when the tree was read: fails (the check proves nothing then)', () => {
    const ime = join(tmp, 'ime-down.txt');
    writeFileSync(ime, 'mInputShown=false\n');
    const r = run('r637_keyboard.py', '480', tree('kb-down', ENTRY(1150, 1300)), ime);
    expect(r.out).toMatch(/keyboard was not up/);
    expect(r.code).toBe(1);
  });

  it('the input manager says the keyboard is down while a stale client line says shown: fails (review G5)', () => {
    const ime = join(tmp, 'ime-stale.txt');
    writeFileSync(ime, 'mInputShown=false\n  mIsInputViewShown=true\n');
    const r = run('r637_keyboard.py', '480', tree('kb-stale', ENTRY(1150, 1300)), ime);
    expect(r.out).toMatch(/keyboard was not up/);
    expect(r.code).toBe(1);
  });

  it('the keyboard top comes from the keyboard window only: a button under it fails, another window is not read', () => {
    // Android 14's real shape: the keyboard window's frame is the whole screen (y 128); its touchable region is the keys.
    const up = join(tmp, 'ime-frame.txt');
    writeFileSync(up, 'mInputShown=true\n  Window #3 Window{a1 u0 InputMethod}:\n    mGivenContentInsets=[0,1200][0,0]\n    touchable region=SkRegion((0,1250,1080,2400))\n    Frames: parent=[0,128][1080,2400] frame=[0,128][1080,2400]\n  Window #4 Window{b2 u0 com.app/Main}:\n    touchable region=SkRegion((0,0,1080,2400))\n');
    const under = run('r637_keyboard.py', '480', tree('kb-under', ENTRY(1150, 1300)), up);
    expect(under.out).toMatch(/under the keyboard's top \(y 1250\)/);
    expect(under.code).toBe(1);
    // The full-screen frame alone is never the keyboard's top (the before run read y 128 and failed a whole button).
    const frameOnly = join(tmp, 'ime-frameonly.txt');
    writeFileSync(frameOnly, 'mInputShown=true\n  Window #3 Window{a1 u0 InputMethod}:\n    Frames: parent=[0,128][1080,2400] frame=[0,128][1080,2400]\n');
    const whole = run('r637_keyboard.py', '480', tree('kb-frameonly', ENTRY(1150, 1300)), frameOnly);
    expect(whole.out).toContain('keyboard top not read');
    expect(whole.code).toBe(0);
    const insets = join(tmp, 'ime-insets.txt');
    writeFileSync(insets, 'mInputShown=true\n  Window #3 Window{a1 u0 InputMethod}:\n    mGivenContentInsets=[0,1495][0,0]\n    frame=[0,128][1080,2400]\n');
    const above = run('r637_keyboard.py', '480', tree('kb-insets', ENTRY(1150, 1300)), insets);
    expect(above.out).toContain('keyboard top at y 1495');
    expect(above.code).toBe(0);
    const other = join(tmp, 'ime-other.txt');
    writeFileSync(other, 'mInputShown=true\n  InputMethod client\n  Window #4 Window{b2 u0 com.app/Main}:\n    mFrame=[0,1200][1080,2400]\n');
    const r = run('r637_keyboard.py', '480', tree('kb-other', ENTRY(1150, 1300)), other);
    expect(r.out).toContain('keyboard top not read');
    expect(r.code).toBe(0);
  });

  it('no Use button in the tree (the entry did not open): fails', () => {
    const ime = join(tmp, 'ime-up3.txt');
    writeFileSync(ime, 'mInputShown=true\n');
    const r = run('r637_keyboard.py', '480', tree('kb-none', ENTRY(1150, 1300).slice(0, 2)), ime);
    expect(r.code).toBe(1);
  });
});

// ------------------------------------------------------------------ 3. a slow second key adds to the first
// Device QA 46350642717 and 46354041076 (u637, font 2.0): seconds typed 4, then 5 a moment later, gave "Use 2:05".
// The picture after the 4 showed it selected: Android's select-on-focus selected it again once the app wrote it
// back, so the 5 replaced it. The box now selects the whole number itself right after a tap, and after a key leaves
// the cursor to the phone (it sits after the key; never forced, so a fast delete can never ask for a place past the
// end, and a member can still move the cursor).
const box = rb4 as unknown as {
  boxSelection: (whole: boolean, len: number) => { start: number; end: number } | undefined;
  freshDigits: (prev: string, next: string) => string;
};

/** What the phone's box does with one key: the key takes the place of what is selected (none set: after the text). */
function key(text: string, sel: { start: number; end: number } | undefined, d: string): string {
  const s = sel ?? { start: text.length, end: text.length };
  return text.slice(0, s.start) + d + text.slice(s.end);
}

/** The box's own rule, as RestPickerSheet's NumBox runs it: a tap marks it fresh; any key ends that. */
function typeSlowly(start: string, keys: string[]): string {
  let value = start;
  let fresh = true; // the tap
  for (const d of keys) {
    // Slow: the app has drawn the last value, so the cursor is the one the app set.
    const t = key(value, box.boxSelection(fresh, value.length), d);
    value = fresh ? box.freshDigits(value, t) : t.replace(/[^0-9]/g, '').slice(0, 2);
    fresh = false;
  }
  return value;
}

describe('round 4: the seconds box keeps both keys, typed slowly', () => {
  it('right after a tap the whole number is selected; after a key the app sets no cursor at all', () => {
    expect(box.boxSelection(true, 2)).toEqual({ start: 0, end: 2 });
    expect(box.boxSelection(true, 0)).toEqual({ start: 0, end: 0 });
    expect(box.boxSelection(false, 1)).toBeUndefined();
    expect(box.boxSelection(false, 2)).toBeUndefined();
  });

  it('4, a pause, then 5 gives 45; over an old number the first key still replaces it', () => {
    expect(typeSlowly('', ['4', '5'])).toBe('45');
    expect(typeSlowly('30', ['4', '5'])).toBe('45');
    expect(typeSlowly('2', ['3'])).toBe('3');
    // A third key is not taken (two digits at most).
    expect(typeSlowly('', ['1', '2', '3'])).toBe('12');
  });

  it('the box sets its own cursor and no longer uses Android select-on-focus', () => {
    const picker = read('src/tracker/components/RestPickerSheet.tsx');
    const numBox = picker.slice(picker.indexOf('function NumBox'), picker.indexOf('export function RestPickerSheet'));
    expect(numBox).toContain('selection={boxSelection(whole, value.length)}');
    expect(numBox).not.toContain('selectTextOnFocus');
    // A tap (focus or press) selects the whole number; a key puts the cursor at the end.
    expect(numBox.match(/setWhole\(true\)/g)?.length).toBe(2);
    expect(numBox).toContain('setWhole(false)');
  });

  it('the phone test types the seconds one key at a time and reads the button after each', () => {
    const use = read('qa/uat-rel-r637-keyboard-use.yaml');
    const at = ["inputText: '4'", "visible: '^Use 2:04$'", "inputText: '5'", "visible: '^Use 2:45$'"].map((s) => use.indexOf(s));
    for (const i of at) expect(i).toBeGreaterThanOrEqual(0);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });
});

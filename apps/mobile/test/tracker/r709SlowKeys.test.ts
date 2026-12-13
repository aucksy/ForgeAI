/**
 * R-709 (30 Nov 2026): every number box keeps each key a member types slowly.
 *
 * Cause (React Native 0.85.3, ReactEditText.kt): `selectTextOnFocus` sets a flag that onLayout spends once, with
 * selectAll(), at the box's first layout while it has the cursor. That layout often comes AFTER the first key (the
 * box re-measures its text, or the keyboard was already up so the tap laid nothing out), so the first key is
 * selected and the next one, typed a moment later, replaces it: 3, then 7, saved 7. Fast typing hid it. R-637 found
 * it in the rest picker (4 then 5 = 5) and fixed that box alone; this card fixes the family.
 *
 * The fix: components/TapSelectInput.tsx. A tap (focus, press, or the retap layer reopening the keyboard) selects
 * the whole text through the box's own `selection` (so typing still replaces the old number, owner rule USEL,
 * 5 Nov 2026); the first key ends that and the phone keeps the cursor from then on. A first key that reached the
 * box before the selection did (inserted into the old text) keeps only what it inserted (lib/tapSelect.ts).
 * Phone proof: part u709 (qa/uat-rel-r709-*.yaml), one key per inputText with a pause after each.
 * Pushed first with the family tests expected to fail (it.fails); the fix turned them plain.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

import { describe, expect, it } from 'vitest';

import { firstKeyText, tapSelection } from '@/lib/tapSelect';

const ROOT = join(__dirname, '../..');
const read = (p: string): string => readFileSync(join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const exists = (p: string): boolean => {
  try {
    return statSync(join(ROOT, p)).isFile();
  } catch {
    return false;
  }
};

/** The code with its comments taken out (a comment may name the old prop; only real use counts). */
// The prop is matched outside quotes: TapSelectInput names it in a type, to keep it out of its props.
const code = (src: string): string =>
  src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"`])\/\/.*$/gm, '$1');

function tsxFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(join(ROOT, dir))) {
    const rel = `${dir}/${name}`;
    if (statSync(join(ROOT, rel)).isDirectory()) out.push(...tsxFiles(rel));
    else if (/\.(tsx|ts)$/.test(name)) out.push(rel);
  }
  return out;
}

/** Every code file under src, read once (two tests walk them; a cold disk took ~10 s). */
let srcCache: { f: string; src: string }[] | null = null;
const allSrc = (): { f: string; src: string }[] => (srcCache ??= tsxFiles('src').map((f) => ({ f, src: read(f) })));

// ------------------------------------------------------------------ the rule, run on a model of the phone's box
/** What the phone's box does with one key: it takes the place of what is selected (none: it goes after the text). */
function key(text: string, sel: { start: number; end: number } | undefined, d: string): string {
  const s = sel ?? { start: text.length, end: text.length };
  return text.slice(0, s.start) + d + text.slice(s.end);
}

/**
 * The new box, typed slowly: the tap asks for the whole text; `late` = the first key reached the box before that
 * selection did (the cursor sat at the end); after the first key the app asks for no selection at all.
 */
function typeSlowly(start: string, keys: string[], late = false): string {
  let value = start;
  let fresh = true; // the tap
  for (const d of keys) {
    const asked = tapSelection(fresh, value.length);
    const t = key(value, fresh && late ? undefined : asked, d);
    value = fresh ? firstKeyText(value, t) : t;
    fresh = false;
  }
  return value;
}

/** The old box: select-all on focus, spent at the first layout, which came after the first key. */
function typeSlowlyOld(start: string, keys: string[]): string {
  let value = start;
  let sel: { start: number; end: number } | undefined = { start: 0, end: value.length };
  let spent = false;
  for (const d of keys) {
    value = key(value, sel, d);
    sel = undefined;
    if (!spent) {
      // the layout after the first key: Android's one-shot selectAll()
      sel = { start: 0, end: value.length };
      spent = true;
    }
  }
  return value;
}

describe('R-709: the rule keeps every key typed slowly', () => {
  it('the old select-on-focus lost the first key (3 then 7 = 7): the bug this card removes', () => {
    expect(typeSlowlyOld('', ['3', '7'])).toBe('7');
    expect(typeSlowlyOld('60', ['1', '0', '0'])).toBe('00');
  });

  it('a tap selects the whole text; after a key the app asks for no selection', () => {
    expect(tapSelection(true, 2)).toEqual({ start: 0, end: 2 });
    expect(tapSelection(true, 0)).toEqual({ start: 0, end: 0 });
    expect(tapSelection(false, 2)).toBeUndefined();
  });

  it('3, a pause, 7 gives 37; over an old number the first key still replaces it', () => {
    expect(typeSlowly('', ['3', '7'])).toBe('37');
    expect(typeSlowly('60', ['1', '0', '0'])).toBe('100');
    expect(typeSlowly('37', ['4', '2', '.', '5'])).toBe('42.5');
    expect(typeSlowly('18', ['0', '7'])).toBe('07');
    expect(typeSlowly('', ['Q', 'Z', '7'])).toBe('QZ7');
  });

  it('a first key that beat the selection to the box still replaces the old number (never 608)', () => {
    expect(typeSlowly('60', ['8'], true)).toBe('8');
    expect(typeSlowly('60', ['8', '0'], true)).toBe('80');
    expect(typeSlowly('', ['5', '5'], true)).toBe('55');
  });

  it('firstKeyText keeps only an insertion into the old text; anything else as it is', () => {
    expect(firstKeyText('60', '608')).toBe('8');
    expect(firstKeyText('60', '680')).toBe('8');
    expect(firstKeyText('60', '860')).toBe('8');
    expect(firstKeyText('60', '606')).toBe('6');
    expect(firstKeyText('60', '8')).toBe('8'); // the selection landed: replaced
    expect(firstKeyText('60', '6')).toBe('6'); // a delete
    expect(firstKeyText('60', '')).toBe('');
    expect(firstKeyText('', '5')).toBe('5');
    expect(firstKeyText('60', '1234')).toBe('1234'); // a paste over it, not an insertion
    expect(firstKeyText('ABC', 'ABCD')).toBe('D');
    // A paste that starts with the old text is a paste, never a late key (code review, 30 Nov 2026).
    expect(firstKeyText('AB', 'AB3XQ9')).toBe('AB3XQ9');
    expect(firstKeyText('60', '60.5')).toBe('60.5');
  });
});

// ------------------------------------------------------------------ every box in the family uses the shared box
const FAMILY: { file: string; boxes: number; what: string; plain?: number }[] = [
  { file: 'src/tracker/components/SetRow.tsx', boxes: 1, what: 'the shared box(): weight, reps, time, distance' },
  { file: 'src/tracker/components/MachineDetailsRow.tsx', boxes: 1, what: 'speed, incline, level' },
  { file: 'src/tracker/components/PlateCalcSheet.tsx', boxes: 1, what: 'Target' },
  { file: 'src/app/one-rep-max.tsx', boxes: 1, what: 'Box(): weight, reps' },
  { file: 'src/tracker/components/LogPastSheet.tsx', boxes: 3, what: 'start hour, start minute, minutes' },
  { file: 'src/tracker/components/EditSessionHeader.tsx', boxes: 3, what: 'start hour, start minute, minutes', plain: 1 }, // + Notes
  { file: 'src/onboarding/components/WelcomeGymCode.tsx', boxes: 1, what: 'the gym code' },
];

describe('R-709: the family', () => {
  it('no file in the app passes selectTextOnFocus to a box (the guard for the whole family)', () => {
    const users = allSrc().filter(({ src }) => /(?<!['"])\bselectTextOnFocus\b(?!['"])/.test(code(src)));
    expect(users.map(({ f }) => relative('.', f))).toEqual([]);
  }, 60_000);

  for (const b of FAMILY) {
    it(`${b.file} (${b.what}) types through TapSelectInput, ${b.boxes} box(es), no other number box left`, () => {
      const src = code(read(b.file));
      expect(src).toContain("from '@/components/TapSelectInput'");
      expect(src.match(/<TapSelectInput\b/g)?.length ?? 0).toBe(b.boxes);
      // Only a box that never selected on a tap (the Notes box) stays plain.
      expect(src.match(/<TextInput\s/g)?.length ?? 0).toBe(b.plain ?? 0);
      expect(src).not.toMatch(/(?<!['"])\bselectTextOnFocus\b(?!['"])/);
    });
  }

  it('TapSelectInput selects on a tap through its selection and lets go after the first key', () => {
    expect(exists('src/components/TapSelectInput.tsx')).toBe(true);
    const box = code(read('src/components/TapSelectInput.tsx'));
    expect(box).toContain("from '@/lib/tapSelect'");
    expect(box).toMatch(/selection=\{tapSelection\(whole, (value|text)\.length\)\}/);
    expect(box).toContain('firstKeyText(');
    for (const ev of ['onFocus=', 'onBlur=', 'onChangeText=']) expect(box).toContain(ev);
    // A touch on the box never selects: a drag that scrolls the page from it would select what is being typed.
    expect(box).not.toContain('onPressIn=');
    expect(box).not.toMatch(/(?<!['"])\bselectTextOnFocus\b(?!['"])/);
    expect(box).not.toMatch(/setTimeout|requestAnimationFrame/); // T76: no timers
  });

  // G5 feel review (Device QA 46371756988, rel-709-d4 at font 2.0): the past-workout editor's 44-high boxes cut
  // the top off 09, 35 and 65, so a member could not check what they typed. The phone's own inner padding was
  // the overflow; the log-a-past-workout sheet's 48-high boxes fit. No inner padding top and bottom = same box.
  it('the past-workout editor boxes keep no inner padding top and bottom, so the largest text fits', () => {
    const src = code(read('src/tracker/components/EditSessionHeader.tsx'));
    const boxes = src.match(/<TapSelectInput\b[\s\S]*?\/>/g) ?? [];
    expect(boxes.length).toBe(3);
    for (const b of boxes) expect(b).toMatch(/paddingVertical: 0\b/);
  });
});

// ------------------------------------------------------------------ the phone test types like a person
const FLOWS = [
  'qa/uat-rel-r709-set-row.yaml',
  'qa/uat-rel-r709-machine.yaml',
  'qa/uat-rel-r709-plates.yaml',
  'qa/uat-rel-r709-past.yaml',
  'qa/uat-rel-r709-gym-code.yaml',
];
/** G6: a first key, life events (Home and back; turned and back; screen off and on), then the rest. */
const LIFE = ['qa/uat-rel-r709-life-a.yaml', 'qa/uat-rel-r709-life-b.yaml'];

describe('R-709: part u709', () => {
  it('each flow types one key per inputText with a pause after each, and reads the box after the last', () => {
    for (const f of FLOWS) {
      const lines = read(f).split('\n');
      const keys = lines.map((l, i) => [l, i] as const).filter(([l]) => /^- inputText: "/.test(l));
      expect(keys.length, f).toBeGreaterThanOrEqual(3);
      for (const [l, i] of keys) {
        // one key (after an optional leading space, trap 5), then the pause
        expect(l, `${f}:${i + 1}`).toMatch(/^- inputText: " ?[0-9A-Z.]"$/);
        expect(lines[i + 1], `${f}:${i + 2}`).toBe('- runFlow: sub-r709-pause.yaml');
      }
    }
  });

  // Android closes the keyboard on Home, a turn and screen off (run 46373943674), so after each the member taps the
  // box again (the tap selects the number) and types: the keys after the last tap make what the box must read.
  it('the life-event flows (G6) also type one key per inputText with a pause after each: 64 kept, then 64.5', () => {
    const want = ['64', '64.5'];
    LIFE.forEach((f, n) => {
      const lines = read(f).split('\n');
      let afterTap = '';
      lines.forEach((l, i) => {
        if (/^- tapOn: /.test(l)) afterTap = '';
        if (!/^- inputText: "/.test(l)) return;
        expect(l, `${f}:${i + 1}`).toMatch(/^- inputText: " ?[0-9.]"$/);
        expect(lines[i + 1], `${f}:${i + 2}`).toBe('- runFlow: sub-r709-pause.yaml');
        afterTap += l.replace(/^- inputText: " ?|"$/g, '');
      });
      expect(afterTap, f).toBe(want[n]);
    });
    expect(read(LIFE[0])).toContain('- pressKey: Home');
    expect(read(LIFE[0])).toContain('- assertVisible: "^6$"'); // the first key survives leaving the app
    expect(read(LIFE[1])).toMatch(/visible: "\^64\$"[\s\S]*- assertVisible: "\^64\[\.\]5\$"/);
  });

  it('the pause really waits (a line the app never shows, optional) and is about 1.5 s', () => {
    const pause = read('qa/sub-r709-pause.yaml');
    expect(pause).toContain('timeout: 1500');
    expect(pause).toContain('optional: true');
    expect(allSrc().some(({ src }) => src.includes('R709 pause between two keys'))).toBe(false);
  }, 60_000);

  it('the part runs every flow at the run font (R-1050: never the largest text), and runs alone', () => {
    const sh = read('qa/run-device-qa.sh');
    const part = sh.slice(sh.indexOf('part_u709() {'), sh.indexOf('\n}\n', sh.indexOf('part_u709() {')));
    for (const f of [...FLOWS, ...LIFE]) expect(part).toContain(f.replace('qa/', ''));
    for (const ev of ['user_rotation 1', 'user_rotation 0', 'KEYCODE_SLEEP', 'gate_wake']) expect(part).toContain(ev);
    expect(part.indexOf('uatr709la')).toBeLessThan(part.indexOf('uatr709lb'));
    // R-1050 (owner hard rule 13 Dec 2026): no large-text tests, so the part never changes the font.
    expect(part).not.toContain('font_scale');
    expect(part.indexOf('uatr709n')).toBeLessThan(part.indexOf('uatr709b'));
    expect(sh).toMatch(/^GATE_PARTS="[^"]* u709 [^"]*"$/m);
    // R-884: a u-part is dispatched through upart (it logs "gate part U709 begins" and reruns once if red).
    expect(sh).toContain('qa_runs u709 && ! qa_runs uat && { upart u709 part_u709; }');
    expect(sh).toContain('log "gate part $up begins"');
  });
});

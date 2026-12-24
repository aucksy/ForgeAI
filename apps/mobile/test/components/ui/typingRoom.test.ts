/**
 * R-1156 (25 Dec 2026, iPhone run 51640519688, picture ios-r1131g-8): on the Gym tab the gym code box took the cursor and
 * the iPhone keyboard lay on top of it. The shared page made room for the keyboard on Android only.
 *
 * Every page part that scrolls up and down and can hold a text box must make room for the iPhone keyboard: with React
 * Native's automaticallyAdjustKeyboardInsets, or inside a KeyboardAvoidingView, never with both. A source check: the test
 * lane draws nothing. Proof on a phone: qa/ios-gym-tab-join.yaml, pictures 8a and 8.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { revealTargetY } from '@/lib/screenBottom';

const SRC = resolve(__dirname, '../../../src');
const ROOM = "automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}";

/** Scrolling parts with a text box somewhere in their file and no room of their own. Each needs its reason. */
const NO_ROOM_NEEDED: Record<string, string> = {
  'app/calendar.tsx': 'the search box is the first thing on the page, above any keyboard',
  'app/session/pick.tsx': 'the search box is at the top of the page, above any keyboard',
  'tracker/components/ExercisePickerList.tsx': 'the search box is at the top of the page, above any keyboard',
};

const strip = (s: string) => s.replace(/\r\n/g, '\n').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[\s;{}(),])\/\/[^\n]*/g, '$1');

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(join(dir, e.name)) : e.name.endsWith('.tsx') ? [join(dir, e.name)] : [],
  );
}
const code = new Map(files(SRC).map((f) => [relative(SRC, f).replace(/\\/g, '/'), strip(readFileSync(f, 'utf8'))]));

/** The opening tag at `at`, to its own ">" (braces and arrows inside are stepped over). */
function openTag(s: string, at: number): string {
  let depth = 0;
  for (let i = at; i < s.length; i++) {
    if (s[i] === '{') depth++;
    else if (s[i] === '}') depth--;
    else if (s[i] === '>' && depth === 0) return s.slice(at, i + 1);
  }
  return s.slice(at);
}

/** The text without what is inside each <Name ...>...</Name>. */
const without = (s: string, name: string) => s.replace(new RegExp(`<${name}\\b[\\s\\S]*?</${name}>`, 'g'), '');

const BOX = /<(?:TextInput|TapSelectInput)\b/;
/** Windows of their own: what is in them is not on the page behind. */
const OWN_WINDOW = ['TrackerSheet', 'Sheet', 'Modal'];

/** The file of each part that src exports by name. */
const home = new Map<string, string>();
for (const [f, s] of code) for (const m of s.matchAll(/export (?:function|const) ([A-Z]\w*)/g)) home.set(m[1]!, f);

const holds = new Map<string, boolean>();
/** Does this file draw a text box on the page, itself or through the parts it uses? */
function holdsBox(file: string): boolean {
  const known = holds.get(file);
  if (known !== undefined) return known;
  holds.set(file, false); // two files that use each other end here
  const page = OWN_WINDOW.reduce(without, code.get(file) ?? '');
  const yes = BOX.test(page) || [...page.matchAll(/<([A-Z]\w*)\b/g)].some((m) => home.has(m[1]!) && home.get(m[1]!) !== file && holdsBox(home.get(m[1]!)!));
  holds.set(file, yes);
  return yes;
}

/** The up-and-down scrolling parts of a text that make no room for the iPhone keyboard (`useRef<ScrollView>` is a type, not a part). */
function noRoom(text: string): string[] {
  const s = OWN_WINDOW.reduce(without, without(text, 'KeyboardAvoidingView'));
  return [...s.matchAll(/(?<!\w)<(?:Animated\.)?(?:ScrollView|FlatList|SectionList)(?=[\s<>])/g)]
    .map((m) => openTag(s, m.index))
    .filter((t) => !/\shorizontal\b/.test(t) && !t.includes(ROOM));
}

describe('R-1156: a page with a text box makes room for the iPhone keyboard', () => {
  it('the shared page does it, for all pages that use it', () => {
    expect(noRoom(code.get('components/ui/Screen.tsx')!)).toEqual([]);
    expect(code.get('components/ui/Screen.tsx')).toContain(ROOM);
  });

  it('so does every page that scrolls on its own and holds a box; the few others have a reason here', () => {
    const bad = [...code].filter(([f, s]) => f !== 'components/ui/Screen.tsx' && holdsBox(f) && noRoom(s).length > 0).map(([f]) => f);
    expect(bad.sort()).toEqual(Object.keys(NO_ROOM_NEEDED).sort());
  });

  it('the 4 pages with their own scrolling part are seen as pages with a box', () => {
    for (const f of ['shop/GymTalkScreen.tsx', 'shop/ShopScreen.tsx', 'app/library/new.tsx', 'app/routines/[id].tsx']) {
      expect(holdsBox(f), f).toBe(true);
      expect(code.get(f), f).toContain(ROOM);
    }
  });

  it('never two rooms for one keyboard: no such part, and no scrolling Screen, inside a KeyboardAvoidingView', () => {
    for (const [f, s] of code) {
      for (const m of s.matchAll(/<KeyboardAvoidingView\b[\s\S]*?<\/KeyboardAvoidingView>/g)) {
        expect(m[0].includes('automaticallyAdjustKeyboardInsets'), f).toBe(false);
        for (const t of m[0].matchAll(/<Screen\b/g)) expect(openTag(m[0], t.index), f).toContain('scroll={false}');
      }
    }
  });

  it('negative: the check finds a plain page, and leaves alone a sideways list, a page with room and a type', () => {
    expect(noRoom('<ScrollView ref={r} onScroll={(e) => go(e)}><TextInput /></ScrollView>')).toHaveLength(1);
    expect(noRoom('<ScrollView><TextInput /></ScrollView>')).toHaveLength(1);
    expect(noRoom('<FlatList data={a} />')).toHaveLength(1);
    expect(noRoom('<ScrollView horizontal style={a}></ScrollView>')).toEqual([]);
    expect(noRoom(`<ScrollView ${ROOM}></ScrollView>`)).toEqual([]);
    expect(noRoom('<KeyboardAvoidingView><ScrollView style={a}></ScrollView></KeyboardAvoidingView>')).toEqual([]);
    expect(noRoom('const r = useRef<ScrollView>(null); const l = useRef<FlatList<Row>>(null);')).toEqual([]);
  });
});

describe('R-1156: the box stays in sight when the page changes under an open keyboard', () => {
  // The Gym tab of the picture, in points: the page is 956 high, the keyboard begins at 638, the box ends at 696.
  const page = { boxTop: 648, boxBottom: 696, topCover: 62, margin: 0, current: 0 };

  it('the covered code box moves up until it ends at the keyboard', () => {
    expect(revealTargetY({ ...page, viewHeight: 638 })).toBe(58);
  });
  it('negative: with no keyboard, or a box that shows already, nothing moves', () => {
    expect(revealTargetY({ ...page, viewHeight: 956 })).toBeNull();
    expect(revealTargetY({ ...page, viewHeight: 638, current: 58 })).toBeNull();
  });

  const screen = code.get('components/ui/Screen.tsx')!;
  const from = screen.indexOf('const showTypingBox = useCallback');
  const body = screen.slice(from, screen.indexOf('}, [revealNow]);', from));
  it('iPhone only, with the keyboard open and a box of ours in use; the covered part is taken off the page', () => {
    expect(from).toBeGreaterThan(0);
    expect(body).toContain("if (Platform.OS !== 'ios') return;");
    expect(body).toContain('if (!keyboard || !box) return;');
    expect(body).toContain('Math.max(0, y + h - keyboard.screenY)');
    expect(screen).toContain('viewHeight: scrollH.current - covered');
  });
  it('it runs when the keyboard has opened and at each new page length, and stops with the page', () => {
    expect(screen).toContain("Keyboard.addListener('keyboardDidShow', showTypingBox)");
    expect(screen).toContain('return () => sub.remove();');
    expect(screen).toMatch(/onContentSizeChange=\{\(\) => \{\s*runPendingReveal\(\);\s*showTypingBox\(\);\s*\}\}/);
  });
});

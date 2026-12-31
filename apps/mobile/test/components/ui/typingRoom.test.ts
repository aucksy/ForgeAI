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

import { revealTargetY, typingBoxTargetY, typingRoomOn } from '@/lib/screenBottom';

const SRC = resolve(__dirname, '../../../src');
/** The shared hook on the scrolling part (ui/useTypingRoom.ts). Screen joins it with its own handlers. */
const ROOM = '{...typing}';
const SCREEN_ROOM = 'automaticallyAdjustKeyboardInsets={typing.automaticallyAdjustKeyboardInsets}';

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
    .filter((t) => !/\shorizontal\b/.test(t) && !t.includes(ROOM) && !t.includes(SCREEN_ROOM));
}

describe('R-1156: a page with a text box makes room for the iPhone keyboard', () => {
  it('the shared page does it, for all pages that use it', () => {
    expect(noRoom(code.get('components/ui/Screen.tsx')!)).toEqual([]);
    expect(code.get('components/ui/Screen.tsx')).toContain(SCREEN_ROOM);
  });

  it('so does every page that scrolls on its own and holds a box; the few others have a reason here', () => {
    const bad = [...code].filter(([f, s]) => f !== 'components/ui/Screen.tsx' && holdsBox(f) && noRoom(s).length > 0).map(([f]) => f);
    expect(bad.sort()).toEqual(Object.keys(NO_ROOM_NEEDED).sort());
  });

  it('the 4 pages with their own scrolling part are seen as pages with a box', () => {
    for (const f of ['shop/GymTalkScreen.tsx', 'shop/ShopScreen.tsx', 'app/library/new.tsx', 'app/routines/[id].tsx']) {
      expect(holdsBox(f), f).toBe(true);
      expect(code.get(f), f).toMatch(/ref=\{scrollRef\}[\s\S]{0,500}?\{\.\.\.typing\}/);
      // F671: on the Gym tab the row of tabs lies over the top of the page, so a box comes to rest under it.
      expect(code.get(f), f).toContain(f === 'shop/ShopScreen.tsx' ? 'const typing = useTypingRoom(scrollRef, sections.length > 1 ? GYM_TABS_HEIGHT : 0);' : 'const typing = useTypingRoom(scrollRef);');
    }
  });

  it('never two rooms for one keyboard: no such part, and no scrolling Screen, inside a KeyboardAvoidingView', () => {
    for (const [f, s] of code) {
      for (const m of s.matchAll(/<KeyboardAvoidingView\b[\s\S]*?<\/KeyboardAvoidingView>/g)) {
        expect(m[0].includes('automaticallyAdjustKeyboardInsets') || m[0].includes(ROOM), f).toBe(false);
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

describe('R-1156: only the page in front makes room', () => {
  it('a page behind another page is off: a number pad with a "Done" bar moved it by the height of the keyboard', () => {
    expect(typingRoomOn({ was: false, front: false, keyboardUp: true })).toBe(false);
    expect(typingRoomOn({ was: true, front: false, keyboardUp: false })).toBe(false);
  });
  it('the page in front is on; when it goes behind with the keyboard open it goes off only after the keyboard closed', () => {
    expect(typingRoomOn({ was: false, front: true, keyboardUp: false })).toBe(true);
    const behind = typingRoomOn({ was: true, front: false, keyboardUp: true });
    expect(behind).toBe(true);
    expect(typingRoomOn({ was: behind, front: false, keyboardUp: false })).toBe(false);
  });

  const hook = strip(readFileSync(join(SRC, 'components/ui/useTypingRoom.ts'), 'utf8'));
  it('the hook asks this rule when the page moves and when the keyboard has closed, and lets go of the keyboard', () => {
    expect(hook).toContain('setOn((was) => typingRoomOn({ was, front, keyboardUp: keyboardUp.current }));');
    expect(hook.slice(hook.indexOf("'keyboardDidHide'"))).toContain('setOn((was) => typingRoomOn({ was, front: inFront.current, keyboardUp: false }));');
    expect(hook).toContain('automaticallyAdjustKeyboardInsets: front || on');
    expect(hook).toContain('subs.forEach((s) => s.remove())');
    expect(hook).toContain('if (!ios) return { automaticallyAdjustKeyboardInsets: false };');
  });
  it('both navigators say which page is in front; outside them (welcome, restore) a page counts as in front', () => {
    expect(code.get('app/_layout.tsx')).toMatch(/<PageFront>\s*<ButtonStrip/);
    expect(code.get('app/(tabs)/_layout.tsx')).toContain('screenLayout={({ children }) => <PageFront>{children}</PageFront>}');
    expect(code.get('components/ui/PageFront.tsx')).toContain('value={useIsFocused()}');
    expect(hook).toContain('createContext(true)');
  });
});

describe('R-1156: the box stays in sight when the page changes under an open keyboard', () => {
  // The Gym tab of the picture, in points: the page is 956 high, the keyboard begins at 638, the box ends at 696.
  const page = { boxTop: 648, boxBottom: 696, topCover: 62, current: 0, grew: false };

  it('the covered code box moves up until it ends at the keyboard', () => {
    expect(typingBoxTargetY({ ...page, viewHeight: 638 })).toBe(58);
    expect(typingBoxTargetY({ ...page, viewHeight: 638, grew: true })).toBe(58);
  });
  it('negative: with no keyboard, or a box that shows already, nothing moves', () => {
    expect(typingBoxTargetY({ ...page, viewHeight: 956 })).toBeNull();
    expect(typingBoxTargetY({ ...page, viewHeight: 638, current: 58 })).toBeNull();
    expect(typingBoxTargetY({ ...page, viewHeight: 0, grew: true })).toBeNull();
  });
  it('a message taller than the free space: its bottom is followed as it grows, its top stays when the keyboard opens', () => {
    const tall = { boxTop: 300, boxBottom: 1000, viewHeight: 500, topCover: 0, current: 0 };
    expect(typingBoxTargetY({ ...tall, grew: true })).toBe(500);
    expect(typingBoxTargetY({ ...tall, grew: true, current: 500 })).toBeNull();
    expect(typingBoxTargetY({ ...tall, grew: false })).toBe(300);
    // The card that opens (F438) keeps its old answer.
    expect(revealTargetY({ ...tall, margin: 12 })).toBe(288);
  });

  const hook = strip(readFileSync(join(SRC, 'components/ui/useTypingRoom.ts'), 'utf8'));
  it('the hook looks when the keyboard has opened and at each new page length', () => {
    expect(hook.slice(hook.indexOf("'keyboardDidShow'"), hook.indexOf("'keyboardDidHide'"))).toContain('show(false);');
    expect(hook).toContain('const onContentSizeChange = useCallback(() => show(true), [show]);');
    expect(hook).toContain('Math.max(0, y + h - keyboard.screenY)');
    expect(code.get('components/ui/Screen.tsx')).toMatch(/runPendingReveal\(\);\s*if \(pendingReveal\.current\?\.until !== Number\.POSITIVE_INFINITY\) typing\.onContentSizeChange\?\.\(\);/);
    expect(code.get('components/ui/Screen.tsx')).toContain('typing.onScroll?.(e);');
  });
  it('one tap on a button works while the keyboard is open on the joined Gym tab', () => {
    expect(code.get('shop/ShopScreen.tsx')).toMatch(/ref=\{scrollRef\}\s*keyboardShouldPersistTaps="handled"/);
  });
});

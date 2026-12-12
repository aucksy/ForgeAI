/**
 * R-985 (owner, 11 Dec 2026): the fast build check. At the largest text no title or tab may split a word in the
 * middle ("Exerci / ses" on Exercises, "Summar / y" on the exercise page). Fails with the file and line of every
 * title or tab label not drawn by WholeWordsText (or a one-line shrink). Lock of test fault TF-085.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { EXEMPT, scanApp, scanFile, sizeOfExpr } from './wholeWordsLint';

const SRC = resolve(__dirname, '../../src');

describe('R-985: titles and tabs keep whole words at the largest text', () => {
  it('every title and tab label in the app is guarded', () => {
    const bad = scanApp(SRC).map((f) => `${f.file}:${f.line} ${f.why}: ${f.snippet}`);
    expect(bad).toEqual([]);
  });

  it('the page frame title (Exercises and every titled page) uses WholeWordsText', () => {
    const s = readFileSync(resolve(SRC, 'components/ui/Screen.tsx'), 'utf8');
    expect(s).toMatch(/<WholeWordsText\s+accessibilityRole="header"[\s\S]{0,400}\{title\}\s*<\/WholeWordsText>/);
    // A title that splits a word beside the buttons moves at once to its own full-width line (no shrink chain:
    // on Android the chain stopped early and left "Exercise / s", run 48817093407).
    expect(s).toContain("onNoFit={where === 'row' && sharesRow ? toOwnLine : undefined}");
    expect(s).toContain("noFitAtOnce={where === 'row' && sharesRow}");
    // The move is held in React state: the React Compiler memoizes reads of a plain module Set, so a Set change alone
    // never redrew the header (run 48857866547).
    expect(s).toContain('useState(() => ({ key: lineKey, on: titleOwnLine.has(lineKey) }))');
    expect(s).toMatch(/setOwn\(\(o\) =>/);
    expect(s).toMatch(/ownLine \? \(/);
  });

  it('the false-split box check runs on Android only (the iPhone reports real splits narrower than the box)', () => {
    const s = readFileSync(resolve(SRC, 'components/WholeWordsText.tsx'), 'utf8');
    expect(s).toContain("splitsAWord(lines, words, Platform.OS === 'android' ? box : undefined)");
  });

  it('the exercise page tabs (Summary, History, How to) share one whole-word size', () => {
    const s = readFileSync(resolve(SRC, 'tracker/components/SegmentedTabs.tsx'), 'utf8');
    expect(s).toContain('useWholeWordsRow(');
    expect(s).toMatch(/<WholeWordsText\s+wordsFactor=\{row\.factor\}\s+onWordSplit=\{row\.onWordSplit\}/);
  });

  it('every exempt entry still points at a real site (no stale exemptions)', () => {
    for (const e of EXEMPT) {
      const s = readFileSync(resolve(SRC, e.file), 'utf8');
      expect(s.includes(e.has), `${e.file} no longer has ${e.has}`).toBe(true);
    }
  });

  describe('the check itself', () => {
    it('catches the bug as it was: the frame title and a tab label as plain Text', () => {
      const frame = `<Text\n accessibilityRole="header"\n style={{ fontFamily: type.display, fontSize: type.size.h1 }}>\n{title}\n</Text>`;
      expect(scanFile('components/ui/Screen.tsx', frame)).toHaveLength(1);
      const tabs = `<Pressable accessibilityRole="tab" onPress={() => go()}>\n<Text style={{ fontSize: type.size.body }}>{t.label}</Text>\n</Pressable>`;
      expect(scanFile('x.tsx', tabs).map((f) => f.why)).toEqual(['tab label can split a word at large text']);
    });

    it('passes a guarded title, a one-line shrink and a small heading', () => {
      const ok = [
        `<WholeWordsText accessibilityRole="header" style={{ fontSize: type.size.h1 }}>{title}</WholeWordsText>`,
        `<Text numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: type.display, fontSize: type.size.h2 }}>{x}</Text>`,
        `<Text accessibilityRole="header" style={{ fontFamily: type.heading, fontSize: type.size.h3 }}>Recent</Text>`,
      ].join('\n');
      expect(scanFile('x.tsx', ok)).toEqual([]);
    });

    it('a word in a fixed-width column ("Se / t" on the iPhone) must be guarded; a number there is fine', () => {
      expect(scanFile('x.tsx', `<Text style={[label(), { width: 28 }]}>Set</Text>`).map((f) => f.why)[0]).toMatch(/column label/);
      expect(scanFile('x.tsx', `<Text style={[cell(), { width: 56 }]}>{'% of max'}</Text>`)).toHaveLength(1);
      expect(scanFile('x.tsx', `<Text style={{ width: 18, fontSize: type.size.sub }}>{i + 1}</Text>`)).toEqual([]);
      expect(scanFile('x.tsx', `<WholeWordsText style={[label(), { width: 28 }]}>Set</WholeWordsText>`)).toEqual([]);
    });

    it('R-1023: a fixed width from a style constant and words from a words object count too ("Nam / e")', () => {
      const bad = `const key = { fontSize: type.size.body, width: 64 } as const;\n<Text style={key}>{W.nameRow}</Text>`;
      expect(scanFile('x.tsx', bad).map((f) => f.why)[0]).toMatch(/column label/);
      const ok = `const key = { fontSize: type.size.body, minWidth: 64, flexShrink: 0 } as const;\n<Text style={key}>{W.nameRow}</Text>`;
      expect(scanFile('x.tsx', ok)).toEqual([]);
      const num = `const cell = { width: 40 } as const;\n<Text style={cell}>{i + 1}</Text>`;
      expect(scanFile('x.tsx', num)).toEqual([]);
    });

    it('a heading whose size it cannot read counts as big; a style variable is read', () => {
      expect(scanFile('x.tsx', `<Text accessibilityRole="header" style={{ fontSize: size }}>{a}</Text>`)).toHaveLength(1);
      const viaVar = `const heading = { fontFamily: type.display, fontSize: type.size.h2 };\n<Text accessibilityRole="header" style={heading}>{a}</Text>`;
      expect(scanFile('x.tsx', viaVar)).toHaveLength(1);
      const small = `const heading = { fontSize: type.size.sub };\n<Text accessibilityRole="header" style={heading}>{a}</Text>`;
      expect(scanFile('x.tsx', small)).toEqual([]);
    });

    it('WholeWordsText with an icon or styled piece inside fails (the guard would step aside)', () => {
      const s = `<WholeWordsText accessibilityRole="header" style={{ fontSize: type.size.h1 }}>Hi <Text>there</Text></WholeWordsText>`;
      expect(scanFile('x.tsx', s).map((f) => f.why)[0]).toMatch(/plain words/);
    });

    it('reads sizes: tokens, numbers, a ternary takes the larger, an unknown is null', () => {
      expect(sizeOfExpr('type.size.h1')).toBe(28);
      expect(sizeOfExpr('v.big ? type.size.h2 : type.size.h3')).toBe(22);
      expect(sizeOfExpr('32')).toBe(32);
      expect(sizeOfExpr('size')).toBeNull();
    });
  });
});

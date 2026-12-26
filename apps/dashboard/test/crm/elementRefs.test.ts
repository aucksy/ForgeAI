// R-1320 (26 Dec 2026): the Help page made a handle for its list (useRef) and read it, but no element had it. The code
// that notes "this reply was read" then did nothing, with no error, and the bell kept its dot for ever. TypeScript cannot
// see that. This test reads every screen of the panel: a handle for an element must be given to an element.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = join(__dirname, '../../src');

/** The element handles of one file that no element gets. */
function loose(code: string): string[] {
  const text = code.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|\s)\/\/[^\n]*/g, ' ');
  return [...text.matchAll(/const (\w+) = useRef<[^>(]*(?:HTML|SVG)\w*[^>(]*>\(/g)].flatMap((m) => {
    const name = m[1] ?? '';
    // Any use of the bare name gives it away (ref={name}, ref={x ? name : undefined}, useFocus(name)); `name.current` only reads it.
    const rest = text.replace(m[0], ' ').replace(/(['"`])(?:(?!\1)[^\\\n]|\\.)*\1/g, ' ');
    return new RegExp(`(?:[({,?:]|=>|return)\\s*${name}\\b(?!\\.current|\\s*=)`).test(rest) || new RegExp(`\\b${name}\\.current\\s*=[^=]`).test(rest) ? [] : [name];
  });
}

describe('handles of elements in the panel', () => {
  it('finds a handle that no element has, and lets a used one pass', () => {
    const made = 'const list = useRef<HTMLDivElement>(null);\n';
    expect(loose(`${made}// the list stands below\nif (!list.current) return;`)).toEqual(['list']);
    expect(loose(`${made}<div ref={list}>`)).toEqual([]);
    expect(loose(`${made}<p ref={last ? list : undefined} />`)).toEqual([]);
    expect(loose(`${made}useFocusTrap(list);`)).toEqual([]);
  });

  it('gives every handle to an element', () => {
    const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f));
    expect(files.length).toBeGreaterThan(50);
    const bad = files.flatMap((f) => loose(readFileSync(join(SRC, f), 'utf8')).map((name) => `${relative(SRC, join(SRC, f)).replace(/\\/g, '/')}: ${name}`));
    expect(bad).toEqual([]);
  });
});

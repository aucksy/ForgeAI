/**
 * R-1132: a phone flow can make a read fail on purpose (mettleup://qa-draft?reads=fail, mettleup://qa-fail?at=<place>).
 * The app then logs "[ForgeErr]", and the crash scan of the round calls that an app error, unless the part has a line
 * in expected-errors.txt. Run 51665857278 (25 Dec 2026) went red because part u1132 had none. This reads every flow
 * that run-device-qa.sh starts, with the flows it calls.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

const QA = resolve(__dirname, '../../qa');
const text = (file: string): string => readFileSync(resolve(QA, file), 'utf8').split('\r').join('');
const script = text('run-device-qa.sh');
const files = new Set(readdirSync(QA).filter((f) => f.endsWith('.yaml')));

/** Does this flow, or a flow that it calls, make a read fail on purpose? */
function failsOnPurpose(file: string, seen = new Set<string>()): boolean {
  if (seen.has(file) || !files.has(file)) return false;
  seen.add(file);
  const words = text(file)
    .split('\n')
    .filter((l) => !/^\s*#/.test(l))
    .join('\n');
  if (/qa-draft\?reads=fail|qa-fail\?at=/.test(words)) return true;
  return [...words.matchAll(/(?:runFlow|file):\s*["']?([\w.-]+\.yaml)/g)].some((m) => failsOnPurpose(m[1], seen));
}

/** The parts with a line in expected-errors.txt: named in the line itself, or in the loop right above it. */
function expectedParts(sh: string): Set<string> {
  const lines = sh.split('\n');
  const out = new Set<string>();
  lines.forEach((line, i) => {
    if (!/^\s*[^#]*expected-errors\.txt/.test(line)) return;
    const near = /for \w+ in /.test(line) ? line : `${/^\s*for \w+ in /.test(lines[i - 1] ?? '') ? lines[i - 1] : ''} ${line}`;
    for (const m of near.matchAll(/\b[A-Z][A-Z0-9]{2,}\b/g)) out.add(m[0]);
  });
  return out;
}

describe('a phone test that fails a read on purpose says so', () => {
  const flows = [...script.matchAll(/^\s*[^#\n]*?\buat_flow (\w+) ([\w.-]+\.yaml)/gm)].map((m) => ({ part: m[1].toUpperCase(), file: m[2] }));
  const onPurpose = flows.filter((f) => failsOnPurpose(f.file));

  it('finds the parts that do it', () => {
    const parts = onPurpose.map((f) => f.part);
    expect(parts).toContain('UATR1132');
    expect(parts).toContain('UATR634A');
  });

  it('each of them has its line in expected-errors.txt', () => {
    const expected = expectedParts(script);
    expect(onPurpose.filter((f) => !expected.has(f.part))).toEqual([]);
  });

  it('a part with no line is found', () => {
    expect(expectedParts('printf x UATR1 y >> "$OUT/expected-errors.txt"\n# UATR2 expected-errors.txt').has('UATR2')).toBe(false);
  });
});

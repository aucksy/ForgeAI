/**
 * R-1300 (T4): no button of the app reads "OK" (house rule: a button says what the tap does). It reads every source file.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

import { expect, it } from 'vitest';

const SRC = join(__dirname, '../../src');
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(p) ? [p] : [];
  });
const OK_BUTTON = /\b(?:confirmLabel|cancelLabel|label)\s*[:=]\s*\{?\s*['"`]ok['"`]/i;

it('the rule finds the three ways to write such a button', () => {
  for (const s of ["confirmLabel: 'OK',", '<PrimaryButton label="OK" />', "label={'Ok'}"]) expect(s).toMatch(OK_BUTTON);
  expect("confirmLabel: 'Close',").not.toMatch(OK_BUTTON);
});

it('no button reads "OK"', () => {
  const bad = files(SRC).filter((f) => OK_BUTTON.test(readFileSync(f, 'utf8')));
  expect(bad.map((f) => relative(SRC, f).replace(/\\/g, '/'))).toEqual([]);
});

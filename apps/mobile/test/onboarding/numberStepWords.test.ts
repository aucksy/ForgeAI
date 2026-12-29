/**
 * R-1081 F405 (change onboarding-signup-fixes, task 3.3; gap type WORDS-RULE-NOT-SCANNED). A member, owner, desk
 * person or trainer VERIFIES a number with WhatsApp, never "checks" it (words rule; "check in" is only for gym
 * visits). The words guard reads only new lines, so old lines kept the old word. This test reads WHOLE files of the
 * number step in all three surfaces (the member app, the join web page, the panel sign-in) and fails on any string
 * literal that uses the old word next to "number", "WhatsApp", "message" or "code". Comments are not read.
 */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

const MOBILE = path.resolve(__dirname, '../..');
const DASH = path.resolve(MOBILE, '../dashboard');

const inDir = (dir: string, ext: RegExp): string[] =>
  readdirSync(dir)
    .filter((f) => ext.test(f))
    .map((f) => path.join(dir, f));

export const NUMBER_STEP_FILES: string[] = [
  ...inDir(path.join(MOBILE, 'src/onboarding'), /\.ts$/),
  ...inDir(path.join(MOBILE, 'src/onboarding/components'), /\.tsx$/),
  path.join(MOBILE, 'src/shop/VerifyMembership.tsx'),
  path.join(MOBILE, 'src/app/find-gym.tsx'),
  path.join(MOBILE, 'src/components/settings/PhoneBackup.tsx'),
  path.join(DASH, 'public/join-online.html'),
  ...inDir(path.join(DASH, 'src/crm/auth'), /\.tsx?$/),
];

const OLD_WORD = /\b[Cc]heck(s|ing|ed)?\b(?! ?in)/;
const STEP_WORD = /number|WhatsApp|message|code/;
/** A hidden name of a part for the phone tests (testID): nobody reads it. */
const HIDDEN_NAME = /^[a-z0-9]+(-[a-z0-9]+)+$/;

/** The file with comments blanked out (line, block and HTML comments); string contents kept. */
function withoutComments(src: string): string {
  return src
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .split('\n')
    .map((line) => (/^\s*\/\//.test(line) ? '' : line.replace(/(^|[^:'"`\\])\/\/(?!\/).*$/, '$1')))
    .join('\n');
}

/** Every one-line string literal ('...', "...", `...`) in the text. */
function literals(src: string): string[] {
  const out: string[] = [];
  const re = /'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g;
  for (let m = re.exec(src); m; m = re.exec(src)) out.push(m[1] ?? m[2] ?? m[3] ?? '');
  return out;
}

export function oldWordHits(file: string): string[] {
  return literals(withoutComments(readFileSync(file, 'utf8'))).filter((s) => OLD_WORD.test(s) && STEP_WORD.test(s) && !HIDDEN_NAME.test(s));
}

describe('no old word left on the number step (owner rule, F405)', () => {
  it('reads every file of the step (the list is not empty)', () => {
    expect(NUMBER_STEP_FILES.length).toBeGreaterThan(20);
  });

  it.each(NUMBER_STEP_FILES.map((f) => [path.relative(path.resolve(MOBILE, '../..'), f), f]))('%s', (_rel, file) => {
    expect(oldWordHits(file)).toEqual([]);
  });

  it('the scan catches the old lines and lets check-in lines pass', () => {
    const hit = (s: string) => OLD_WORD.test(s) && STEP_WORD.test(s);
    expect(hit('Checking your number…')).toBe(true); // old words on purpose: the scan must catch them
    expect(hit('We could not check the number.')).toBe(true);
    expect(hit('Still checking for the message…')).toBe(true);
    expect(hit('Check in with your gym code')).toBe(false);
    expect(hit('Verifying your number…')).toBe(false);
  });
});

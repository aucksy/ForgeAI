/**
 * R-1303: a result that appears on the page is also said to a screen reader, by the app's one way (useAnnounce): one
 * time, on Android and iPhone. A line with a live region as well is said two times on Android.
 */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { notFoundCard, signInResultLine, type SignInMatch } from '@/onboarding/phoneSignIn';

const src = (f: string): string => readFileSync(join(resolve(__dirname, '../../src'), f), 'utf8');
const match = (gymName: string, role: SignInMatch['role'] = 'member'): SignInMatch => ({ gymId: gymName, gymName, role }) as SignInMatch;

describe('the results that a screen reader says', () => {
  it('the phone sign-in: one gym by name, several by number, none by the title of the card', () => {
    expect(signInResultLine({ kind: 'found', matches: [match('Iron Den', 'trainer')] }, null)).toBe('We found you: trainer at Iron Den.');
    expect(signInResultLine({ kind: 'found', matches: [match('Iron Den'), match('Fit Hub')] }, null)).toBe('We found you at 2 gyms. Pick the gym to open in the app.');
    expect(signInResultLine({ kind: 'none' }, null)).toBe(notFoundCard(null).title);
    const back = { workouts: 12, profile: true } as Parameters<typeof notFoundCard>[0];
    expect(signInResultLine({ kind: 'none' }, back)).toBe(notFoundCard(back).title);
    expect(signInResultLine({ kind: 'entering', gymName: 'Iron Den' }, null)).toBe('Opening Iron Den…');
    for (const kind of ['form', 'checking', 'waiting', 'saving']) expect(signInResultLine({ kind }, null)).toBeNull();
  });

  for (const [file, lines] of [
    ['onboarding/components/WelcomePhone.tsx', ['error ? null : signInResultLine(step, restored)', "step.kind === 'saving' ? null : backupLine"]],
    ['onboarding/components/BootErrorScreen.tsx', ['saveNote']],
    ['components/settings/BackupCard.tsx', ['note', 'error', 'saveNote?.text']],
  ] as const) {
    it(`${file} gives each result line to useAnnounce`, () => {
      const code = src(file);
      for (const l of lines) expect(code, l).toContain(`useAnnounce(${l});`);
    });
  }

  it('both cards that save a file say their result', () => {
    expect(src('components/settings/BackupCard.tsx').split('useAnnounce(saveNote?.text);')).toHaveLength(3);
  });

  it('no result line is said two times', () => {
    expect(src('components/settings/BackupCard.tsx')).not.toContain('accessibilityLiveRegion');
    expect(src('onboarding/components/BootErrorScreen.tsx')).toMatch(/\{saveNote \? <Text style=/);
    const phone = src('onboarding/components/WelcomePhone.tsx');
    expect(phone).toContain('<Text testID="welcome-phone-backup"');
    // One live region is left: "Checking" while the number signs in, which is no result.
    expect(phone.split('accessibilityLiveRegion')).toHaveLength(2);
  });
});

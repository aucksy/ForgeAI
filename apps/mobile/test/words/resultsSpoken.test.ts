/**
 * R-1303: the words that a screen reader says for each result of the phone sign-in. That each page says its result one
 * time is proven on the drawn pages: test/words/drawnResultsSpoken.test.ts.
 */
import { describe, expect, it } from 'vitest';

import { notFoundCard, signInResultLine, type SignInMatch } from '@/onboarding/phoneSignIn';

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
});

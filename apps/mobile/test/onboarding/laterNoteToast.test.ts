/**
 * Final-merge item 9 (15 Dec 2026): the short note after "Verify later", "You stay at <gym>" and "Still offline"
 * shows on BOTH phones as the prototype draws it (a toast). Android: the system toast. iPhone has no system toast:
 * the app's own note (LaterNoteHost, mounted once in the root layout) shows it, and VoiceOver reads it.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const fakeRN = vi.hoisted(() => ({
  Platform: { OS: 'android' as 'ios' | 'android' },
  ToastAndroid: { LONG: 1, show: vi.fn() },
  AccessibilityInfo: { announceForAccessibility: vi.fn() },
}));
vi.mock('react-native', () => fakeRN);

const src = (p: string): string => readFileSync(resolve(__dirname, '../../src', p), 'utf8');

beforeEach(async () => {
  fakeRN.ToastAndroid.show.mockClear();
  fakeRN.AccessibilityInfo.announceForAccessibility.mockClear();
  const { useLaterNote } = await import('@/onboarding/laterNote');
  useLaterNote.setState({ note: null });
});

describe('the note after Verify later shows on both phones', () => {
  it('iPhone: the app draws the note (and VoiceOver reads it); it goes away by itself', async () => {
    fakeRN.Platform.OS = 'ios';
    const { showLaterNote, useLaterNote, clearLaterNote } = await import('@/onboarding/laterNote');
    showLaterNote('Verify your number anytime on the Gym tab to join Iron Den Gym.');
    const n = useLaterNote.getState().note;
    expect(n?.text).toBe('Verify your number anytime on the Gym tab to join Iron Den Gym.');
    expect(fakeRN.AccessibilityInfo.announceForAccessibility).toHaveBeenCalledTimes(1);
    expect(fakeRN.ToastAndroid.show).not.toHaveBeenCalled();
    clearLaterNote(n!.id);
    expect(useLaterNote.getState().note).toBeNull();
  });
  it('Android: the system toast, and no second note drawn by the app', async () => {
    fakeRN.Platform.OS = 'android';
    const { showLaterNote, useLaterNote } = await import('@/onboarding/laterNote');
    showLaterNote('You stay at Iron Den Gym. Nothing changes.');
    expect(fakeRN.ToastAndroid.show).toHaveBeenCalledWith('You stay at Iron Den Gym. Nothing changes.', 1);
    expect(useLaterNote.getState().note).toBeNull();
  });
  it('must not: an older note\'s timer never clears a newer note', async () => {
    fakeRN.Platform.OS = 'ios';
    const { showLaterNote, useLaterNote, clearLaterNote } = await import('@/onboarding/laterNote');
    showLaterNote('first');
    const old = useLaterNote.getState().note!.id;
    showLaterNote('second');
    clearLaterNote(old);
    expect(useLaterNote.getState().note?.text).toBe('second');
  });
  it('wiring: the host is mounted once in the root layout, outside the rebuilt screen; Still offline uses the same note', () => {
    const l = src('app/_layout.tsx');
    expect(l.match(/<LaterNoteHost \/>/g)?.length).toBe(1);
    const h = src('onboarding/components/LaterNoteHost.tsx');
    expect(h).toContain('testID="later-note"');
    expect(h).toContain('pointerEvents="none"');
    expect(src('onboarding/components/SignFirst.tsx')).toContain('showLaterNote(SIGN_FIRST_WORDS.stillOffline)');
  });
});

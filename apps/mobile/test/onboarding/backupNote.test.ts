/**
 * R-1081 F421 (change onboarding-signup-fixes, design D6, review B1; task 1.5). After the WhatsApp proof the join
 * path shows "Verifying your number…" (never the line about saving workouts). If signing in with the proof itself
 * fails, the backup note "Your backup is not on yet. ..." shows once after landing. Passing the 20-second cap alone
 * never sets it: the sign-in keeps going. Settings' own backup keeps its saving line.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { GYM_FIRST_WORDS, watchProofSignIn } from '@/onboarding/gymFirst';

const SRC = path.resolve(__dirname, '../../src');
const read = (rel: string): string => readFileSync(path.join(SRC, rel), 'utf8');
const after = <T>(ms: number, v: T, fail = false): Promise<T> =>
  new Promise((ok, no) => setTimeout(() => (fail ? no(v) : ok(v)), ms));

describe('the backup note flag (D6, B1)', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('an error answer from the sign-in sets it', async () => {
    const onFail = vi.fn();
    await watchProofSignIn(Promise.resolve({ kind: 'error', words: 'no' }), onFail);
    expect(onFail).toHaveBeenCalledTimes(1);
  });

  it('an error that comes after the 20-second cap still sets it', async () => {
    vi.useFakeTimers();
    const onFail = vi.fn();
    const done = watchProofSignIn(after(25_000, { kind: 'error', words: 'late' }), onFail);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(onFail).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(5_000);
    await done;
    expect(onFail).toHaveBeenCalledTimes(1);
  });

  it('a sign-in that throws sets it, and the watch never rejects', async () => {
    const onFail = vi.fn();
    await expect(watchProofSignIn(Promise.reject(new Error('net')), onFail)).resolves.toBeUndefined();
    expect(onFail).toHaveBeenCalledTimes(1);
  });

  it('negative: a slow sign-in (25 s) that ends well never sets it', async () => {
    vi.useFakeTimers();
    const onFail = vi.fn();
    const done = watchProofSignIn(after(25_000, { kind: 'signed-in' }), onFail);
    await vi.advanceTimersByTimeAsync(25_000);
    await done;
    expect(onFail).not.toHaveBeenCalled();
  });

  it('the proof sign-in sets the store flag through it; the 20-second race never does', () => {
    const api = read('onboarding/gymFirstApi.ts');
    expect(api).toContain('const done = watchProofSignIn(acc.signIn({ phone: { proof, firstName, mobile10: mobile } }), () => useGymFirst.setState({ backupNote: true }));');
    expect(api.match(/backupNote: true/g)).toHaveLength(1);
  });

  it('the note shows once after landing (welcome, its found path, the app join), then clears', () => {
    const api = read('onboarding/gymFirstApi.ts');
    expect(api).toMatch(/export function showBackupNoteOnce\(\): boolean \{\s*if \(!useGymFirst\.getState\(\)\.backupNote\) return false;\s*useGymFirst\.setState\(\{ backupNote: false \}\);\s*showLaterNote\(PHONE_ACCOUNT_WORDS\.backupOff\);/);
    expect(api).toMatch(/if \(r === 'in'\) \{\s*clearJoined\(\);\s*showBackupNoteOnce\(\);/);
    expect(read('onboarding/components/WelcomeScreen.tsx')).toMatch(/if \(r === 'in'\) \{\s*clearJoined\(\);\s*showBackupNoteOnce\(\);/);
    expect(read('shop/InviteScreen.tsx')).toMatch(/const toGym = \(\): void => \{\s*(\/\/.*\s*)?const gone = letGoIfGone\(\);\s*clearJoined\(\);\s*showBackupNoteOnce\(\);/);
  });
});

describe('no saving line on the join path (owner case F421)', () => {
  it('the verify screen shows "Verifying your number…" while it saves', () => {
    expect(GYM_FIRST_WORDS.checking).toBe('Verifying your number…');
    const v = read('shop/VerifyMembership.tsx');
    expect(v).toContain("busyLine={step === 'saving' || step === 'checking' ? GYM_FIRST_WORDS.checking : null}");
    expect(v).not.toContain('PHONE_ACCOUNT_WORDS');
  });

  it('the welcome phone step says the same while it saves', () => {
    const w = read('onboarding/components/WelcomePhone.tsx');
    const saving = w.slice(w.indexOf("{step.kind === 'saving' ? ("), w.indexOf('{backupLine && step.kind'));
    expect(saving).toContain('{GYM_FIRST_WORDS.checking}');
    expect(saving).not.toContain('PHONE_ACCOUNT_WORDS.saving');
  });

  it('still works: Settings backup keeps its own saving line', () => {
    expect(read('components/settings/PhoneBackup.tsx')).toContain('PHONE_ACCOUNT_WORDS.saving');
  });
});

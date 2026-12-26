/**
 * R-1081 owner bug (21 Dec 2026): a member who joined a gym through the app signed in on a cleared phone and went
 * straight to Workout with no "Welcome back" and no WhatsApp verify, because Profile's gym name (the only gym the
 * server copy carries) was never written by any join path. The gym link's name now fills an EMPTY Profile gym name.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

import { applyGymName, gymNameToFill, gymNameWrite, type GymNameDeps } from '@/onboarding/gymNameFill';
import { welcomeBackFrom } from '@/onboarding/welcomeBackMark';

// welcomeBackMark reads `meta` through '@/db' (the phone's database): not used by welcomeBackFrom.
vi.mock('@/db', () => ({ getMeta: vi.fn(async () => null), setMeta: vi.fn(async () => undefined) }));

const deps = (link: string | null | undefined, answer: 'filled' | 'kept' | 'noProfile' = 'filled') => {
  const fill = vi.fn<GymNameDeps['fill']>(async () => answer);
  return { d: { linkGymName: () => link, fill } satisfies GymNameDeps, fill };
};

describe('gymNameToFill (pure)', () => {
  it('tidies spaces and keeps the gym name', () => {
    expect(gymNameToFill('  Crispy   Curves ')).toBe('Crispy Curves');
  });
  it('gives nothing with no link or an empty name', () => {
    expect(gymNameToFill(null)).toBeNull();
    expect(gymNameToFill(undefined)).toBeNull();
    expect(gymNameToFill('   ')).toBeNull();
  });
  it('cuts a long name to the form limit (60)', () => {
    expect(gymNameToFill('A'.repeat(80))).toHaveLength(60);
  });
});

describe('applyGymName', () => {
  it('writes the link gym name into Profile', async () => {
    const { d, fill } = deps('Crispy Curves');
    expect(await applyGymName(d)).toBe('filled');
    expect(fill).toHaveBeenCalledWith('Crispy Curves');
  });
  it('negative: no gym link writes nothing', async () => {
    const { d, fill } = deps(null);
    expect(await applyGymName(d)).toBe('none');
    expect(fill).not.toHaveBeenCalled();
  });
  it('negative: a gym name she typed stays (the database keeps it: kept)', async () => {
    const { d } = deps('Crispy Curves', 'kept');
    expect(await applyGymName(d)).toBe('kept');
  });
  it('never throws when the write fails', async () => {
    const fill = vi.fn<GymNameDeps['fill']>(async () => {
      throw new Error('db closed');
    });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(await applyGymName({ linkGymName: () => 'Crispy Curves', fill })).toBe('none');
    warn.mockRestore();
  });
});

describe('gymNameWrite (pure): when the link\'s gym goes into Profile', () => {
  it.each([
    ['an empty name', '', null, 'fill'],
    ['only spaces', '  ', null, 'fill'],
    ['no name yet', null, 'Gym A', 'fill'],
    ['a name that she typed', 'My gym', null, 'keep'],
    ['a name that she typed over the saved one', 'My gym', 'Gym A', 'keep'],
    ['the name of the saved copy (R-1340)', 'Gym A', 'Gym  A ', 'replace'],
    ['the same gym', 'Gym B', 'Gym B', 'keep'],
  ] as const)('%s', (_name, inProfile, fromCopy, want) => {
    expect(gymNameWrite(inProfile, fromCopy, 'Gym B')).toBe(want);
  });
});

describe('his case: the gym survives a new phone', () => {
  it('a saved profile with no gym name goes straight in (what he saw); with the filled name, back mode opens', () => {
    expect(welcomeBackFrom({ name: 'Aakash', gym_name: '' }, 0, null)).toBeNull();
    const filled = gymNameToFill('Crispy Curves');
    expect(welcomeBackFrom({ name: 'Aakash', gym_name: filled }, 0, null)?.gymName).toBe('Crispy Curves');
  });
});

describe('wiring (source reads)', () => {
  const src = (p: string) => readFileSync(resolve(__dirname, '../../src', p), 'utf8');
  it('the app fills it when set up and again when the gym link changes, never in the demo', () => {
    const layout = src('app/_layout.tsx');
    expect(layout).toContain('void applyGymName(deviceGymNameDeps(gymName, member));');
    expect(layout).toMatch(/const changed = s\.link\?\.gymName !== prev\.link\?\.gymName \|\| s\.link\?\.memberId !== prev\.link\?\.memberId;\s*if \(changed && !useOnboarding\.getState\(\)\.demo\) void applyGymName/);
  });
});

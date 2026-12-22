/**
 * R-1099 F445, review of change 1b: "Your {gym} membership is verified." shows only when the Find my gym proof really
 * linked the member to THIS gym (findGymApi.claimIfJoined). A proof for gym A and a join of gym B: no card. A refused
 * link: no card. The link for the same gym: the card, with that gym's name.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const claim = vi.hoisted(() => ({ answer: { ok: true } as { ok: boolean; problem?: string }, calls: 0 }));
const note = vi.hoisted(() => ({ shown: [] as string[] }));

vi.mock('@/shop/gymApi', () => ({
  apiClaimPhone: async () => {
    claim.calls += 1;
    return claim.answer;
  },
  apiFindGyms: async () => null,
}));
vi.mock('@/plan/memberPlanStore', () => ({ noteFoundGym: () => undefined }));
vi.mock('@/shop/verifiedNote', () => ({
  showVerifiedNote: (gym: string) => {
    note.shown.push(gym);
    return true;
  },
}));

import { claimIfJoined, forgetFound, rememberFound } from '@/shop/findGymApi';
import type { FoundGym } from '@/shop/findGym';
import type { GymLink } from '@/shop/types';

const gymA: FoundGym = { gymId: 'gym-a', gymName: 'Iron Paradise', joinCode: 'IRONPA', endsOn: null, pass: false };
const linkTo = (gymId: string, gymName: string): GymLink =>
  ({ gymId, gymName, memberId: 'm1', memberKey: 'k1', joinCode: 'XXXXXX' }) as unknown as GymLink;

beforeEach(() => {
  forgetFound();
  claim.answer = { ok: true };
  claim.calls = 0;
  note.shown = [];
});

describe('claimIfJoined: the verified card only for the gym the proof linked', () => {
  it('proof for gym A, joined gym B: no link asked for, no card', async () => {
    rememberFound('proof-1', gymA, '9876543210');
    await claimIfJoined(linkTo('gym-b', 'Crispy Curves'));
    expect(claim.calls).toBe(0);
    expect(note.shown).toEqual([]);
  });

  it('proof for the same gym, link refused: no card', async () => {
    rememberFound('proof-1', gymA, '9876543210');
    claim.answer = { ok: false, problem: 'NO_MATCH' };
    await claimIfJoined(linkTo('gym-a', 'Iron Paradise'));
    expect(claim.calls).toBe(1);
    expect(note.shown).toEqual([]);
  });

  it('proof for the same gym, link ok: the card for that gym, once', async () => {
    rememberFound('proof-1', gymA, '9876543210');
    await claimIfJoined(linkTo('gym-a', 'Iron Paradise'));
    expect(note.shown).toEqual(['Iron Paradise']);
    // The proof is used up: a second call links nothing and shows nothing.
    await claimIfJoined(linkTo('gym-a', 'Iron Paradise'));
    expect(claim.calls).toBe(1);
    expect(note.shown).toEqual(['Iron Paradise']);
  });

  it('no proof waiting: no card', async () => {
    await claimIfJoined(linkTo('gym-a', 'Iron Paradise'));
    expect(note.shown).toEqual([]);
  });
});

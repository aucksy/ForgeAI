/**
 * R-1099 F445, review of change 1b: "Your {gym} membership is verified." shows only when the Find my gym proof really
 * linked the member to THIS gym (findGymApi.claimIfJoined). A proof for gym A and a join of gym B: no card. A refused
 * link: no card. The link for the same gym: the card, with that gym's name.
 * R-1140: a link with no answer is owed, and the later try shows the same card with the same end date.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const claim = vi.hoisted(() => ({ answer: { ok: true } as { ok: boolean; problem?: string }, calls: 0, during: null as null | (() => void | Promise<void>) }));
const note = vi.hoisted(() => ({ shown: [] as string[], found: [] as unknown[][] }));
const phone = vi.hoisted(() => ({ link: null as unknown, membership: null as unknown, mem: new Map<string, string>() }));

vi.mock('@/shop/gymApi', () => ({
  apiClaimPhone: async () => {
    claim.calls += 1;
    const answer = claim.answer;
    const during = claim.during;
    claim.during = null;
    await during?.();
    return answer;
  },
  apiFindGyms: async () => null,
  apiMembership: async () => phone.membership,
}));
vi.mock('@/plan/memberPlanStore', () => ({ noteFoundGym: (...a: unknown[]) => void note.found.push(a) }));
vi.mock('@/shop/gymStore', () => ({ useGymShop: { getState: () => ({ link: phone.link }), persist: { hasHydrated: () => true } } }));
vi.mock('@/lib/outboxSenders', () => ({ startOutbox: () => undefined }));
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (k: string) => phone.mem.get(k) ?? null,
    setItem: async (k: string, v: string) => void phone.mem.set(k, v),
    removeItem: async (k: string) => void phone.mem.delete(k),
  },
}));
vi.mock('@/shop/verifiedNote', () => ({
  showVerifiedNote: (gym: string) => {
    note.shown.push(gym);
    return true;
  },
}));

import { readOutbox } from '@/lib/outbox';
import { askWhoIsSignedIn, claimIfJoined, dropLooseProof, forgetFound, looseProof, noteFoundFor, rememberFound } from '@/shop/findGymApi';
import { sendGymLink, whenOwedEnds } from '@/shop/gymLinkOwed';
import { showVerifiedNote } from '@/shop/verifiedNote';
import type { FoundGym } from '@/shop/findGym';
import type { GymLink } from '@/shop/types';

const gymA: FoundGym = { gymId: 'gym-a', gymName: 'Iron Paradise', joinCode: 'IRONPA', endsOn: null, pass: false };
const linkTo = (gymId: string, gymName: string): GymLink =>
  ({ gymId, gymName, memberId: 'm1', memberKey: 'k1', joinCode: 'XXXXXX' }) as unknown as GymLink;

beforeEach(() => {
  forgetFound();
  claim.answer = { ok: true };
  claim.calls = 0;
  claim.during = null;
  askWhoIsSignedIn(() => null);
  note.shown = [];
  note.found = [];
  phone.link = null;
  phone.membership = { ok: true, data: { ok: false, problem: 'NO_PHONE' } };
  phone.mem.clear();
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

describe('R-1140: the link got no answer', () => {
  const link = linkTo('gym-a', 'Iron Paradise');
  const kept = { route: 'proof', memberId: 'm1', gymId: 'gym-a', person: null };
  const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 15));
  // What gymFirstApi.ts registers, for a member with no verify page open.
  whenOwedEnds({
    linked: (l, proof) => {
      dropLooseProof(proof);
      noteFoundFor(l);
      showVerifiedNote(l.gymName);
    },
    over: (_l, _why, proof) => dropLooseProof(proof),
    personNow: () => null,
  });
  const joinWith = async (problem: string): Promise<void> => {
    rememberFound('proof-1', { ...gymA, endsOn: '2027-03-31' }, '9876500101');
    phone.link = link;
    claim.answer = { ok: false, problem };
    await claimIfJoined(link);
    await settle();
  };
  afterEach(() => void vi.restoreAllMocks());

  it('a later try links her: the card one time, and the end date that the search showed', async () => {
    await joinWith('OFFLINE');
    expect(note.shown).toEqual([]);
    expect((await readOutbox()).map((x) => x.data)).toEqual([kept]);
    claim.answer = { ok: true };
    expect(await sendGymLink(kept)).toBe('sent');
    expect(await sendGymLink(kept)).toBe('drop');
    expect(note.shown).toEqual(['Iron Paradise']);
    expect(note.found).toEqual([['m1', 'Iron Paradise', '2027-03-31']]);
    expect(looseProof()).toBeNull();
  });

  it('not on the list: one call, and nothing is kept', async () => {
    await joinWith('NOT_ON_ROSTER');
    expect(claim.calls).toBe(1);
    expect(await readOutbox()).toEqual([]);
    expect(looseProof()).toBeNull();
    expect(await sendGymLink(kept)).toBe('drop');
    expect(claim.calls).toBe(1);
  });

  it('a verify page has her number meanwhile, with the time of the first message; after the end it has none', async () => {
    const made = Date.now();
    let now = made;
    vi.spyOn(Date, 'now').mockImplementation(() => now);
    rememberFound('proof-1', gymA, '9876500101');
    now += 5 * 60_000;
    phone.link = link;
    claim.answer = { ok: false, problem: 'OFFLINE' };
    await claimIfJoined(link);
    await settle();
    expect(looseProof()).toEqual({ proof: 'proof-1', mobile: '9876500101', at: made });
    claim.answer = { ok: false, problem: 'NAME_MISMATCH' };
    expect(await sendGymLink(kept)).toBe('drop');
    expect(looseProof()).toBeNull();
    expect(note.shown).toEqual([]);
  });

  it('the proof is used up and she is linked already (the first answer was lost): the card', async () => {
    phone.membership = { ok: true, data: { ok: true } };
    await joinWith('BAD_PROOF');
    expect(note.shown).toEqual(['Iron Paradise']);
    expect(await readOutbox()).toEqual([]);
  });

  describe('she moves on while the call runs', () => {
    let person: string | null = null;
    const signedIn = (who: string | null): void => {
      person = who;
      askWhoIsSignedIn(() => person);
    };

    it('she signs out: the late answer keeps no proof, no number and no try', async () => {
      signedIn('u1');
      claim.during = () => {
        person = null;
        forgetFound();
      };
      await joinWith('OFFLINE');
      expect(looseProof()).toBeNull();
      expect(await readOutbox()).toEqual([]);
      expect(await sendGymLink(kept)).toBe('drop');
      expect(claim.calls).toBe(1);
    });

    it('another account signs in: nothing is kept for it, also when the store has not said so yet', async () => {
      for (const told of [true, false]) {
        claim.during = () => {
          person = 'u2';
          if (told) forgetFound();
        };
        signedIn('u1');
        await joinWith('OFFLINE');
        expect(looseProof()).toBeNull();
        expect(await readOutbox()).toEqual([]);
      }
    });

    it('two joins in a row: the second gym keeps its own link', async () => {
      signedIn('u1');
      const second = { ...linkTo('gym-b', 'Crispy Curves'), memberId: 'm2', memberKey: 'k2' } as GymLink;
      claim.during = async () => {
        rememberFound('proof-2', { ...gymA, gymId: 'gym-b', gymName: 'Crispy Curves', joinCode: 'CRISPY' }, '9876500102');
        phone.link = second;
        await claimIfJoined(second);
      };
      await joinWith('OFFLINE');
      expect((await readOutbox()).map((x) => x.data)).toEqual([{ route: 'proof', memberId: 'm2', gymId: 'gym-b', person: 'u1' }]);
      expect(looseProof()).toMatchObject({ proof: 'proof-2', mobile: '9876500102' });
    });

    it('nothing changes, or her own sign-in lands late: the link is owed as before', async () => {
      for (const before of ['u1', null]) {
        forgetFound();
        phone.mem.clear();
        signedIn(before);
        claim.during = () => void (person = 'u1');
        await joinWith('OFFLINE');
        expect((await readOutbox()).map((x) => x.data)).toEqual([{ ...kept, person: 'u1' }]);
        expect(looseProof()).toMatchObject({ proof: 'proof-1' });
      }
    });
  });

  it('she leaves the gym, erases or signs out: the owed link goes with the proofs', async () => {
    await joinWith('OFFLINE');
    forgetFound();
    claim.answer = { ok: true };
    expect(await sendGymLink(kept)).toBe('drop');
    expect(claim.calls).toBe(1);
    expect(note.shown).toEqual([]);
  });
});

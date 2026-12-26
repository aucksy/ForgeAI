/**
 * R-1140 (D-69): a gym link that got no clear answer is owed, and tried again by the outbox. One try (tryLink), what
 * is kept (never a number or a proof), and the sender's steps. Everything but the gym's answers is the real code,
 * also the outbox.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const w = vi.hoisted(() => ({
  now: 1_800_000_000_000,
  mem: new Map<string, string>(),
  long: [] as { f: () => void; ms: number; off: boolean }[],
  calls: [] as string[],
  membership: [] as unknown[],
  claims: [] as unknown[],
  during: null as null | (() => void | Promise<void>),
  duringRead: null as null | (() => void),
  link: null as Record<string, string> | null,
  loaded: true,
  onLoaded: [] as (() => void)[],
  stored: null as { userId: string } | null,
  person: null as string | null,
  started: 0,
  linked: [] as string[],
  over: [] as string[],
}));

vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (k: string) => w.mem.get(k) ?? null,
    setItem: async (k: string, v: string) => void w.mem.set(k, v),
    removeItem: async (k: string) => void w.mem.delete(k),
  },
}));
vi.mock('@/shop/gymApi', () => {
  const next = async (list: unknown[]): Promise<unknown> => {
    const a = list.length > 1 ? list.shift() : list[0];
    if (a === 'throw') throw new Error('broken');
    return a;
  };
  return {
    apiMembership: async (key: string) => {
      w.calls.push(`read ${key}`);
      w.duringRead?.();
      return next(w.membership);
    },
    apiClaimPhone: async (key: string, proof: string) => {
      w.calls.push(`claim ${key} ${proof}`);
      await w.during?.();
      return next(w.claims);
    },
    apiPhoneAccountClaim: async (key: string) => {
      w.calls.push(`account ${key}`);
      await w.during?.();
      return next(w.claims);
    },
  };
});
vi.mock('@/shop/gymStore', () => ({
  useGymShop: {
    getState: () => ({ link: w.link }),
    persist: {
      hasHydrated: () => w.loaded,
      onFinishHydration: (cb: () => void) => {
        w.onLoaded.push(cb);
        return () => undefined;
      },
    },
  },
}));
vi.mock('@/cloud/accountMeta', () => ({ getStoredAccount: async () => w.stored }));
vi.mock('@/lib/outboxSenders', () => ({ startOutbox: () => void (w.started += 1) }));

import { membershipView } from '@/shop/membership';

const MIN = 60_000;
const OK = { ok: true, gymName: 'Iron Paradise' };
const no = (problem: string) => ({ ok: false, problem });
const READ = {
  linked: { ok: true, data: { ok: true } },
  notLinked: { ok: true, data: { ok: false, problem: 'NO_PHONE' } },
  over: { ok: true, data: { ok: false, problem: 'GYM_NOT_ONLINE' } },
  missing: { ok: false, missing: true },
  gone: { ok: false, error: { kind: 'BAD_KEY' } },
  noAnswer: { ok: false, error: { kind: 'offline' }, unreached: true },
};
const LINK = { gymId: 'gym-a', gymName: 'Iron Paradise', memberId: 'm1', memberKey: 'k1', joinCode: 'IRONPA', name: 'Asha' };

type Mod = typeof import('@/shop/gymLinkOwed');
type Box = typeof import('@/lib/outbox');
let g: Mod;
let box: Box;
const realTimeout = globalThis.setTimeout;
const realClear = globalThis.clearTimeout;
const settle = (): Promise<void> => new Promise((r) => realTimeout(r, 15));

async function open(): Promise<void> {
  vi.resetModules();
  g = await import('@/shop/gymLinkOwed');
  box = await import('@/lib/outbox');
  box.registerOutboxSender('gym-link', g.sendGymLink);
  g.whenOwedEnds({
    linked: (l, proof) => void w.linked.push(`${l.memberId} ${proof}`),
    over: (l, why, proof) => void w.over.push(`${l.memberId} ${why} ${proof}`),
    personNow: () => w.person,
  });
}
const owe = async (o: { proof?: string; at?: number; link?: typeof LINK; person?: string | null } = {}): Promise<void> => {
  g.oweWithProof({ proof: o.proof ?? 'proof-1', at: o.at ?? w.now, link: (o.link ?? LINK) as never, person: o.person ?? null });
  await settle();
};
const DATA = { route: 'proof', memberId: 'm1', gymId: 'gym-a', person: null };
const ACCOUNT = { route: 'account', memberId: 'm1', gymId: 'gym-a', person: 'u1' };

beforeEach(async () => {
  Object.assign(w, { now: 1_800_000_000_000, during: null, duringRead: null, link: { ...LINK }, loaded: true, stored: { userId: 'u1' }, person: null, started: 0 });
  w.mem.clear();
  for (const k of ['long', 'calls', 'linked', 'over', 'onLoaded'] as const) w[k].length = 0;
  w.membership = [READ.notLinked];
  w.claims = [OK];
  vi.spyOn(Date, 'now').mockImplementation(() => w.now);
  // The waits of 5 seconds and more are run by hand.
  vi.stubGlobal('setTimeout', (f: () => void, ms: number) => {
    if (ms < 5000) return realTimeout(f, ms);
    const t = { f, ms, off: false };
    w.long.push(t);
    return t;
  });
  vi.stubGlobal('clearTimeout', (t: unknown) => {
    const mine = w.long.find((x) => x === t);
    if (mine) mine.off = true;
    else realClear(t as never);
  });
  await open();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('one try (D2)', () => {
  const claim = () => async () => {
    w.calls.push('claim');
    const a = w.claims[0];
    if (a === 'throw') throw new Error('broken');
    return a as never;
  };

  it.each([
    ['linked', 'linked'],
    ['gone', 'gone'],
    ['over', 'stop'],
    ['noAnswer', 'again'],
  ] as const)('a repeat reads first: %s ends it as %s, and nothing is claimed', async (read, step) => {
    w.membership = [READ[read]];
    expect(await g.tryLink('k1', claim(), true)).toBe(step);
    expect(w.calls).toEqual(['read k1']);
  });

  it('a repeat reads first: not linked, and a server without the read, go on to the claim', async () => {
    for (const read of [READ.notLinked, READ.missing]) {
      w.calls.length = 0;
      w.membership = [read];
      expect(await g.tryLink('k1', claim(), true)).toBe('linked');
      expect(w.calls).toEqual(['read k1', 'claim']);
    }
  });

  it.each([
    ['GONE', 'gone'],
    ['BAD_KEY', 'gone'],
    ['NOT_ON_ROSTER', 'notOnList'],
    ['NAME_MISMATCH', 'stop'],
    ['OTHER', 'again'],
    ['other', 'again'],
    ['TOO_MANY', 'again'],
    ['NO_SECRET', 'again'],
    ['SUSPENDED', 'again'],
    ['UNKNOWN', 'stop'],
    ['MISSING', 'stop'],
    ['NEW_WORD', 'stop'],
  ] as const)('the answer %s is the step %s, on the first try and on a repeat', async (problem, step) => {
    w.claims = [no(problem)];
    expect(await g.tryLink('k1', claim(), false)).toBe(step);
    expect(w.calls).toEqual(['claim']);
    expect(await g.tryLink('k1', claim(), true)).toBe(step);
    expect(w.calls).toEqual(['claim', 'read k1', 'claim']);
  });

  it.each([
    ['BAD_PROOF', 'linked', 'linked'],
    ['BAD_PROOF', 'gone', 'gone'],
    ['BAD_PROOF', 'noAnswer', 'again'],
    ['BAD_PROOF', 'notLinked', 'stop'],
    ['BAD_PROOF', 'over', 'stop'],
    ['OFFLINE', 'linked', 'linked'],
    ['OFFLINE', 'gone', 'gone'],
    ['OFFLINE', 'noAnswer', 'again'],
    ['OFFLINE', 'notLinked', 'again'],
    ['OFFLINE', 'over', 'again'],
  ] as const)('first try, %s and then a read that says %s: %s', async (problem, read, step) => {
    w.claims = [no(problem)];
    w.membership = [READ[read]];
    expect(await g.tryLink('k1', claim(), false)).toBe(step);
    expect(w.calls).toEqual(['claim', 'read k1']);
  });

  it('a repeat does not read a second time: BAD_PROOF stops, OFFLINE goes on', async () => {
    w.claims = [no('BAD_PROOF')];
    expect(await g.tryLink('k1', claim(), true)).toBe('stop');
    w.claims = [no('OFFLINE')];
    expect(await g.tryLink('k1', claim(), true)).toBe('again');
    expect(w.calls).toEqual(['read k1', 'claim', 'read k1', 'claim']);
  });

  it('a good first answer: linked with one call; a thrown error is tried again', async () => {
    expect(await g.tryLink('k1', claim(), false)).toBe('linked');
    expect(w.calls).toEqual(['claim']);
    w.claims = ['throw'];
    expect(await g.tryLink('k1', claim(), false)).toBe('again');
    w.membership = ['throw'];
    expect(await g.readLink('k1')).toBe('noAnswer');
  });
});

describe('what is kept', () => {
  it('neither the proof nor the number is written to the phone', async () => {
    await owe({ proof: 'proof-9876500101' });
    const kept = [...w.mem.values()].join('');
    expect(kept).toContain('"kind":"gym-link"');
    expect(kept).not.toContain('proof-');
    expect(kept).not.toContain('9876500101');
    expect((await box.readOutbox()).map((x) => x.data)).toEqual([DATA]);
    expect(w.started).toBe(1);
  });

  it('both routes for one member: two kept items', async () => {
    await owe();
    g.oweWithAccount(LINK as never, 'u1');
    await settle();
    expect((await box.readOutbox()).map((x) => x.key)).toEqual(['proof:m1', 'account:m1']);
  });

  it('a proof that is 15 minutes old already is not owed', async () => {
    await owe({ at: w.now - 15 * MIN });
    expect(await box.readOutbox()).toEqual([]);
    expect(w.long).toEqual([]);
  });

  it('15 minutes after the message: over one time, and nothing goes to the gym', async () => {
    await owe({ at: w.now - 5 * MIN });
    expect(w.long.map((t) => t.ms)).toEqual([10 * MIN]);
    w.now += 10 * MIN;
    w.long[0].f();
    expect(w.over).toEqual(['m1 ended proof-1']);
    await box.drainOutbox({ force: true });
    expect(w.over).toEqual(['m1 ended proof-1']);
    expect(w.calls).toEqual([]);
    expect(await box.readOutbox()).toEqual([]);
  });

  it('after a restart nothing is in memory: the item is dropped with no call', async () => {
    await owe();
    await open();
    w.now += MIN;
    const r = await box.drainOutbox({ force: true });
    expect(r).toEqual({ sent: 0, left: 0, dropped: 1 });
    expect(w.calls).toEqual([]);
    expect(w.over).toEqual([]);
  });
});

describe('the app is closed before the repeat', () => {
  it('after the restart no proof is left, the kept work goes with no claim, and the Gym tab shows "Verify your membership"', async () => {
    await owe({ proof: 'proof-9876500101' });
    expect(await box.readOutbox()).toHaveLength(1);
    await open();
    w.now += MIN;
    expect(await box.drainOutbox({ force: true })).toEqual({ sent: 0, left: 0, dropped: 1 });
    expect(await box.readOutbox()).toEqual([]);
    expect([...w.mem.values()].join('')).not.toContain('9876500101');
    expect(g.owedFor('m1')).toBe(false);
    // The Gym tab asks the gym for her membership, and draws the answer with this.
    w.membership = [{ ok: true, data: { ok: false, problem: 'NO_PHONE', gymName: 'Iron Paradise' } }];
    const { apiMembership } = await import('@/shop/gymApi');
    const m = await apiMembership('k1');
    if (!m.ok) throw new Error('the made-up gym always answers');
    expect(membershipView(m.data)).toMatchObject({ title: 'Verify your membership', action: 'verify', when: null });
    expect(w.calls).toEqual(['read k1']);
    expect(w.linked).toEqual([]);
  });
});

describe('the sender, with her WhatsApp proof (D3)', () => {
  it('links her: the membership is read before the claim, the card is asked for once, nothing stays', async () => {
    await owe();
    w.now += MIN;
    const r = await box.drainOutbox();
    expect(r).toEqual({ sent: 1, left: 0, dropped: 0 });
    expect(w.calls).toEqual(['read k1', 'claim k1 proof-1']);
    expect(w.linked).toEqual(['m1 proof-1']);
    expect(w.over).toEqual([]);
    expect(w.long.every((t) => t.off)).toBe(true);
    expect(await g.sendGymLink(DATA)).toBe('drop');
    expect(w.linked).toHaveLength(1);
  });

  it('no answer: the item stays, and the next try links her', async () => {
    await owe();
    w.claims = [no('OFFLINE'), OK];
    w.now += MIN;
    expect(await box.drainOutbox()).toEqual({ sent: 0, left: 1, dropped: 0 });
    w.now += 3 * MIN;
    expect(await box.drainOutbox()).toEqual({ sent: 1, left: 0, dropped: 0 });
    expect(w.linked).toHaveLength(1);
  });

  it('a membership read with no answer sends no claim', async () => {
    await owe();
    w.membership = [READ.noAnswer];
    expect(await g.sendGymLink(DATA)).toBe('retry');
    expect(w.calls).toEqual(['read k1']);
  });

  it.each([
    ['NOT_ON_ROSTER', 'notOnList'],
    ['GONE', 'gone'],
    ['NAME_MISMATCH', 'stop'],
    ['UNKNOWN', 'stop'],
    ['BAD_PROOF', 'stop'],
  ] as const)('the answer %s: no more tries, over one time with %s', async (problem, why) => {
    await owe();
    w.claims = [no(problem)];
    expect(await g.sendGymLink(DATA)).toBe('drop');
    expect(await g.sendGymLink(DATA)).toBe('drop');
    expect(w.over).toEqual([`m1 ${why} proof-1`]);
    expect(w.linked).toEqual([]);
  });

  it('data of a wrong form, and another member: dropped, and what is owed stays', async () => {
    await owe();
    for (const d of [null, 'x', {}, { ...DATA, route: 'other' }, { ...DATA, memberId: 1 }, { ...DATA, person: 5 }, { ...DATA, memberId: 'm2' }]) {
      expect(await g.sendGymLink(d)).toBe('drop');
    }
    expect(w.calls).toEqual([]);
    expect(w.over).toEqual([]);
    expect(await g.sendGymLink(DATA)).toBe('sent');
  });

  it('the kept gym loads a second later: the same try goes on', async () => {
    await owe();
    w.loaded = false;
    const run = g.sendGymLink(DATA);
    await settle();
    expect(w.calls).toEqual([]);
    w.loaded = true;
    w.onLoaded.forEach((cb) => cb());
    expect(await run).toBe('sent');
  });

  it('the kept gym does not load in 5 seconds: tried again later, nothing ends', async () => {
    await owe();
    w.loaded = false;
    const run = g.sendGymLink(DATA);
    await settle();
    w.long.find((t) => t.ms === 5000)?.f();
    expect(await run).toBe('retry');
    expect(w.over).toEqual([]);
  });

  it.each([
    ['she left the gym', (): void => void (w.link = null)],
    ['she is in another gym', (): void => void (w.link = { ...LINK, memberId: 'm2', memberKey: 'k2' })],
    ['another account signed in', (): void => void (w.person = 'u2')],
    ['the proof is 15 minutes old', (): void => void (w.now += 15 * MIN)],
  ] as const)('%s: no call, over one time with "ended"', async (_n, change) => {
    await owe();
    change();
    expect(await g.sendGymLink(DATA)).toBe('drop');
    expect(await g.sendGymLink(DATA)).toBe('drop');
    expect(w.calls).toEqual([]);
    expect(w.over).toEqual(['m1 ended proof-1']);
  });

  it('she signed out: no call, over', async () => {
    w.person = 'u1';
    await owe({ person: 'u1' });
    w.person = null;
    expect(await g.sendGymLink({ ...DATA, person: 'u1' })).toBe('drop');
    expect(w.calls).toEqual([]);
    expect(w.over).toEqual(['m1 ended proof-1']);
  });

  it('the same proof signs her in after the failure: the repeat links her; another proof changes nothing', async () => {
    await owe();
    w.person = 'u1';
    g.proofSignedIn('proof-0', 'u9');
    g.proofSignedIn('proof-1', 'u1');
    expect(await g.sendGymLink(DATA)).toBe('sent');
    expect(w.linked).toEqual(['m1 proof-1']);
  });

  it('it is forgotten while the gym answers: dropped, and nothing is shown', async () => {
    await owe();
    w.during = () => g.forgetOwed();
    expect(await g.sendGymLink(DATA)).toBe('drop');
    expect(w.linked).toEqual([]);
    expect(w.over).toEqual([]);
  });

  it('it is forgotten, or another account signs in, while the membership is read: the proof is not sent', async () => {
    for (const change of [() => g.forgetOwed(), () => void (w.person = 'u2')]) {
      w.person = null;
      w.duringRead = null;
      await owe();
      w.duringRead = change;
      expect(await g.sendGymLink(DATA)).toBe('drop');
    }
    expect(w.calls).toEqual(['read k1', 'read k1']);
    expect(w.linked).toEqual([]);
  });

  it('a new link is owed while the gym answers: this answer shows nothing, and the new item stays', async () => {
    await owe();
    w.during = async () => {
      w.during = null;
      await owe({ proof: 'proof-2' });
    };
    w.now += MIN;
    await box.drainOutbox();
    expect(w.linked).toEqual([]);
    expect(w.over).toEqual([]);
    expect(await box.readOutbox()).toHaveLength(1);
    expect(await g.sendGymLink(DATA)).toBe('sent');
    expect(w.linked).toEqual(['m1 proof-2']);
  });

  it('the gym changes while the call runs: dropped, no card, over with "ended"', async () => {
    await owe();
    w.during = () => void (w.link = { ...LINK, memberId: 'm2', memberKey: 'k2' });
    expect(await g.sendGymLink(DATA)).toBe('drop');
    expect(w.linked).toEqual([]);
    expect(w.over).toEqual(['m1 ended proof-1']);
  });

  it.each([
    ['a good answer counts', OK, 'sent', ['m1 proof-1'], []],
    ['no answer: over', no('OFFLINE'), 'drop', [], ['m1 ended proof-1']],
  ] as const)('the 15 minutes end while the last call runs: %s', async (_n, answer, result, linked, over) => {
    await owe();
    w.claims = [answer];
    w.during = () => {
      w.now += 15 * MIN;
      w.long[0].f();
    };
    expect(await g.sendGymLink(DATA)).toBe(result);
    expect(w.linked).toEqual(linked);
    expect(w.over).toEqual(over);
    expect(await g.sendGymLink(DATA)).toBe('drop');
    expect(w.over).toEqual(over);
  });

  it('forgetOwed says nothing to the page and stops its timer', async () => {
    await owe();
    g.forgetOwed();
    expect(w.over).toEqual([]);
    expect(w.long.every((t) => t.off)).toBe(true);
    expect(await g.sendGymLink(DATA)).toBe('drop');
    expect(w.calls).toEqual([]);
  });
});

describe('when it is tried again (the real outbox and its waits)', () => {
  /** Goes to the time of the next try, one time after the other; the waits in seconds. */
  const waits = async (n: number): Promise<number[]> => {
    const out: number[] = [];
    for (let i = 0; i < n; i += 1) {
      const next = (await box.readOutbox())[0]?.nextAt;
      if (next === undefined) break;
      out.push((next - w.now) / 1000);
      w.now = next;
      await box.drainOutbox();
    }
    return out;
  };

  it('a proof: at most 2 minutes between two tries, until its 15 minutes end', async () => {
    const start = w.now;
    await owe();
    w.claims = [no('OFFLINE')];
    expect(await waits(8)).toEqual([30, 120, 120, 120, 120, 120, 120, 120]);
    expect(w.now - start).toBeGreaterThan(14 * MIN);
    expect(w.calls.filter((c) => c.startsWith('claim'))).toHaveLength(8);
    expect(await waits(9)).toEqual([120]);
    expect(w.over).toEqual(['m1 ended proof-1']);
    expect(await box.readOutbox()).toEqual([]);
  });

  it('a proof whose membership read fails: the same', async () => {
    await owe();
    w.membership = ['throw'];
    expect(await waits(5)).toEqual([30, 120, 120, 120, 120]);
  });

  it('kept again after many tries: the short waits again, on both routes', async () => {
    g.oweWithAccount(LINK as never, 'u1');
    await settle();
    w.claims = [no('OFFLINE')];
    expect(await waits(5)).toEqual([30, 120, 480, 1920, 3600]);
    g.oweWithAccount(LINK as never, 'u1');
    await settle();
    expect(await waits(4)).toEqual([30, 120, 480, 1920]);
    await box.resetOutboxForTests();
    w.mem.clear();
    await open();
    await owe();
    expect(await waits(4)).toEqual([30, 120, 120, 120]);
    await owe({ proof: 'proof-2' });
    expect(await waits(3)).toEqual([30, 120, 120]);
  });

  it('after a restart the account link goes on with the waits of the outbox', async () => {
    g.oweWithAccount(LINK as never, 'u1');
    await settle();
    w.claims = [no('OFFLINE')];
    await waits(2);
    await open();
    expect(await waits(2)).toEqual([480, 1920]);
  });

  it('erased while the gym answers: it does not come back', async () => {
    g.oweWithAccount(LINK as never, 'u1');
    await settle();
    w.claims = [no('OFFLINE')];
    w.during = () => w.mem.clear();
    await waits(1);
    expect(await box.readOutbox()).toEqual([]);
  });
});

describe('the sender, with the number of her account (D3)', () => {
  it('links her with no card, also after a restart', async () => {
    g.oweWithAccount(LINK as never, 'u1');
    await settle();
    await open();
    w.now += MIN;
    expect(await box.drainOutbox({ force: true })).toEqual({ sent: 1, left: 0, dropped: 0 });
    expect(w.calls).toEqual(['read k1', 'account k1']);
    expect(w.linked).toEqual([]);
  });

  it.each([
    ['she signed out', (): void => void (w.stored = null)],
    ['another account signed in', (): void => void (w.stored = { userId: 'u2' })],
    ['she left the gym', (): void => void (w.link = null)],
    ['she is in another gym', (): void => void (w.link = { ...LINK, memberId: 'm2' })],
  ] as const)('%s: dropped with no call', async (_n, change) => {
    change();
    expect(await g.sendGymLink(ACCOUNT)).toBe('drop');
    expect(w.calls).toEqual([]);
  });

  it.each([
    ['she signs out', null],
    ['another account signs in', { userId: 'u2' }],
  ] as const)('%s while the membership is read: no claim; while the claim runs: not tried again', async (_n, now) => {
    w.duringRead = () => void (w.stored = now);
    expect(await g.sendGymLink(ACCOUNT)).toBe('drop');
    expect(w.calls).toEqual(['read k1']);
    w.duringRead = null;
    w.stored = { userId: 'u1' };
    w.claims = [no('OFFLINE')];
    w.during = () => void (w.stored = now);
    expect(await g.sendGymLink(ACCOUNT)).toBe('drop');
  });

  it('no answer is tried again; a refusal, or another gym meanwhile, is not', async () => {
    w.claims = [no('TOO_MANY')];
    expect(await g.sendGymLink(ACCOUNT)).toBe('retry');
    w.claims = [no('NOT_ON_ROSTER')];
    expect(await g.sendGymLink(ACCOUNT)).toBe('drop');
    w.claims = [no('OFFLINE')];
    w.during = () => void (w.link = null);
    expect(await g.sendGymLink(ACCOUNT)).toBe('drop');
    expect(w.linked).toEqual([]);
    expect(w.over).toEqual([]);
  });
});

describe('the stand-in for phone tests, QA builds only (D7)', () => {
  const qaParts = async () => {
    const plan = await import('@/plan/memberPlanStore');
    const { QA_PROOF } = await import('@/shop/findGym');
    const { setQaFind } = await import('@/shop/findGymApi');
    return { plan, QA_PROOF, setQaFind };
  };

  it('claim=late: a later try links the made-up proof one time, and no server is asked', async () => {
    const { plan, QA_PROOF, setQaFind } = await qaParts();
    plan.setQaJoinProofBuild(true);
    setQaFind({ find: 'none', claim: 'late' });
    expect(g.qaLateClaim()).toBe(true);
    await owe({ proof: QA_PROOF });
    w.now += MIN;
    expect(await box.drainOutbox({ force: true })).toEqual({ sent: 1, left: 0, dropped: 0 });
    expect(w.calls).toEqual([]);
    expect(w.linked).toEqual([`m1 ${QA_PROOF}`]);
    expect(g.qaLateClaim()).toBe(false);
  });

  it('without claim=late the made-up proof ends the tries, and no server is asked', async () => {
    const { plan, QA_PROOF, setQaFind } = await qaParts();
    plan.setQaJoinProofBuild(true);
    setQaFind({ find: 'none', claim: 'late' });
    setQaFind({ find: 'none' });
    await owe({ proof: QA_PROOF });
    expect(await g.sendGymLink(DATA)).toBe('drop');
    expect(w.calls).toEqual([]);
    expect(w.linked).toEqual([]);
    expect(w.over).toEqual([`m1 stop ${QA_PROOF}`]);
  });

  it('a real proof still goes to the gym while claim=late is on', async () => {
    const { plan, setQaFind } = await qaParts();
    plan.setQaJoinProofBuild(true);
    setQaFind({ find: 'none', claim: 'late' });
    await owe();
    expect(await g.sendGymLink(DATA)).toBe('sent');
    expect(w.calls).toEqual(['read k1', 'claim k1 proof-1']);
  });

  it('a store build: the link part does nothing', async () => {
    const { plan, QA_PROOF, setQaFind } = await qaParts();
    expect(plan.isQaJoinProofBuild()).toBe(false);
    setQaFind({ find: 'none', claim: 'late' });
    g.setQaLateClaim(true);
    expect(g.qaLateClaim()).toBe(false);
    await owe({ proof: QA_PROOF });
    expect(await g.sendGymLink(DATA)).not.toBe('retry');
    expect(w.calls).toEqual(['read k1', `claim k1 ${QA_PROOF}`]);
  });
});

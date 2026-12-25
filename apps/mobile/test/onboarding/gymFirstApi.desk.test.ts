/**
 * 1b desk-adds-missing-member (design E8, E9, E10; tasks 2.3): "Ask the desk to add me" and its "Try again" in the
 * verify store (onboarding/gymFirstApi.ts), with a faked server (shop/gymApi). F400: the desk sold her first plan, so
 * the relink alone said "not linked" and Try again did nothing; the read is now apiDeskRead (relink, then membership;
 * its own cases are in test/shop/gymApi.test.ts). A tap while the read runs does nothing. Under 18 keeps today's
 * come-back (relink, then "Verify your number again"). Back on the card goes to the number step with the number kept.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Ask =
  | { ok: true; linked: boolean; joinWaiting?: boolean }
  | { ok: false; problem: 'NO_PROOF' | 'GYM_CLOSED' | 'TOO_MANY' | 'DECLINED' | 'OFFLINE' | 'NO_ANSWER' | 'GONE' | 'OTHER' };
type Read = 'in' | 'waiting' | 'declined' | 'notSent' | 'offline' | 'noAnswer' | 'gone';

const seen = vi.hoisted(() => ({
  ask: { ok: true, linked: false } as unknown,
  read: 'waiting' as unknown,
  relink: 'notLinked' as unknown,
  membership: null as unknown,
  forgets: 0,
  asks: 0,
  reads: 0,
  relinks: 0,
  under18: false as boolean | 'fault',
  /** Set by a test: the next call waits until release(). */
  holdNext: false,
  hold: null as null | { release: () => void },
}));

const held = vi.hoisted(
  () =>
    function held<T>(value: () => T): Promise<T> {
      if (!seen.holdNext) return Promise.resolve(value());
      seen.holdNext = false;
      return new Promise<T>((resolve) => {
        seen.hold = { release: () => resolve(value()) };
      });
    },
);

vi.mock('@/lib/keys', () => ({
  setOpenAiKey: async () => undefined,
  setAnthropicKey: async () => undefined,
  setGroqKey: async () => undefined,
}));
vi.mock('@/shop/pendingLeave', () => ({
  LEAVE_PENDING_STORAGE_KEY: 'forgeai-gym-leave-pending',
  leaveOnServer: async () => true,
}));
vi.mock('@/shop/gymReminders', () => ({ forgetGymReminders: async () => undefined }));
vi.mock('@/tracker/services/trainerVideos', () => ({ forgetTrainerVideos: async () => undefined }));
vi.mock('@/shop/gymApi', () => ({
  apiClaimPhone: async () => null,
  apiFindGyms: async () => null,
  apiMembership: () => held(() => seen.membership),
  apiAskDesk: () => {
    seen.asks += 1;
    return held(() => seen.ask);
  },
  apiDeskRead: () => {
    seen.reads += 1;
    return held(() => seen.read);
  },
  apiRelinkRead: async () => {
    seen.relinks += 1;
    return seen.relink;
  },
}));
vi.mock('@/cloud/account', () => ({
  signOutAccount: async () => undefined,
  forgetDeadAccount: () => {
    seen.forgets += 1;
    return held(() => undefined);
  },
}));
vi.mock('@/shop/findGymApi', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  startCheck: async () => ({ ok: false, problem: 'OTHER' }),
  checkStatus: async () => ({ state: 'waiting' }),
  noteQaFound: () => undefined,
  qaFindAnswer: () => null,
  setQaFind: () => undefined,
}));
vi.mock('@/cloud/copySync', () => ({
  profileUnder18: async () => {
    if (seen.under18 === 'fault') throw new Error('no read');
    return seen.under18;
  },
}));
vi.mock('expo-constants', () => ({ default: { expoConfig: { extra: {} } } }));
vi.mock('@/onboarding/phoneSignInApi', () => ({
  finishStraightIn: async () => 'in',
  dropHiddenMachines: () => undefined,
  useStraightIn: { getState: () => ({ gymName: null, needsSteps: null }), setState: () => undefined },
}));
// react-native AND AsyncStorage resolve to ONE stub file in this lane (vitest.config.ts; R-967).
vi.mock('react-native', async () => {
  const { mem } = await import('./eraseFakes');
  const fixed: Record<string, unknown> = {
    getItem: async (k: string) => mem.get(k) ?? null,
    setItem: async (k: string, v: string) => void mem.set(k, v),
    removeItem: async (k: string) => void mem.delete(k),
    AppState: { currentState: 'active', addEventListener: () => ({ remove: () => undefined }) },
    Linking: { openURL: () => Promise.resolve(), canOpenURL: async () => true },
    Platform: { OS: 'test', select: (o: Record<string, unknown>) => o.default },
  };
  const stub: unknown = new Proxy({}, {
    has: () => true,
    get(_t, k) {
      if (k === 'default') return stub;
      if (k === '__esModule') return true;
      if (k === 'then' || typeof k === 'symbol') return undefined;
      if (k in fixed) return fixed[k as string];
      return async () => null;
    },
  });
  return stub as Record<string, unknown>;
});

import { adultHere, askDesk, askDeskFromTab, backToNumber, becomeMember, contactDesk, forgetGymFirst, GYM_HELD_KEY, joinAgain, letGoIfGone, readComeBack, restartVerify, tryAnotherNumber, useGymFirst } from '@/onboarding/gymFirstApi';
import { parseHeldJoin } from '@/onboarding/joinQuiet';
import { COME_BACK_WORDS, LEFT_KEY, notOnListShow } from '@/shop/comeBack';
import { FRONT_DESK_WORDS, notOnListButtons } from '@/shop/frontDesk';
import { UNLINKED_TEXT } from '@/shop/gym';
import { gymLetGo } from '@/shop/gymActions';
import { useGymShop } from '@/shop/gymStore';
import { mem, resetFakes } from './eraseFakes';

const DESK = { phone: '+919820012345', whatsApp: true };

/** The not-on-list card for an adult (a proof was kept) in the set-up app (found = step 'found', no welcome). */
function onCard(o: { adult?: boolean; left?: 'desk' | 'join' } = {}): void {
  const adult = o.adult ?? true;
  useGymFirst.setState({
    host: 'app',
    step: 'notOnList',
    triedNumber: '9876500003',
    attempt: 1,
    proof: adult ? 'proof-1' : null,
    proofAt: adult ? Date.now() : null,
    notOnList: { ok: true, gymName: 'Crispy Curves', onList: false, joinOpen: true, desk: DESK },
    left: o.left ? { code: 'CRISPY', kind: o.left, at: Date.now() } : null,
  });
}

beforeEach(() => {
  resetFakes();
  forgetGymFirst();
  Object.assign(seen, { ask: { ok: true, linked: false }, read: 'waiting', relink: 'notLinked', membership: null, forgets: 0, asks: 0, reads: 0, relinks: 0, under18: false, holdNext: false, hold: null });
  useGymShop.setState({ link: { memberKey: 'mk-1', joinCode: 'CRISPY', gymName: 'Crispy Curves' } as never });
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
  restartVerify();
});

describe('askDesk: each server answer (design E8)', () => {
  it('sent: the asked view, and the desk mark is kept (the Gym tab and a restart know)', async () => {
    onCard();
    await askDesk();
    const s = useGymFirst.getState();
    expect(s.comeBack).toBe('asked');
    expect(s.left?.kind).toBe('desk');
    expect(JSON.parse(mem.get(LEFT_KEY) ?? 'null')?.kind).toBe('desk');
    expect(s.asking).toBe(false);
    expect(seen.asks).toBe(1);
  });
  it('linked: the list has her number now: the found path', async () => {
    seen.ask = { ok: true, linked: true } satisfies Ask;
    onCard();
    await askDesk();
    expect(useGymFirst.getState().step).toBe('found');
  });
  it('her "Joined online" request still waits: that Request sent card, no desk mark (review P7)', async () => {
    seen.ask = { ok: true, linked: false, joinWaiting: true } satisfies Ask;
    onCard();
    await askDesk();
    expect(useGymFirst.getState().comeBack).toBe('sent');
    expect(useGymFirst.getState().left).toBeNull();
  });
  it('NO_PROOF: "Verify your number again" with the expired line', async () => {
    seen.ask = { ok: false, problem: 'NO_PROOF' } satisfies Ask;
    onCard();
    await askDesk();
    expect(useGymFirst.getState()).toMatchObject({ comeBack: 'verifyAgain', askError: FRONT_DESK_WORDS.askNoProof });
  });
  it('GYM_CLOSED and TOO_MANY: their words, and no second ask', async () => {
    seen.ask = { ok: false, problem: 'GYM_CLOSED' } satisfies Ask;
    onCard();
    await askDesk();
    expect(useGymFirst.getState()).toMatchObject({ askError: 'Crispy Curves cannot take requests in the app right now. Please talk to the front desk.', askBlocked: true });
    forgetGymFirst();
    seen.ask = { ok: false, problem: 'TOO_MANY' } satisfies Ask;
    onCard();
    await askDesk();
    expect(useGymFirst.getState()).toMatchObject({ askError: FRONT_DESK_WORDS.askTooMany, askBlocked: true });
  });
  it('DECLINED: the declined view (E11)', async () => {
    seen.ask = { ok: false, problem: 'DECLINED' } satisfies Ask;
    onCard();
    await askDesk();
    expect(useGymFirst.getState().comeBack).toBe('declined');
  });
  it('OTHER: "We could not send your request. Please try again." and the ask stays', async () => {
    seen.ask = { ok: false, problem: 'OTHER' } satisfies Ask;
    onCard();
    await askDesk();
    expect(useGymFirst.getState()).toMatchObject({ comeBack: null, askError: FRONT_DESK_WORDS.askFailed, askBlocked: false });
  });
  it('OFFLINE: the offline line; "Try again" (no mark yet) asks again', async () => {
    seen.ask = { ok: false, problem: 'OFFLINE' } satisfies Ask;
    onCard();
    await askDesk();
    expect(useGymFirst.getState().comeBack).toBe('offline');
    seen.ask = { ok: true, linked: false } satisfies Ask;
    await readComeBack();
    expect(seen.asks).toBe(2);
    expect(seen.reads).toBe(0);
    expect(useGymFirst.getState().comeBack).toBe('asked');
  });
  it('negative: a second tap while sending does nothing (one request)', async () => {
    onCard();
    seen.holdNext = true;
    const first = askDesk();
    expect(useGymFirst.getState().asking).toBe(true);
    await askDesk();
    expect(seen.asks).toBe(1);
    seen.hold?.release();
    await first;
    expect(useGymFirst.getState().asking).toBe(false);
  });
  it('negative: an answer that arrives after Change is dropped (no asked view on the number step)', async () => {
    onCard();
    seen.holdNext = true;
    const first = askDesk();
    tryAnotherNumber();
    seen.hold?.release();
    await first;
    expect(useGymFirst.getState().step).toBe('form');
    expect(useGymFirst.getState().comeBack).toBeNull();
  });
  it('negative (review of 1b): Back while sending, a new attempt, a second tap: still one request', async () => {
    onCard();
    seen.holdNext = true;
    const first = askDesk();
    backToNumber();
    // Back reset `asking`; the new attempt reaches the card again and she taps "Ask the desk to add me".
    expect(useGymFirst.getState().asking).toBe(false);
    onCard();
    await askDesk();
    expect(seen.asks).toBe(1);
    seen.hold?.release();
    await first;
    // The first answer belongs to the attempt she left: dropped.
    expect(useGymFirst.getState().comeBack).toBeNull();
    // Once it answered, the new attempt can ask.
    await askDesk();
    expect(seen.asks).toBe(2);
  });
});

describe('Try again after the ask: a fresh read every tap (design E9, F400)', () => {
  it("the owner's case F400: the read says in (the desk sold her first plan) -> found; never the relink alone", async () => {
    seen.read = 'in' satisfies Read;
    onCard({ left: 'desk' });
    useGymFirst.setState({ comeBack: 'asked' });
    await readComeBack();
    expect(seen.reads).toBe(1);
    expect(seen.relinks).toBe(0);
    expect(useGymFirst.getState().step).toBe('found');
  });
  it('still waiting: the not-yet line (deskWait with notYet)', async () => {
    onCard({ left: 'desk' });
    useGymFirst.setState({ comeBack: 'asked' });
    await readComeBack();
    expect(useGymFirst.getState()).toMatchObject({ comeBack: 'deskWait', notYet: true, reading: false });
    expect(COME_BACK_WORDS.deskNotYet).toBe('The desk has not replied yet. You will see it here as soon as they do.');
  });
  it("1b proof find (21 Dec 2026): the app coming back by itself keeps the first words; only a tap shows the not-yet line", async () => {
    onCard({ left: 'desk' });
    useGymFirst.setState({ comeBack: 'asked', notYet: false });
    // Android's notification question closes: the app comes to the front and reads once.
    await readComeBack('appFront');
    expect(seen.reads).toBe(1);
    expect(useGymFirst.getState()).toMatchObject({ comeBack: 'deskWait', notYet: false, reading: false });
    // She taps "Refresh": now the not-yet line answers her tap.
    await readComeBack('tap');
    expect(useGymFirst.getState()).toMatchObject({ comeBack: 'deskWait', notYet: true });
    // Negative: a later trip to the front after her tap does not take the not-yet line away.
    await readComeBack('appFront');
    expect(useGymFirst.getState().notYet).toBe(true);
    expect(seen.reads).toBe(3);
  });
  it('declined -> the declined view; offline -> the offline line', async () => {
    seen.read = 'declined' satisfies Read;
    onCard({ left: 'desk' });
    await readComeBack();
    expect(useGymFirst.getState().comeBack).toBe('declined');
    seen.read = 'offline' satisfies Read;
    await readComeBack();
    expect(useGymFirst.getState().comeBack).toBe('offline');
  });
  it('notSent (closed, expired, an old WhatsApp mark): the card again with the ask, the mark dropped (review A5)', async () => {
    seen.read = 'notSent' satisfies Read;
    onCard({ left: 'desk' });
    mem.set(LEFT_KEY, JSON.stringify({ code: 'CRISPY', kind: 'desk', at: Date.now() }));
    await readComeBack();
    await Promise.resolve();
    expect(useGymFirst.getState()).toMatchObject({ comeBack: null, left: null, step: 'notOnList' });
    expect(mem.has(LEFT_KEY)).toBe(false);
  });
  it('negative (review of 1b): a read for an attempt she left (Back, then a new attempt on the card) is dropped', async () => {
    seen.read = 'declined' satisfies Read;
    onCard({ left: 'desk' });
    useGymFirst.setState({ comeBack: 'asked' });
    seen.holdNext = true;
    const first = readComeBack();
    backToNumber();
    // The new attempt reaches the not-on-list card again (no answer yet on it).
    onCard({ left: 'desk' });
    expect(useGymFirst.getState().comeBack).toBeNull();
    seen.hold?.release();
    await first;
    // The old "declined" answer never lands on the new attempt.
    expect(useGymFirst.getState()).toMatchObject({ step: 'notOnList', comeBack: null, notYet: false });
  });
  it('negative: a tap while reading does nothing ("Trying again…" is on, one read)', async () => {
    onCard({ left: 'desk' });
    seen.holdNext = true;
    const first = readComeBack();
    expect(useGymFirst.getState().reading).toBe(true);
    await readComeBack();
    await askDesk();
    expect(seen.reads).toBe(1);
    expect(seen.asks).toBe(0);
    seen.hold?.release();
    await first;
    expect(useGymFirst.getState().reading).toBe(false);
  });
  it('under 18 keeps today: the relink, then "Verify your number again"; no desk read', async () => {
    onCard({ adult: false, left: 'desk' });
    await readComeBack();
    expect(seen.relinks).toBe(1);
    expect(seen.reads).toBe(0);
    expect(useGymFirst.getState().comeBack).toBe('verifyAgain');
  });
  it('a QA build adult (proofAt kept, no real proof) reads the desk, never the under-18 relink', async () => {
    onCard({ adult: true, left: 'desk' });
    useGymFirst.setState({ proof: null });
    await readComeBack();
    expect(seen.reads).toBe(1);
    expect(seen.relinks).toBe(0);
  });
});

describe('join-one-journey B5: the ask from the Gym tab card (no verify screen open)', () => {
  it('the answer comes back as it is, and the verify screen is left alone', async () => {
    for (const a of [{ ok: true, linked: false }, { ok: true, linked: true }, { ok: false, problem: 'NO_PROOF' }]) {
      seen.ask = a;
      expect(await askDeskFromTab()).toEqual(a);
    }
    expect(seen.asks).toBe(3);
    expect(useGymFirst.getState()).toMatchObject({ step: 'form', comeBack: null, left: null, asking: false, askError: null });
  });

  it('one request: an ask of the verify screen is still on its way ("Skip for now" while sending)', async () => {
    onCard();
    seen.holdNext = true;
    const first = askDesk();
    restartVerify();
    const second = askDeskFromTab();
    seen.hold!.release();
    await first;
    expect(await second).toEqual({ ok: true, linked: false });
    expect(seen.asks).toBe(1);
    await askDeskFromTab();
    expect(seen.asks).toBe(2);
  });

  it('negative: she left the gym or moved to another one while it was sending: the answer is dropped', async () => {
    seen.holdNext = true;
    const p = askDeskFromTab();
    useGymShop.setState({ link: { memberKey: 'mk-2', joinCode: 'OTHER1', gymName: 'Other Gym' } as never });
    seen.hold!.release();
    expect(await p).toBeNull();
    useGymShop.setState({ link: null } as never);
    expect(await askDeskFromTab()).toBeNull();
    expect(seen.asks).toBe(1);
  });

  it('negative: another gym never gets the answer of a request that still runs for the old gym', async () => {
    seen.holdNext = true;
    const old = askDeskFromTab();
    const release = seen.hold!.release;
    useGymShop.setState({ link: { memberKey: 'mk-2', joinCode: 'OTHER1', gymName: 'Other Gym' } as never });
    seen.ask = { ok: false, problem: 'NO_PROOF' };
    expect(await askDeskFromTab()).toEqual({ ok: false, problem: 'NO_PROOF' });
    expect(seen.asks).toBe(2);
    release();
    expect(await old).toBeNull();
  });

  it('adults only: under 18 is no, and an age that cannot be read is no', async () => {
    expect(await adultHere()).toBe(true);
    seen.under18 = true;
    expect(await adultHere()).toBe(false);
    seen.under18 = 'fault';
    expect(await adultHere()).toBe(false);
  });
});

describe('Back on the card: the number step with the number in the box (design E10, F426)', () => {
  it('step form, the tried number kept, the old attempt kept (no "try the other number" line)', () => {
    onCard();
    useGymFirst.setState({ comeBack: 'asked' });
    backToNumber();
    expect(useGymFirst.getState()).toMatchObject({ step: 'form', number: '9876500003', attempt: 1, comeBack: null });
  });
});

/** join-one-journey F475 (task 6.4): the true reason of a failed answer, and "Join again" when the gym removed the join. */
const GYM = { memberKey: 'mk-1', joinCode: 'CRISPY', gymName: 'Crispy Curves' };
const NEW_GYM = { memberKey: 'mk-2', joinCode: 'OTHER1', gymName: 'Other Gym' };
const heldJoin = { v: 1 as const, code: 'CRISPY', gymName: 'Crispy Curves', first: 'Asha', last: 'Rao', choice: {} as never, joined: true, at: 5 };
const card = () => useGymFirst.getState();
const linkNow = () => useGymShop.getState().link;

describe('F475: Refresh says the true reason', () => {
  it('the gym removed the join: gone, and the link stays until she taps (owner\'s case)', async () => {
    seen.read = 'gone' satisfies Read;
    onCard({ left: 'desk' });
    await readComeBack();
    expect(card()).toMatchObject({ comeBack: 'gone', goneKey: 'mk-1', reading: false, step: 'notOnList' });
    expect(linkNow()).toMatchObject(GYM);
  });
  it('no internet and a gym error: each its own note, the mark of the request stays; the next answer counts', async () => {
    onCard({ left: 'desk' });
    for (const read of ['offline', 'noAnswer'] satisfies Read[]) {
      seen.read = read;
      await readComeBack();
      expect(card()).toMatchObject({ comeBack: read, reading: false });
      expect(card().left).not.toBeNull();
    }
    seen.read = 'waiting' satisfies Read;
    await readComeBack();
    expect(card().comeBack).toBe('deskWait');
    expect(seen.asks).toBe(0);
  });
  it('under 18: linked goes in; not added verifies again; each failed read says its reason', async () => {
    for (const relink of ['offline', 'noAnswer', 'gone'] as const) {
      onCard({ adult: false, left: 'desk' });
      useGymFirst.setState({ comeBack: null });
      seen.relink = relink;
      await readComeBack();
      expect(card().comeBack).toBe(relink);
    }
    onCard({ adult: false, left: 'desk' });
    useGymFirst.setState({ comeBack: null });
    seen.relink = 'linked';
    await readComeBack();
    expect(card().step).toBe('found');
  });
  it('after the join page: each failed read says its reason; a server without the function: as before', async () => {
    const cases = [
      [{ ok: false, error: { kind: 'BAD_KEY' } }, 'gone'],
      [{ ok: false, error: { kind: 'offline' }, unreached: true }, 'offline'],
      [{ ok: false, error: { kind: 'offline' } }, 'noAnswer'],
      [{ ok: false, error: { kind: 'other' } }, 'noAnswer'],
      [{ ok: false, missing: true }, 'gaveUp'],
      [{ ok: true, data: { ok: false, problem: 'NOT_ON_ROSTER', gymName: 'Crispy Curves', joinWaiting: { planName: '', startsOn: null } } }, 'sent'],
    ] as const;
    for (const [answer, note] of cases) {
      onCard({ left: 'join' });
      useGymFirst.setState({ comeBack: null });
      seen.membership = answer;
      await readComeBack();
      expect(card().comeBack).toBe(note);
    }
  });
  it('another reader noticed first: the link is gone already; Refresh, the ask and "Become a member" are never silent', async () => {
    for (const tap of [readComeBack, askDesk, becomeMember]) {
      onCard({ left: 'desk' });
      useGymFirst.setState({ comeBack: 'asked' });
      useGymShop.setState({ link: null } as never);
      await tap();
      expect(card()).toMatchObject({ comeBack: 'gone', goneKey: null });
    }
    expect(seen.reads + seen.asks).toBe(0);
  });
  it('the ask: GONE shows the card; NO_ANSWER says so and "Try again" asks again', async () => {
    seen.ask = { ok: false, problem: 'NO_ANSWER' } satisfies Ask;
    onCard();
    await askDesk();
    expect(card()).toMatchObject({ comeBack: 'noAnswer', askError: null, asking: false });
    seen.ask = { ok: false, problem: 'GONE' } satisfies Ask;
    await readComeBack();
    expect(seen.asks).toBe(2);
    expect(card()).toMatchObject({ comeBack: 'gone', goneKey: 'mk-1', asking: false });
  });
  it('negative: the gone card stays when the app comes to the front with no signal', async () => {
    seen.read = 'gone' satisfies Read;
    onCard({ left: 'desk' });
    await readComeBack();
    seen.read = 'offline' satisfies Read;
    await readComeBack('appFront');
    expect(card().comeBack).toBe('gone');
    expect(seen.reads).toBe(1);
  });
  it('negative: under 18 and the join page also drop an answer for an attempt she left', async () => {
    onCard({ left: 'join' });
    useGymFirst.setState({ comeBack: null });
    seen.membership = { ok: false, error: { kind: 'BAD_KEY' } };
    seen.holdNext = true;
    const first = readComeBack();
    backToNumber();
    seen.hold!.release();
    await first;
    expect(card()).toMatchObject({ step: 'form', comeBack: null, goneKey: null });
  });
});

/** What the card draws for an adult now (VerifyMembership passes the same fields). */
const drawn = (): string => {
  const s = card();
  const buttons = notOnListButtons(s.notOnList, false);
  return notOnListShow({ gymName: 'Crispy Curves', buttons, deskKnown: 'call', comeBack: s.comeBack, asked: s.requestSent, notYet: s.notYet, askError: s.askError, askBlocked: s.askBlocked, proofAtMs: s.proofAt, nowMs: Date.now() }).view;
};

describe('F475: "Request sent" shows only when a request was sent', () => {
  it('the gym takes no requests, she calls the desk and comes back offline: not "Request sent"', async () => {
    seen.ask = { ok: false, problem: 'GYM_CLOSED' } satisfies Ask;
    onCard();
    await askDesk();
    contactDesk();
    expect(card().left?.kind).toBe('desk');
    for (const read of ['offline', 'noAnswer'] satisfies Read[]) {
      seen.read = read;
      await readComeBack('appFront');
      expect(card()).toMatchObject({ comeBack: read, requestSent: false });
      expect(drawn()).toBe('card');
    }
  });
  it('sent, then the desk did not find her, she calls the desk and comes back offline: not "Request sent"', async () => {
    onCard();
    await askDesk();
    expect(card().requestSent).toBe(true);
    seen.read = 'declined' satisfies Read;
    await readComeBack();
    expect(drawn()).toBe('declined');
    contactDesk();
    seen.read = 'offline' satisfies Read;
    await readComeBack('appFront');
    expect(card()).toMatchObject({ comeBack: 'offline', requestSent: false });
    expect(drawn()).toBe('card');
  });
  it('the request ran out (notSent), and the ask that is answered with declined: no request waits', async () => {
    onCard();
    await askDesk();
    seen.read = 'notSent' satisfies Read;
    await readComeBack();
    expect(card().requestSent).toBe(false);
    seen.ask = { ok: false, problem: 'DECLINED' } satisfies Ask;
    await askDesk();
    expect(card()).toMatchObject({ comeBack: 'declined', requestSent: false });
  });
  it('still works: a request that was sent stays "Request sent" with no internet and with a slow gym', async () => {
    onCard();
    await askDesk();
    for (const read of ['offline', 'noAnswer'] satisfies Read[]) {
      seen.read = read;
      await readComeBack();
      expect(drawn()).toBe('asked');
    }
  });
  it('the gym says that a request waits: from then on a lost answer keeps "Request sent"; a new attempt starts with none', async () => {
    onCard({ left: 'desk' });
    await readComeBack();
    expect(card().requestSent).toBe(true);
    seen.read = 'offline' satisfies Read;
    await readComeBack();
    expect(drawn()).toBe('asked');
    backToNumber();
    expect(card().requestSent).toBe(false);
  });
});

describe('F475: gymLetGo, "Join again" and "Skip for now"', () => {
  it('a late answer of the old gym never removes the new gym; the present key goes, with the words for the Gym tab', () => {
    useGymShop.setState({ link: NEW_GYM as never });
    gymLetGo('mk-1');
    gymLetGo(null);
    expect(linkNow()).toMatchObject(NEW_GYM);
    gymLetGo('mk-2');
    expect(linkNow()).toBeNull();
    expect(useGymShop.getState().notice).toBe(UNLINKED_TEXT);
  });
  const gone = (host: 'app' | 'welcome'): void => {
    onCard({ left: 'desk' });
    useGymFirst.setState({ host, comeBack: 'gone', goneKey: 'mk-1', held: heldJoin, joined: { code: 'CRISPY', gymName: 'Crispy Curves', firstName: 'Asha' } });
  };
  it('on the welcome: the join form of the same gym with her name; not joined; no proof; the dead account is asked for', async () => {
    gone('welcome');
    expect(await joinAgain()).toBeNull();
    expect(linkNow()).toBeNull();
    expect(seen.forgets).toBe(1);
    expect(card()).toMatchObject({ step: 'form', comeBack: null, left: null, proof: null, number: '', joiningAgain: false, joined: { code: 'CRISPY' }, held: { code: 'CRISPY', first: 'Asha', last: 'Rao', joined: false } });
    expect(JSON.parse(mem.get('forgeai-gym-held-join') ?? 'null')).toMatchObject({ code: 'CRISPY', joined: false });
  });
  it('on the welcome with no held join (an older join): a held join is made from it', async () => {
    gone('welcome');
    useGymFirst.setState({ held: null });
    expect(await joinAgain()).toBeNull();
    expect(card().held).toMatchObject({ code: 'CRISPY', first: 'Asha', joined: false });
  });
  it('on the welcome: the app closes while the account is looked up: the gym is not forgotten', async () => {
    gone('welcome');
    seen.holdNext = true;
    const going = joinAgain();
    await vi.waitFor(() => expect(seen.hold).not.toBeNull());
    expect(linkNow()).toBeNull();
    // What the phone keeps at this moment brings the join form of the same gym back (resumeHeld).
    const kept = mem.get(GYM_HELD_KEY) ?? null;
    expect(parseHeldJoin(kept, Date.now())).toMatchObject({ code: 'CRISPY', first: 'Asha', last: 'Rao', joined: false });
    seen.hold!.release();
    await going;
    expect(card()).toMatchObject({ step: 'form', held: { code: 'CRISPY', joined: false } });
  });
  it('she read it on the card: "Skip for now" and "Join again" keep no words, so no pop-up says it a second time', async () => {
    gone('welcome');
    expect(letGoIfGone()).toBe(true);
    expect(linkNow()).toBeNull();
    expect(useGymShop.getState().notice).toBeNull();
    useGymShop.setState({ link: GYM as never, notice: null });
    gone('app');
    expect(await joinAgain()).toBe('CRISPY');
    expect(linkNow()).toBeNull();
    expect(useGymShop.getState().notice).toBeNull();
  });
  it('in the app: nothing is held any more, and the page of that gym opens', async () => {
    gone('app');
    expect(await joinAgain()).toBe('CRISPY');
    expect(mem.has(GYM_HELD_KEY)).toBe(false);
    expect(card()).toMatchObject({ held: null, joined: null, step: 'form', joiningAgain: false });
    expect(linkNow()).toBeNull();
  });
  it('busy while it runs, one at a time; a fault in between never leaves it busy', async () => {
    gone('app');
    seen.holdNext = true;
    const first = joinAgain();
    expect(card().joiningAgain).toBe(true);
    expect(await joinAgain()).toBeNull();
    await vi.waitFor(() => expect(seen.hold).not.toBeNull());
    seen.hold!.release();
    expect(await first).toBe('CRISPY');
    expect(seen.forgets).toBe(1);
    expect(card().joiningAgain).toBe(false);
  });
  it('negative: she switched to another gym meanwhile: that gym stays', async () => {
    gone('app');
    useGymShop.setState({ link: NEW_GYM as never });
    await joinAgain();
    expect(linkNow()).toMatchObject(NEW_GYM);
  });
  it('negative: Join again does nothing on any other card', async () => {
    onCard({ left: 'desk' });
    useGymFirst.setState({ comeBack: 'asked' });
    expect(await joinAgain()).toBeNull();
    expect(linkNow()).toMatchObject(GYM);
    expect(seen.forgets).toBe(0);
  });
  it('every gym call that lets the gym go looks for a deleted account, in the background; a late answer of an old gym does not', async () => {
    useGymShop.setState({ link: NEW_GYM as never });
    gymLetGo('mk-1');
    await new Promise((r) => setTimeout(r, 0));
    expect(seen.forgets).toBe(0);
    seen.holdNext = true;
    gymLetGo('mk-2');
    // The gym is gone at once; the look goes on behind the page.
    expect(linkNow()).toBeNull();
    await vi.waitFor(() => expect(seen.hold).not.toBeNull());
    expect(seen.forgets).toBe(1);
    seen.hold!.release();
  });
  it('Skip for now: the gym goes only from the gone card, and then her account is looked up', async () => {
    onCard({ left: 'desk' });
    useGymFirst.setState({ comeBack: 'asked', goneKey: null });
    expect(letGoIfGone()).toBe(false);
    expect(linkNow()).toMatchObject(GYM);
    gone('welcome');
    expect(seen.forgets).toBe(0);
    expect(letGoIfGone()).toBe(true);
    expect(linkNow()).toBeNull();
    await vi.waitFor(() => expect(seen.forgets).toBe(1));
  });
});

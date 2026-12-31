/**
 * join-one-journey B2 and B3 (starts S09, S11, S12, S13, S20): a member verifies the number with WhatsApp one time.
 * The proof of "Find my gym" is kept for 15 minutes, in memory only, and the join that follows uses it. The joins run for
 * real (startJoinVerify, holdSwitch + startVerify); the gym's server and WhatsApp are made up.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Claim = { ok: boolean; problem?: string };
const srv = vi.hoisted(() => ({
  /** How often WhatsApp was asked for (startCheck). */
  checks: [] as string[],
  joins: [] as { code: string; name: string }[],
  joinWords: null as string | null,
  claims: [] as string[],
  claim: { ok: true } as Claim,
  taken: 'free' as 'free' | 'taken' | 'no-answer',
  under18: false,
  found: [] as { memberId: string; gymName: string; endsOn: string | null }[],
  search: [] as unknown[],
  /** The gym search gives no answer, or a refusal. */
  searchFail: null as string | null,
  /** What "My membership" answers, and what happens on the phone while it is asked. */
  membership: { ok: false, error: { kind: 'offline' } } as unknown,
  notOnList: null as unknown,
  /** What happens on the phone while the list is asked. */
  duringList: (): void | Promise<void> => undefined,
  /** So many answers of the WhatsApp check get lost first. */
  lostChecks: 0,
  duringMembership: (): void => undefined,
  /** What happens on the phone while the claim is asked. */
  duringClaim: (): void | Promise<void> => undefined,
  /** R-1140: the calls in their order, and the "verified" cards. */
  order: [] as string[],
  cards: [] as string[],
  /** What went to the gym about her request, with the member key and the proof; and the pages that were opened. */
  desk: [] as string[],
  /** What the desk says when the app reads its answer (R-1148). */
  deskSays: 'waiting' as 'waiting' | 'in',
  opened: [] as string[],
  letGo: [] as (string | null)[],
  /** The gym deleted her account too: the phone still stores it, and the number check never gets an answer for it. */
  dead: false,
  looks: 0,
  duringLook: async (): Promise<void> => undefined,
  deletes: 0,
  /** How often the Plus record was checked because nobody is signed in any more. */
  plusAsks: 0,
  /** The app comes to the front: the last listener of AppState. */
  front: (_state: string): void => undefined,
}));

vi.mock('@/shop/gymApi', () => ({
  apiClaimPhone: async (_key: string, proof: string) => {
    srv.claims.push(proof);
    srv.order.push('claim');
    const answer = srv.claim;
    await srv.duringClaim();
    return answer;
  },
  apiFindGyms: async () => ({ ok: true, gyms: srv.search, nameCheck: false }),
  apiMembership: async () => {
    srv.order.push('read');
    srv.duringMembership();
    return srv.membership;
  },
  apiNotOnList: async (key: string, proof: string) => {
    srv.desk.push(`list ${key} ${proof}`);
    const answer = srv.notOnList;
    await srv.duringList();
    return answer;
  },
  apiAskDesk: async (key: string) => {
    srv.desk.push(`ask ${key}`);
    return { ok: true, linked: false, joinWaiting: false };
  },
  apiDeskRead: async (key: string) => {
    srv.desk.push(`read ${key}`);
    return srv.deskSays;
  },
  apiJoinTicket: async (key: string, proof: string) => {
    srv.desk.push(`become ${key} ${proof}`);
    return { ok: true, joinCode: 'IRONPA', ticket: 'ticket-1' };
  },
  apiLeaveQuietly: async () => true,
  apiPreview: async () => ({ ok: true, data: { gymName: 'Iron Paradise', joinCode: 'IRONPA', brand: null } }),
}));
vi.mock('@/shop/findGymApi', async (orig) => {
  const real = await orig<typeof import('@/shop/findGymApi')>();
  return {
    ...real,
    findGyms: async () => (srv.searchFail ? { ok: false, problem: srv.searchFail } : { ok: true, gyms: srv.search, nameCheck: false }),
    startCheck: async (mobile: string) => {
      srv.checks.push(mobile);
      return { ok: true, start: { id: `chk-${srv.checks.length}`, code: '123456', waNumber: '919999999999', waText: 'MettleUp code 123456.', expiresAt: Date.now() + 10 * 60_000 } };
    },
    checkStatus: async (id: string) => (srv.lostChecks-- > 0 ? null : { state: 'verified', proof: `wa-${id}` }),
    qaFindAnswer: () => null,
  };
});
vi.mock('@/shop/gymActions', async () => {
  const { useGymShop } = await import('@/shop/gymStore');
  const join = async (code: string, name: string): Promise<string | null> => {
    srv.joins.push({ code, name });
    if (srv.joinWords) return srv.joinWords;
    useGymShop.setState({ link: { gymId: `gym-${code}`, gymName: 'Iron Paradise', memberId: `m-${code}`, memberKey: `k-${code}`, joinCode: code, name } as never });
    return null;
  };
  // The real rule of gymActions.gymLetGo: only the gym that holds this key goes.
  const gymLetGo = (key: string | null): void => {
    srv.letGo.push(key);
    if (key && useGymShop.getState().link?.memberKey === key) useGymShop.setState({ link: null });
  };
  return { joinGym: join, joinFromInvite: join, gymLetGo };
});
vi.mock('@/shop/leaveFlow', () => ({ settleSwitchOrders: async () => true }));
vi.mock('@/shop/gymMessagesAsk', () => ({ askGymMessages: async () => false }));
vi.mock('@/shop/termsTickRun', () => ({ sendPendingTick: async () => undefined }));
vi.mock('@/shop/joinSharing', async (orig) => ({ ...(await orig<Record<string, unknown>>()), applyJoinSharing: () => undefined }));
vi.mock('@/onboarding/provenPhone', () => ({ keepProvenPhone: async () => undefined, deviceProvenDeps: () => ({}) }));
vi.mock('@/onboarding/numberTakenApi', () => ({
  numberCheckNow: async () => (srv.dead && useAccount.getState().account ? 'no-answer' : srv.taken),
}));
vi.mock('@/plan/memberPlanStore', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  noteFoundGym: (memberId: string, gymName: string, endsOn: string | null) => void srv.found.push({ memberId, gymName, endsOn }),
}));
vi.mock('@/shop/verifiedNote', () => ({
  showVerifiedNote: (gym: string) => {
    srv.cards.push(gym);
    return true;
  },
}));
// The real one takes the AppState listener that `srv.front` uses; the sender is called by hand here (R-1140).
vi.mock('@/lib/outboxSenders', () => ({ startOutbox: () => undefined }));
vi.mock('@/cloud/copySync', () => ({ profileUnder18: async () => srv.under18, stopWatchingCloudCopy: () => undefined }));
vi.mock('@/cloud/account', () => ({
  signOutAccount: async () => undefined,
  // The real rule of forgetDeadAccount: only an account that is gone on the server is forgotten.
  forgetDeadAccount: async () => {
    srv.looks += 1;
    await srv.duringLook();
    if (srv.dead) useAccount.getState().accountForgotten();
    return srv.dead;
  },
  deleteAccount: async () => {
    srv.deletes += 1;
    return { what: 'deleted', appleLeft: false };
  },
}));
vi.mock('@/plan/planSync', () => ({ followOwnedAfterAccountChange: async () => void (srv.plusAsks += 1) }));
vi.mock('expo-constants', () => ({ default: { expoConfig: { extra: {} } } }));
vi.mock('@/onboarding/phoneSignInApi', () => ({
  finishStraightIn: async () => 'in',
  dropHiddenMachines: async () => undefined,
  useStraightIn: { getState: () => ({ gymName: null, needsSteps: null }), setState: () => undefined },
}));
// AsyncStorage and react-native resolve to ONE stub file (vitest.config.ts): this mock carries the fake storage.
vi.mock('react-native', async () => {
  const { fakeNative } = await import('./eraseFakes');
  const fixed: Record<string, unknown> = {
    ...fakeNative,
    AppState: {
      currentState: 'active',
      addEventListener: (_event: string, f: (state: string) => void) => {
        srv.front = f;
        return { remove: () => undefined };
      },
    },
    Linking: { openURL: async (url: string) => void srv.opened.push(url), canOpenURL: async () => true },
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

import { mem, resetFakes } from './eraseFakes';
import {
  applyQaFindLink,
  askDesk,
  becomeMember,
  clearJoined,
  dropBackFind,
  dropHeldJoin,
  forgetGymFirst,
  GYM_HELD_KEY,
  holdSwitch,
  joinAsksWhatsApp,
  joinBackFound,
  joinedHeldWaits,
  joinedPageClosed,
  joinFormClosed,
  keptProof,
  keepTryingShown,
  keptProofEnds,
  letGoIfGone,
  openVerify,
  readComeBack,
  resumeHeld,
  setVerifyNumber,
  startBackFind,
  startJoinVerify,
  startVerify,
  tryAnotherNumber,
  useGymFirst,
  type VerifyHost,
} from '@/onboarding/gymFirstApi';
import { keptNumberFill, keptNumberTyped } from '@/onboarding/joinQuiet';
import { inviteProgress, listCardLeft } from '@/onboarding/joinVerified';
import { drainOutbox, readOutbox, registerOutboxSender } from '@/lib/outbox';
import { CHECK_IN_NOW } from '@/shop/checkInNow';
import { becomeButton, COME_BACK_WORDS, notOnListShow } from '@/shop/comeBack';
import { FRONT_DESK_WORDS, notOnListButtons } from '@/shop/frontDesk';
import { inviteStanding } from '@/shop/gym';
import { openInvite } from '@/shop/inviteLanding';
import { verifyShows } from '@/shop/verifyMembership';
import { setQaJoinProofBuild, setQaPlanBuild } from '@/plan/memberPlanStore';
import { QA_PROOF, type FoundGym } from '@/shop/findGym';
import { claimIfJoined, forgetFound, foundForJoin, keepLooseProof, looseProof, noteQaProof, proofWaiting, rememberFound, setQaFind } from '@/shop/findGymApi';
import { useGymShop } from '@/shop/gymStore';
import { sendGymLink } from '@/shop/gymLinkOwed';
import { GYM_FIRST_WORDS } from '@/onboarding/gymFirst';
import { PENDING_LINK_STORAGE_KEY, pendingSaved, peekPendingInvite, setPendingInvite } from '@/shop/pendingInvite';
import { useAccount } from '@/store/accountStore';
import { lookForDeadAccount } from '@/cloud/deadAccountLook';

const MIN = 60_000;
const ME = '9876543210';
const GYM: FoundGym = { gymId: 'gym-IRONPA', gymName: 'Iron Paradise', joinCode: 'IRONPA', endsOn: '2027-03-31', pass: false };
const JOIN = { code: 'IRONPA', gymName: 'Iron Paradise', first: 'Asha', last: 'Rao', choice: { trainers: true, machines: false, messages: true } };

const later = (ms: number): void => void vi.setSystemTime(Date.now() + ms);
const signedInAs = (userId: string | null): void => useAccount.setState({ account: userId ? ({ userId } as never) : null });
const oldGym = (): void => void useGymShop.setState({ link: { gymId: 'gym-old', gymName: 'Old Gym', memberId: 'm-old', memberKey: 'k-old', joinCode: 'AAAAAA', name: 'Asha Rao' } as never });
async function join(number: string, more: Partial<typeof JOIN> = {}, host: VerifyHost = 'app'): Promise<void> {
  setVerifyNumber(number);
  await startJoinVerify({ ...JOIN, ...more }, host);
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
  vi.setSystemTime(new Date('2026-12-23T10:00:00Z'));
  resetFakes();
  forgetGymFirst();
  Object.assign(srv, { checks: [], joins: [], joinWords: null, claims: [], claim: { ok: true }, taken: 'free', under18: false, found: [], search: [], searchFail: null, membership: { ok: false, error: { kind: 'offline' } }, duringMembership: () => undefined, duringClaim: () => undefined, duringList: () => undefined, lostChecks: 0, notOnList: { ok: true, gymName: 'Iron Paradise', onList: false, joinOpen: true, desk: null }, order: [], cards: [], desk: [], deskSays: 'waiting', opened: [], letGo: [], dead: false, looks: 0, duringLook: async () => undefined, deletes: 0, plusAsks: 0 });
  useGymShop.setState({ link: null });
  signedInAs('u1');
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
  forgetGymFirst();
  vi.useRealTimers();
});

describe('B2: no gym had the number, then she scans the QR or types the code (F482)', () => {
  it('the same number: the app joins and claims with the kept proof, with no second WhatsApp', async () => {
    keepLooseProof('p1', ME);
    later(5 * MIN);
    await join('98765 43210');
    expect(srv.checks).toEqual([]);
    expect(srv.joins).toEqual([{ code: 'IRONPA', name: 'Asha Rao' }]);
    expect(srv.claims).toEqual(['p1']);
    expect(useGymFirst.getState()).toMatchObject({ step: 'found', triedNumber: ME });
  });
  it('F477 (cause b): the join is made: its link goes, also when only the storage has it; another gym\'s stays; a refused join keeps it', async () => {
    const saved = (): { invite?: string } => JSON.parse(mem.get(PENDING_LINK_STORAGE_KEY) ?? '{}') as { invite?: string };
    const restart = async (code: string): Promise<void> => {
      setPendingInvite(null);
      await pendingSaved();
      mem.set(PENDING_LINK_STORAGE_KEY, JSON.stringify({ invite: code, checkIn: null, at: Date.now() }));
      forgetGymFirst();
      useGymShop.setState({ link: null });
      keepLooseProof('p1', ME);
    };
    await restart('IRONPA');
    srv.joinWords = 'You are offline.';
    await join(ME);
    expect(useGymFirst.getState()).toMatchObject({ step: 'form', error: 'You are offline.', held: { joined: false } });
    expect(saved().invite).toBe('IRONPA');
    srv.joinWords = null;
    await restart('IRONPA');
    await join(ME);
    expect(useGymFirst.getState().step).toBe('found');
    expect(mem.has(PENDING_LINK_STORAGE_KEY)).toBe(false);
    await restart('OTHER1');
    await join(ME);
    expect(useGymFirst.getState().step).toBe('found');
    expect(saved().invite).toBe('OTHER1');
    expect(peekPendingInvite()).toBe('OTHER1');
    setPendingInvite(null);
    await pendingSaved();
  });
  it('not on the list of that gym: the newest cards show, and the proof opens "Become a member"', async () => {
    srv.claim = { ok: false, problem: 'NOT_ON_ROSTER' };
    keepLooseProof('p1', ME);
    await join(ME);
    expect(srv.checks).toEqual([]);
    expect(useGymFirst.getState()).toMatchObject({ step: 'notOnList', proof: 'p1', notOnList: { ok: true, joinOpen: true } });
  });
  it('another number: WhatsApp verifies the new number, and the kept proof is not used', async () => {
    keepLooseProof('p1', ME);
    await join('9000000001');
    expect(srv.checks).toEqual(['9000000001']);
    expect(srv.joins).toEqual([]);
    expect(srv.claims).toEqual([]);
    expect(looseProof()).toMatchObject({ proof: 'p1', mobile: ME });
  });
  it('16 minutes later: WhatsApp again, with no error', async () => {
    keepLooseProof('p1', ME);
    later(16 * MIN);
    expect(looseProof()).toBeNull();
    await join(ME);
    expect(srv.checks).toEqual([ME]);
    expect(srv.claims).toEqual([]);
    expect(useGymFirst.getState()).toMatchObject({ step: 'waiting', error: null });
  });
  it('the 15 minutes count from the moment the phone got the proof, not from the moment it was kept', async () => {
    const real = await vi.importActual<typeof import('@/shop/findGymApi')>('@/shop/findGymApi');
    const proof = 'a'.repeat(32);
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ ok: true, state: 'verified', proof }), { status: 200 }));
    try {
      const got = await real.checkStatus('chk-1');
      expect(got).toMatchObject({ state: 'verified', proof });
      const made = Date.now();
      later(10 * MIN);
      real.keepLooseProof(proof, ME);
      expect(real.looseProof()?.at).toBe(made);
      later(6 * MIN);
      expect(real.looseProof()).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it('a proof goes in one time only', async () => {
    keepLooseProof('p1', ME);
    await join(ME);
    expect(looseProof()).toBeNull();
    // Another gym right after it: the used proof is not taken again.
    forgetGymFirst();
    useGymShop.setState({ link: null });
    await join(ME, { code: 'OTHER1' });
    expect(srv.claims).toEqual(['p1']);
    expect(srv.checks).toEqual([ME]);
  });
  it('a refused or offline join keeps the proof: one more tap joins with no WhatsApp', async () => {
    keepLooseProof('p1', ME);
    srv.joinWords = 'You are offline. Try again when you have internet.';
    await join(ME);
    expect(useGymFirst.getState()).toMatchObject({ step: 'form', error: srv.joinWords });
    expect(srv.claims).toEqual([]);
    expect(keptProof('ironpa')).toMatchObject({ mobile: ME, found: null });
    // Never for another gym's page.
    expect(keptProof('OTHER1')).toBeNull();
    srv.joinWords = null;
    await join(ME);
    expect(srv.checks).toEqual([]);
    expect(srv.claims).toEqual(['p1']);
    expect(useGymFirst.getState().step).toBe('found');
    expect(keptProof('IRONPA')).toBeNull();
  });
  it('the proof keeps its own time: 14 minutes old at the join, "Become a member" 6 minutes later asks to verify again', async () => {
    const become = (): string | null =>
      becomeButton({ buttons: { become: true } as never, proofAtMs: useGymFirst.getState().proofAt, nowMs: Date.now(), sent: false });
    srv.claim = { ok: false, problem: 'NOT_ON_ROSTER' };
    keepLooseProof('p1', ME);
    const made = Date.now();
    later(14 * MIN);
    await join(ME);
    expect(srv.checks).toEqual([]);
    expect(useGymFirst.getState().proofAt).toBe(made);
    later(6 * MIN);
    expect(become()).toBe('verifyAgain');
  });
  it('a refused join does not make the proof younger', async () => {
    keepLooseProof('p1', ME);
    later(14 * MIN);
    srv.joinWords = 'That did not work. Try again.';
    await join(ME);
    later(2 * MIN);
    expect(keptProof('IRONPA')).toBeNull();
    srv.joinWords = null;
    await join(ME);
    expect(srv.checks).toEqual([ME]);
  });
  it('the number signs in another account: nothing joins, and the proof is over', async () => {
    // Its own proof: the app asks this question one time for each proof.
    srv.taken = 'taken';
    keepLooseProof('p-taken', ME);
    await join(ME);
    expect(useGymFirst.getState().step).toBe('taken');
    expect(srv.joins).toEqual([]);
    expect(keptProof('IRONPA')).toBeNull();
  });
  it('nothing of the proof is written on the phone', async () => {
    keepLooseProof('proof-secret', ME);
    srv.joinWords = 'That did not work. Try again.';
    await join(ME);
    expect([...mem.values()].join('\n')).not.toContain('proof-secret');
  });
});

describe('B2: "Find my gym" keeps the proof (source check: the page draws with React Native)', () => {
  const page = readFileSync(resolve(__dirname, '../../src/app/find-gym.tsx'), 'utf8');
  it('an answer with no gym keeps it with the number that WhatsApp verified, before any other step', () => {
    const search = page.slice(page.indexOf('const search = useCallback('), page.indexOf('// R-1060 (D8)'));
    const keep = search.indexOf('if (a.gyms.length === 0) keepLooseProof(proof, mobile);');
    expect(keep).toBeGreaterThan(search.indexOf('if (!a.ok) {'));
    expect(keep).toBeLessThan(search.indexOf('a.nameCheck'));
    expect(page).toContain('await search(s.proof, firstNameOf(name), mobile10(phone));');
  });
  it('a taken number, a failed search and a made-up answer of a test build keep nothing', () => {
    expect(page.match(/keepLooseProof\(/g)).toHaveLength(1);
  });
});

describe('B2: the next person on this phone never gets the last person\'s number', () => {
  const both = (): void => {
    rememberFound('p-found', GYM, ME);
    keepLooseProof('p1', ME);
  };
  it('an erase drops both proofs', () => {
    both();
    forgetGymFirst();
    expect(looseProof()).toBeNull();
    expect(proofWaiting()).toBe(false);
  });
  it('a sign-out drops both proofs', async () => {
    both();
    await useAccount.getState().signOut();
    expect(useAccount.getState().account).toBeNull();
    expect(looseProof()).toBeNull();
    await vi.waitFor(() => expect(proofWaiting()).toBe(false));
  });
  it('another account gets nothing, also when nobody told the proof', async () => {
    keepLooseProof('p1', ME);
    signedInAs('u2');
    expect(looseProof()).toBeNull();
    expect(keptProof('IRONPA')).toBeNull();
    await join(ME);
    expect(srv.checks).toEqual([ME]);
    // It does not come back with the first account.
    signedInAs('u1');
    expect(looseProof()).toBeNull();
  });
});

describe('B2: the number in the box never goes to the next person, and an older one never stays', () => {
  const box = (): { number: string; triedNumber: string } => {
    const { number, triedNumber } = useGymFirst.getState();
    return { number, triedNumber };
  };
  const EMPTY = { number: '', triedNumber: '' };
  /** What the join page does when it opens (JoinQuiet). */
  const pageOpens = (code = 'IRONPA'): void => {
    const fill = keptNumberFill(box().number, keptProof(code)?.mobile ?? null);
    if (fill) setVerifyNumber(fill);
  };
  it('A leaves the join page with her number filled in, signs out, and B signs in: the box is empty', async () => {
    keepLooseProof('p1', ME);
    pageOpens();
    expect(box().number).toBe(ME);
    joinFormClosed();
    expect(box()).toEqual(EMPTY);
    await useAccount.getState().signOut();
    await vi.waitFor(() => expect(looseProof()).toBeNull());
    signedInAs('u2');
    pageOpens();
    expect(box()).toEqual(EMPTY);
  });
  it('a sign-out alone empties the box and ends the card that names the number', async () => {
    useGymFirst.setState({ number: ME, triedNumber: ME, step: 'notOnList' });
    await useAccount.getState().signOut();
    await vi.waitFor(() => expect(box()).toEqual(EMPTY));
    expect(useGymFirst.getState().step).toBe('form');
  });
  it('an erase empties it, and so does the end of a join', async () => {
    useGymFirst.setState({ number: ME, triedNumber: ME });
    forgetGymFirst();
    expect(box()).toEqual(EMPTY);
    useGymFirst.setState({ number: ME, triedNumber: ME });
    clearJoined();
    expect(box()).toEqual(EMPTY);
  });
  it('she typed another number, went Back, verified hers in "Find my gym" and scans: the box shows hers', () => {
    setVerifyNumber('9000000001');
    joinFormClosed();
    keepLooseProof('p1', ME);
    pageOpens();
    expect(box().number).toBe(ME);
  });
  it('a number that she typed on the page that is open now stays', () => {
    keepLooseProof('p1', ME);
    setVerifyNumber('9000000001');
    pageOpens();
    expect(box().number).toBe('9000000001');
  });
  it('the trip to WhatsApp and back keeps the number: the form closes for the waiting card', async () => {
    await join(ME);
    expect(useGymFirst.getState().step).toBe('waiting');
    joinFormClosed();
    expect(box()).toEqual({ number: ME, triedNumber: ME });
    await vi.advanceTimersByTimeAsync(3000);
    await vi.waitFor(() => expect(useGymFirst.getState().step).toBe('found'));
    expect(box().triedNumber).toBe(ME);
  });
  it('a join that is on its way, and the gym that welcome back found, keep the number too', async () => {
    keepLooseProof('p1', ME);
    const going = join(ME);
    joinFormClosed();
    expect(box().number).toBe(ME);
    await going;
    expect(useGymFirst.getState()).toMatchObject({ step: 'found', triedNumber: ME });
    forgetGymFirst();
    const backFind = { gymName: null, first: 'Asha', last: 'Rao', choice: JOIN.choice, route: { kind: 'verified' as const, gym: GYM } };
    useGymFirst.setState({ number: ME, triedNumber: ME, backFind });
    joinFormClosed();
    expect(box().triedNumber).toBe(ME);
    dropBackFind();
    expect(box()).toEqual(EMPTY);
  });
  it('the join form calls it when it closes (source check: it draws with React Native)', () => {
    const quiet = readFileSync(resolve(__dirname, '../../src/onboarding/components/JoinQuiet.tsx'), 'utf8');
    expect(quiet).toContain('useLayoutEffect(() => joinFormClosed, []);');
  });
});

describe('Back just after "Join": nothing goes on with the page closed', () => {
  const NOTHING = { held: null, joined: null, step: 'form', start: null, error: null };
  it('Back while the join is being kept on the phone: no join, no claim, and the proof waits for the next join', async () => {
    keepLooseProof('p1', ME);
    const going = join(ME);
    dropHeldJoin();
    await going;
    expect(useGymFirst.getState()).toMatchObject(NOTHING);
    expect(srv.joins).toEqual([]);
    expect(srv.claims).toEqual([]);
    expect(looseProof()).toMatchObject({ proof: 'p1', mobile: ME });
    await join(ME);
    expect(srv.checks).toEqual([]);
    expect(srv.claims).toEqual(['p1']);
  });
  it('the same with a number that is not verified: no WhatsApp message is asked for', async () => {
    const going = join(ME);
    dropHeldJoin();
    await going;
    expect(srv.checks).toEqual([]);
    expect(useGymFirst.getState()).toMatchObject(NOTHING);
  });
  it('she is in the gym, and leaves while her membership is read: no WhatsApp, and the closed page is not "found"', async () => {
    for (const answer of [{ ok: false, error: { kind: 'offline' } }, { ok: true, data: { ok: true } }]) {
      forgetGymFirst();
      useGymShop.setState({ link: null });
      Object.assign(srv, { membership: { ok: false, error: { kind: 'offline' } }, duringMembership: () => undefined, claim: { ok: false, problem: 'OFFLINE' }, checks: [] });
      keepLooseProof(`p-${answer.ok}`, ME);
      await join(ME);
      expect(useGymFirst.getState().held?.joined).toBe(true);
      Object.assign(srv, { membership: answer, duringMembership: clearJoined });
      await join(ME);
      expect(srv.checks).toEqual([]);
      expect(useGymFirst.getState()).toMatchObject(NOTHING);
    }
  });
  /** She joined, the link to the gym's list got no answer, and the page offers the verify form again. */
  const joinedNotLinked = async (): Promise<void> => {
    // R-1140: after OFFLINE the proof is kept now; these cases are about a form with no proof.
    srv.claim = { ok: false, problem: 'BAD_PROOF' }; // old words on purpose
    srv.membership = { ok: true, data: { ok: false, problem: 'NO_PHONE' } };
    keepLooseProof('p1', ME);
    await join(ME);
    expect(useGymFirst.getState()).toMatchObject({ step: 'form', held: { joined: true } });
    expect(srv.checks).toEqual([]);
  };
  it('iPhone: she is in the gym, and swipes back while her membership is read: no WhatsApp, and the next tap works', async () => {
    await joinedNotLinked();
    srv.duringMembership = joinedPageClosed;
    await join(ME);
    expect(srv.checks).toEqual([]);
    expect(useGymFirst.getState()).toMatchObject({ step: 'form', start: null, held: { joined: true } });
    srv.duringMembership = () => undefined;
    await join(ME);
    expect(srv.checks).toEqual([ME]);
    expect(srv.joins).toHaveLength(1);
  });
  it('iPhone: the same while the WhatsApp message is being made: it never opens', async () => {
    await joinedNotLinked();
    setVerifyNumber(ME);
    const going = startVerify();
    joinedPageClosed();
    await going;
    expect(useGymFirst.getState()).toMatchObject({ step: 'form', start: null });
  });
  it('iPhone, /verify-gym from the Gym tab: she swipes back while the message is being made: it never opens', async () => {
    oldGym();
    openVerify('Old Gym', 'Asha', 'AAAAAA');
    setVerifyNumber(ME);
    const going = startVerify();
    joinedPageClosed();
    await going;
    expect(useGymFirst.getState()).toMatchObject({ step: 'form', start: null });
    // The next visit starts afresh and works.
    openVerify('Old Gym', 'Asha', 'AAAAAA');
    setVerifyNumber(ME);
    await startVerify();
    expect(useGymFirst.getState()).toMatchObject({ step: 'waiting' });
    // A message that is already out stays: the answer is still read.
    joinedPageClosed();
    expect(useGymFirst.getState()).toMatchObject({ step: 'waiting' });
    const page = readFileSync(resolve(__dirname, '../../src/app/verify-gym.tsx'), 'utf8');
    expect(page).toContain('useEffect(() => joinedPageClosed, []);');
  });
  it('negative: with nothing on its way, the words of the last try stay (the page is drawn again in the gym colours)', async () => {
    await joinedNotLinked();
    const words = useGymFirst.getState().error;
    expect(words).not.toBeNull();
    joinedPageClosed();
    expect(useGymFirst.getState().error).toBe(words);
  });
  it('negative: a join that is not made yet is not stopped here (dropHeldJoin does that), and the join page calls both', async () => {
    const going = join(ME);
    joinedPageClosed();
    await going;
    expect(srv.checks).toEqual([ME]);
    const page = readFileSync(resolve(__dirname, '../../src/shop/InviteScreen.tsx'), 'utf8').replace(/\r\n/g, '\n');
    expect(page).toMatch(/s\.step !== 'found'\) dropHeldJoin\(\);[^;]*joinedPageClosed\(\);\s*\},\s*\[\],/);
  });
  it('she joined, her number is not on the list, and the page closes (iPhone swipe): the card and the join go with it', async () => {
    const { listCardLeft } = await import('@/onboarding/joinVerified');
    const at = (redrawn: boolean): boolean => {
      const s = useGymFirst.getState();
      return listCardLeft({ joined: s.held?.joined === true, step: s.step, redrawn });
    };
    srv.claim = { ok: false, problem: 'NOT_ON_ROSTER' };
    keepLooseProof('p1', ME);
    // While the join is checked: it colours the app, so its own page is drawn again. That is no leaving.
    let during = true;
    const stop = useGymFirst.subscribe((s) => {
      if (s.step === 'checking') during = during && !at(false);
    });
    await join(ME);
    stop();
    expect(during).toBe(true);
    expect(useGymFirst.getState()).toMatchObject({ step: 'notOnList', held: { joined: true } });
    // The gym's colours, or dark at sunset: the same page comes back with its card.
    expect(at(true)).toBe(false);
    expect(at(false)).toBe(true);
    clearJoined();
    expect(useGymFirst.getState()).toMatchObject(NOTHING);
    // Must not: a join that is not made (dropHeldJoin does that), and the verify form after "Change".
    expect(listCardLeft({ joined: false, step: 'notOnList', redrawn: false })).toBe(false);
    for (const step of ['form', 'waiting', 'saving', 'checking', 'found', 'taken']) expect(listCardLeft({ joined: true, step, redrawn: false })).toBe(false);
    const page = readFileSync(resolve(__dirname, '../../src/shop/InviteScreen.tsx'), 'utf8').replace(/\r\n/g, '\n');
    expect(page).toMatch(/const look = useGymTheme\.getState\(\)\.epoch;\s*return \(\) => \{/);
    expect(page).toContain('const redrawn = useGymTheme.getState().epoch !== look;');
    expect(page).toContain('if (mine && listCardLeft({ joined: s.held?.joined === true, step: s.step, redrawn })) clearJoined();');
  });
  it('negative: she stays: the membership that is found opens the gym', async () => {
    srv.claim = { ok: false, problem: 'OFFLINE' };
    keepLooseProof('p1', ME);
    await join(ME);
    srv.membership = { ok: true, data: { ok: true } };
    await join(ME);
    expect(srv.checks).toEqual([]);
    expect(srv.joins).toHaveLength(1);
    expect(useGymFirst.getState().step).toBe('found');
  });
  it('the pages stop after each wait when they have closed (source check: they draw with React Native)', () => {
    const src = (p: string): string => readFileSync(resolve(__dirname, '../../src', p), 'utf8').replace(/\r\n/g, '\n');
    const quiet = src('onboarding/components/JoinQuiet.tsx');
    const page = src('shop/InviteScreen.tsx');
    for (const s of [quiet, page]) expect(s).toMatch(/closed\.current = false;\s*return \(\) => \{\s*closed\.current = true;\s*\};\s*\}, \[\]\);/);
    const tap = quiet.slice(quiet.indexOf('const join = async'), quiet.indexOf("if (face === 'loading')"));
    // Repair d: one function asks them in order and stops at a closed page (tapQuestions.test.ts proves it).
    expect(tap).toContain('await tapQuestions(() => closed.current, [() => terms.check(), () => beforeJoin?.() ?? null]);');
    expect(tap).toMatch(/if \(asked\.kind === 'closed'\) return;\s*if \(asked\.kind === 'words'\) return setError\(asked\.words\);\s*setOpens\(/);
    expect(tap.split('await ')).toHaveLength(5);
    const found = page.slice(page.indexOf('const joinVerified = async'), page.indexOf('// R-721 item 19'));
    expect(found).toMatch(/await tapQuestions\(\(\) => closed\.current, \[under18Stop\]\);\s*if \(asked\.kind !== 'go'\) return asked\.kind === 'words' \? asked\.words : null;\s*setVerifyNumber/);
    const change = page.slice(page.indexOf('const onJoin = async'), page.indexOf('const standing ='));
    // A switch: the age, the name, then the open orders; "Stay" is no words.
    const order = ['const asks: TapQuestion[] = [under18Stop];', 'switchNameWords(name)', 'await askSwitchFirst(code, newGym)', 'await tapQuestions(() => closed.current, asks);', 'setBusy(false);', "if (asked.kind === 'closed') return;", 'holdSwitch('].map((x) => change.indexOf(x));
    expect(order.every((x) => x > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(change).toContain("return a === 'go' || stayed ? null : a;");
    expect(change).toContain("if (stayed || standing !== 'other') return;");
  });
});

describe('F475: the gym removed the join, and she verifies her number', () => {
  const NUMBER = '9876500101';
  const removed = { ok: false, error: { kind: 'BAD_KEY' } };
  const savedJoin = (): { joined?: boolean } | null => JSON.parse(mem.get(GYM_HELD_KEY) ?? 'null') as { joined?: boolean } | null;
  /** The join is made on the welcome, the app is closed, and the welcome opens again with it. */
  const reopened = async (): Promise<void> => {
    srv.claim = { ok: false, problem: 'OFFLINE' };
    keepLooseProof('p1', NUMBER);
    await join(NUMBER, {}, 'welcome');
    const kept = mem.get(GYM_HELD_KEY) ?? '';
    const link = useGymShop.getState().link;
    forgetGymFirst();
    mem.set(GYM_HELD_KEY, kept);
    useGymShop.setState({ link });
    expect(await resumeHeld()).toMatchObject({ code: 'IRONPA', joined: true });
    expect(srv.joins).toHaveLength(1);
    srv.claim = { ok: true };
  };
  /** She comes back from WhatsApp: the app reads its answer (`verified`), and the join goes on to the link with the gym's list. */
  const whatsAppAnswers = async (): Promise<void> => {
    srv.front('active');
    await vi.waitFor(() => expect(srv.claims).toContain('wa-chk-1'));
  };
  it('removed while the app was closed on the welcome: the same tap makes a fresh join', async () => {
    await reopened();
    srv.membership = removed;
    await join(NUMBER, {}, 'welcome');
    expect(srv.letGo).toEqual(['k-IRONPA']);
    expect(useGymShop.getState().link).toBeNull();
    expect(useGymFirst.getState()).toMatchObject({ step: 'waiting', error: null, held: { code: 'IRONPA', joined: false } });
    expect(savedJoin()).toMatchObject({ code: 'IRONPA', joined: false });
    expect(srv.checks).toEqual([NUMBER]);
    await whatsAppAnswers();
    expect(srv.joins).toHaveLength(2);
    expect(useGymShop.getState().link).toMatchObject({ memberKey: 'k-IRONPA' });
    expect(useGymFirst.getState().error).toBeNull();
  });
  it('another reader let the gym go before her tap: a fresh join too', async () => {
    await reopened();
    useGymShop.setState({ link: null });
    await join(NUMBER, {}, 'welcome');
    await whatsAppAnswers();
    expect(srv.joins).toHaveLength(2);
    expect(useGymShop.getState().link).toMatchObject({ memberKey: 'k-IRONPA' });
    expect(useGymFirst.getState().error).toBeNull();
  });
  it('the gym deleted her account too: the phone forgets it first, so the same tap ends in the gym, with her number', async () => {
    for (const how of ['this read', 'another reader']) {
      forgetGymFirst();
      Object.assign(srv, { joins: [], checks: [], claims: [], dead: false, looks: 0, plusAsks: 0 });
      useGymShop.setState({ link: null });
      signedInAs('u1');
      await reopened();
      srv.dead = true;
      if (how === 'this read') srv.membership = removed;
      else useGymShop.setState({ link: null });
      await join(NUMBER, {}, 'welcome');
      expect(srv.looks).toBe(1);
      expect(useAccount.getState().account).toBeNull();
      // The account's Plus record is checked at once, as after a sign-out (R-1132).
      await vi.waitFor(() => expect(srv.plusAsks).toBe(1));
      expect(useGymFirst.getState()).toMatchObject({ step: 'waiting', number: NUMBER, triedNumber: NUMBER, error: null });
      await whatsAppAnswers();
      expect(srv.joins).toHaveLength(2);
      expect(useGymShop.getState().link).toMatchObject({ memberKey: 'k-IRONPA' });
      expect(useGymFirst.getState().error).toBeNull();
    }
  });
  it('negative: only the gym is gone: her account stays signed in, and the join goes on', async () => {
    await reopened();
    srv.membership = removed;
    await join(NUMBER, {}, 'welcome');
    expect(srv.looks).toBe(1);
    expect(useAccount.getState().account).toMatchObject({ userId: 'u1' });
    expect(srv.plusAsks).toBe(0);
    await whatsAppAnswers();
    expect(srv.joins).toHaveLength(2);
  });
  it('negative: she goes Back while her account is looked up: no WhatsApp; until then the join is kept on the phone', async () => {
    await reopened();
    Object.assign(srv, {
      membership: removed,
      duringLook: async () => {
        expect(savedJoin()).toMatchObject({ joined: false });
        clearJoined();
      },
    });
    await join(NUMBER, {}, 'welcome');
    expect(srv.looks).toBe(1);
    expect(srv.checks).toEqual([]);
    expect(useGymFirst.getState().held).toBeNull();
  });
  it('"Delete my account" waits for a look that runs, so the look never starts the copy again in the middle of it', async () => {
    let end = (): void => undefined;
    srv.duringLook = () => new Promise<void>((r) => (end = r));
    const look = lookForDeadAccount();
    await vi.waitFor(() => expect(srv.looks).toBe(1));
    const deleting = useAccount.getState().deleteAccount();
    await new Promise((r) => setTimeout(r, 20));
    expect(srv.deletes).toBe(0);
    end();
    await look;
    await deleting;
    expect(srv.deletes).toBe(1);
  });
  it('negative: offline, too slow, an error, an old server and an odd answer never let the gym go', async () => {
    for (const membership of [
      { ok: false, error: { kind: 'offline' }, unreached: true },
      { ok: false, error: { kind: 'timeout' } },
      { ok: false, error: { kind: 'other' } },
      { ok: false, missing: true },
      { ok: true, data: { ok: false, problem: 'NO_PHONE' } },
      null,
    ]) {
      forgetGymFirst();
      Object.assign(srv, { joins: [], checks: [], membership: { ok: false, error: { kind: 'offline' } } });
      useGymShop.setState({ link: null });
      await reopened();
      srv.membership = membership;
      await join(NUMBER, {}, 'welcome');
      expect(srv.letGo).toEqual([]);
      expect(useGymShop.getState().link).toMatchObject({ memberKey: 'k-IRONPA' });
      expect(useGymFirst.getState()).toMatchObject({ step: 'waiting', held: { joined: true } });
      expect(savedJoin()).toMatchObject({ joined: true });
    }
  });
  it('negative: she went Back while it was read: nothing goes on', async () => {
    await reopened();
    Object.assign(srv, { membership: removed, duringMembership: clearJoined });
    await join(NUMBER, {}, 'welcome');
    expect(srv.letGo).toEqual([]);
    expect(srv.checks).toEqual([]);
    expect(useGymFirst.getState().held).toBeNull();
  });
  it('removed after that read, or while the form of /verify-gym is open: the card says so, never "try again"', async () => {
    oldGym();
    openVerify('Old Gym', 'Asha', 'AAAAAA');
    keepLooseProof('p2', NUMBER);
    setVerifyNumber(NUMBER);
    srv.claim = { ok: false, problem: 'GONE' };
    await startVerify();
    expect(useGymFirst.getState()).toMatchObject({ step: 'notOnList', comeBack: 'gone', goneKey: 'k-old', error: null, proof: null });
    // The gym stays until she taps "Join again" or "Skip for now".
    expect(srv.letGo).toEqual([]);
  });
  it('the link gets no answer, and the membership says that the join is gone: the same card', async () => {
    oldGym();
    openVerify('Old Gym', 'Asha', 'AAAAAA');
    keepLooseProof('p2', NUMBER);
    setVerifyNumber(NUMBER);
    Object.assign(srv, { claim: { ok: false, problem: 'OFFLINE' }, membership: removed });
    await startVerify();
    expect(useGymFirst.getState()).toMatchObject({ step: 'notOnList', comeBack: 'gone', goneKey: 'k-old' });
  });
  it('another reader lets the gym go during the sign-in step: the card says so; negative: not when she left that join meanwhile', async () => {
    const signIn = useAccount.getState().signIn;
    for (const left of [false, true]) {
      forgetGymFirst();
      useGymShop.setState({ link: null });
      signedInAs(null);
      useAccount.setState({
        configured: true,
        signIn: async () => {
          useGymShop.setState({ link: null });
          if (left) clearJoined();
          return { kind: 'cancelled' };
        },
      });
      keepLooseProof('p1', NUMBER);
      await join(NUMBER, {}, 'welcome');
      expect(useGymFirst.getState()).toMatchObject(left ? { step: 'form', comeBack: null } : { step: 'notOnList', comeBack: 'gone' });
    }
    useAccount.setState({ configured: false, signIn });
  });
  it('negative: no answer at all, and any other error, keep "Please try again" on the form', async () => {
    for (const problem of ['OFFLINE', 'OTHER', 'BAD_PROOF']) {
      forgetGymFirst();
      oldGym();
      openVerify('Old Gym', 'Asha', 'AAAAAA');
      keepLooseProof('p2', NUMBER);
      setVerifyNumber(NUMBER);
      srv.claim = { ok: false, problem };
      await startVerify();
      expect(useGymFirst.getState()).toMatchObject({ step: 'form', comeBack: null });
      expect(useGymFirst.getState().error).not.toBeNull();
    }
  });
});

describe('B2: a switch and /verify-gym use the kept proof too', () => {
  it('a switch to another gym: her number is in the box, and no second WhatsApp', async () => {
    oldGym();
    keepLooseProof('p1', ME);
    holdSwitch(JOIN);
    // Nobody types: what the page fills in is what the tap sends.
    expect(useGymFirst.getState()).toMatchObject({ step: 'form', number: ME, triedNumber: '' });
    await startVerify();
    expect(srv.checks).toEqual([]);
    expect(srv.joins).toEqual([{ code: 'IRONPA', name: 'Asha Rao' }]);
    expect(srv.claims).toEqual(['p1']);
    expect(useGymFirst.getState().step).toBe('found');
  });
  it('a switch, not on the new gym\'s list, added later: one join, and she ends in the new gym', async () => {
    oldGym();
    srv.claim = { ok: false, problem: 'NOT_ON_ROSTER' };
    keepLooseProof('p1', ME);
    holdSwitch(JOIN);
    await startVerify();
    expect(useGymFirst.getState()).toMatchObject({ step: 'notOnList', notOnList: { ok: true, onList: false } });
    expect(useGymShop.getState().link?.joinCode).toBe('IRONPA');

    // She asks the desk of the NEW gym; until it answers, the card waits.
    await askDesk();
    expect(srv.desk).toEqual(['list k-IRONPA p1', 'ask k-IRONPA']);
    expect(useGymFirst.getState()).toMatchObject({ comeBack: 'asked', requestSent: true });
    await readComeBack();
    expect(useGymFirst.getState()).toMatchObject({ step: 'notOnList', comeBack: 'deskWait', notYet: true });

    // The desk added her: "Refresh" ends the switch.
    srv.deskSays = 'in';
    await readComeBack();
    expect(srv.desk.filter((x) => x === 'read k-IRONPA')).toHaveLength(2);
    expect(useGymFirst.getState()).toMatchObject({ step: 'found', joined: { code: 'IRONPA', gymName: 'Iron Paradise' } });
    expect(useGymShop.getState().link).toMatchObject({ gymId: 'gym-IRONPA', memberKey: 'k-IRONPA' });
    expect(srv.joins).toEqual([{ code: 'IRONPA', name: 'Asha Rao' }]);
    expect(srv.checks).toEqual([]);
  });
  it('a switch with another number: WhatsApp, and she stays in the old gym until then', async () => {
    oldGym();
    keepLooseProof('p1', ME);
    holdSwitch(JOIN);
    setVerifyNumber('9000000001');
    await startVerify();
    expect(srv.checks).toEqual(['9000000001']);
    expect(srv.joins).toEqual([]);
    expect(useGymShop.getState().link?.joinCode).toBe('AAAAAA');
  });
  it('a switch with no kept number, an old one, or the number of another account: the box is empty', () => {
    oldGym();
    holdSwitch(JOIN);
    expect(useGymFirst.getState().number).toBe('');
    keepLooseProof('p1', ME);
    later(16 * MIN);
    holdSwitch(JOIN);
    expect(useGymFirst.getState().number).toBe('');
    keepLooseProof('p2', ME);
    signedInAs('u2');
    holdSwitch(JOIN);
    expect(useGymFirst.getState().number).toBe('');
  });
  it('the switch that she leaves takes the number out of the box, and the proof waits for her next join', () => {
    oldGym();
    keepLooseProof('p1', ME);
    holdSwitch(JOIN);
    expect(useGymFirst.getState().number).toBe(ME);
    dropHeldJoin();
    expect(useGymFirst.getState()).toMatchObject({ held: null, number: '', triedNumber: '' });
    expect(keptProof('IRONPA')).toMatchObject({ mobile: ME });
  });
  it('/verify-gym opens with an empty box, also with a kept number: she came to verify another one', () => {
    oldGym();
    keepLooseProof('p1', ME);
    openVerify('Old Gym', 'Asha', 'AAAAAA');
    expect(useGymFirst.getState().number).toBe('');
  });
  it('/verify-gym: no answer about the number keeps the proof for the next tap', async () => {
    oldGym();
    openVerify('Old Gym', 'Asha', 'AAAAAA');
    keepLooseProof('p-slow', ME);
    srv.taken = 'no-answer';
    setVerifyNumber(ME);
    await startVerify();
    expect(srv.claims).toEqual([]);
    srv.taken = 'free';
    await startVerify();
    expect(srv.checks).toEqual([]);
    expect(srv.claims).toEqual(['p-slow']);
  });
  it('the same, but another account signs in before the next tap: the proof is not used', async () => {
    oldGym();
    openVerify('Old Gym', 'Asha', 'AAAAAA');
    keepLooseProof('p-slow-2', ME);
    srv.taken = 'no-answer';
    setVerifyNumber(ME);
    await startVerify();
    srv.taken = 'free';
    expect(keptProof('AAAAAA')).toMatchObject({ mobile: ME });
    signedInAs('u2');
    expect(keptProof('AAAAAA')).toBeNull();
    await startVerify();
    expect(srv.checks).toEqual([ME]);
    expect(srv.claims).toEqual([]);
  });
});

describe('QA builds only: the made-up "no gym found" (qa-plan?find=none) keeps a made-up proof', () => {
  const LINK = 'mettleup://qa-plan?find=none';
  /** The real stand-in of findGymApi: this file's mock turns off only qaFindAnswer, for the joins. */
  const search = (link: string): boolean => {
    const read = applyQaFindLink(link);
    noteQaProof(ME);
    return read;
  };
  afterEach(() => {
    setQaJoinProofBuild(true);
    setQaFind({ find: 'off' });
    setQaJoinProofBuild(false);
    setQaPlanBuild(false);
  });
  it('the join is real, with no WhatsApp and no claim, and then "not on the list" is made up, also with the answer off', async () => {
    setQaJoinProofBuild(true);
    expect(search(LINK)).toBe(true);
    expect(keptProof('IRONPA')).toMatchObject({ mobile: ME });
    expect(applyQaFindLink('mettleup://qa-plan?find=off')).toBe(true);
    srv.taken = 'no-answer'; // The real number check has no answer for a made-up proof: it is not asked.
    await join(ME);
    expect(srv.checks).toEqual([]);
    expect(srv.joins).toEqual([{ code: 'IRONPA', name: 'Asha Rao' }]);
    expect(srv.claims).toEqual([]);
    expect(useGymFirst.getState()).toMatchObject({ step: 'notOnList', qa: true, proof: null, notOnList: { ok: true, joinOpen: true } });
    expect(becomeButton({ buttons: { become: true } as never, proofAtMs: useGymFirst.getState().proofAt, nowMs: Date.now(), sent: false })).toBe('become');
    expect(looseProof()).toBeNull();
  });
  it('a refused join shows its own words, and the next tap joins', async () => {
    setQaJoinProofBuild(true);
    search(LINK);
    srv.joinWords = 'The gym is closed.';
    await join(ME);
    expect(useGymFirst.getState()).toMatchObject({ step: 'form', error: 'The gym is closed.' });
    srv.joinWords = null;
    await join(ME);
    expect(srv.checks).toEqual([]);
    expect(useGymFirst.getState()).toMatchObject({ step: 'notOnList' });
  });
  it('a made-up "found" after it ends the kept number, as a real one does', () => {
    setQaJoinProofBuild(true);
    search(LINK);
    search('mettleup://qa-plan?find=found&findGym=QA&findCode=IRONPA');
    expect(looseProof()).toBeNull();
  });
  it('NEGATIVE, a store build: the link does nothing, nothing is kept, and the join asks for WhatsApp', async () => {
    expect(search(LINK)).toBe(false);
    // Also with an answer that was set some other way.
    setQaFind({ find: 'none' });
    noteQaProof(ME);
    expect(looseProof()).toBeNull();
    await join(ME);
    expect(srv.checks).toEqual([ME]);
    expect(srv.joins).toEqual([]);
  });
  it('NEGATIVE, a store build: the made-up proof has no meaning there: the number check and the gym answer for real', async () => {
    // The number check runs once for each proof, and a case above used the made-up one: another proof comes between.
    keepLooseProof('p1', ME);
    await join(ME);
    forgetGymFirst();
    useGymShop.setState({ link: null });
    Object.assign(srv, { joins: [], claims: [] });
    keepLooseProof(QA_PROOF, ME);
    srv.taken = 'taken';
    await join(ME);
    expect(useGymFirst.getState().step).toBe('taken');
    expect(srv.joins).toEqual([]);
    forgetGymFirst();
    srv.taken = 'free';
    keepLooseProof(QA_PROOF, ME);
    await join(ME);
    expect(srv.claims).toEqual([QA_PROOF]);
    expect(useGymFirst.getState().qa).toBe(false);
  });
  it('Find my gym keeps it when the made-up answer is used (source check: the page draws with React Native)', () => {
    const page = readFileSync(resolve(__dirname, '../../src/app/find-gym.tsx'), 'utf8').replace(/\r\n/g, '\n');
    expect(page).toMatch(/const stand = qaFindAnswer\(\);\s*if \(stand\) \{\s*setQa\(true\);\s*noteQaProof\(mobile\);/);
  });
});

describe('B2 (S09): welcome back with no gym code', () => {
  const BACK = { gymName: 'Iron Paradise', first: 'Asha', last: 'Rao', choice: JOIN.choice };
  /** Verifies on the welcome-back form; the poll finds the message at its next look. */
  async function verifyBack(): Promise<void> {
    setVerifyNumber(ME);
    await startBackFind(BACK);
    await vi.advanceTimersByTimeAsync(3000);
    for (let i = 0; i < 20; i++) await Promise.resolve();
  }
  it('no gym has the number: the proof is kept, so a scan needs no second WhatsApp', async () => {
    await verifyBack();
    await vi.waitFor(() => expect(useGymFirst.getState().backFind?.route?.kind).toBe('none'));
    expect(looseProof()).toMatchObject({ proof: 'wa-chk-1', mobile: ME });
    // The welcome is left; the proof stays.
    dropBackFind();
    await join(ME);
    expect(srv.checks).toEqual([ME]);
    expect(srv.claims).toEqual(['wa-chk-1']);
  });
  it('one gym found under another first name: "Join" takes the two names of the join page as they stand', async () => {
    const backFind = { ...BACK, route: { kind: 'verified' as const, gym: GYM } };
    useGymFirst.setState({ number: ME, triedNumber: ME, backFind, qa: true });
    expect(await joinBackFound({ first: 'Asha Rani', last: 'D Souza' }, JOIN.choice)).toBeNull();
    expect(srv.joins).toEqual([{ code: 'IRONPA', name: 'Asha Rani D Souza' }]);
    useGymFirst.setState({ qa: false });
  });
  it.each([['the number check', 'no-answer', null], ['the gym search', 'free', 'OFFLINE'], ['a slow gym search', 'free', 'SLOW']] as const)('M1: %s gives no answer: the next tap searches with the same proof, with no second WhatsApp', async (_name, taken, fail) => {
    srv.taken = taken;
    srv.searchFail = fail;
    await verifyBack();
    await vi.waitFor(() => expect([useGymFirst.getState().step, !!useGymFirst.getState().error]).toEqual(['form', true]));
    expect(looseProof()).toMatchObject({ proof: 'wa-chk-1', mobile: ME });
    expect(joinAsksWhatsApp(null, ME)).toBe(false);
    srv.taken = 'free';
    srv.searchFail = null;
    srv.search = [GYM];
    await startBackFind(BACK);
    expect(srv.checks).toEqual([ME]);
    expect(srv.joins).toEqual([{ code: 'IRONPA', name: 'Asha Rao' }]);
    expect(srv.claims).toEqual(['wa-chk-1']);
    expect(looseProof()).toBeNull();
  });
  it('M1, negative: a refused proof, or another number, needs a new WhatsApp', async () => {
    srv.searchFail = 'BAD_PROOF';
    await verifyBack();
    await vi.waitFor(() => expect(!!useGymFirst.getState().error).toBe(true));
    expect(looseProof()).toBeNull();
    keepLooseProof('p-old', ME);
    setVerifyNumber('9876500000');
    await startBackFind(BACK);
    expect(srv.checks).toEqual([ME, '9876500000']);
  });
  it('the number signs in another account: nothing is kept', async () => {
    srv.taken = 'taken';
    await verifyBack();
    await vi.waitFor(() => expect(useGymFirst.getState().backFind?.route?.kind).toBe('taken'));
    expect(looseProof()).toBeNull();
  });
});

describe('B2, B3: the join page is drawn again when the 15 minutes end', () => {
  it('a kept, a found and a taken proof end 15 minutes after the phone got them; with none there is no end', async () => {
    expect(keptProofEnds('IRONPA')).toBeNull();
    const made = Date.now();
    keepLooseProof('p1', ME);
    later(4 * MIN);
    expect(keptProofEnds('IRONPA')).toBe(made + 15 * MIN);
    srv.joinWords = 'You are offline. Try again when you have internet.';
    await join(ME);
    expect(keptProofEnds('IRONPA')).toBe(made + 15 * MIN);
    later(11 * MIN);
    expect(keptProofEnds('IRONPA')).toBeNull();
    const found = Date.now();
    rememberFound('p-found', GYM, ME);
    later(1 * MIN);
    expect(keptProofEnds('ironpa')).toBe(found + 15 * MIN);
    expect(keptProofEnds('OTHER1')).toBeNull();
    later(14 * MIN);
    expect(keptProofEnds('IRONPA')).toBeNull();
  });
});

describe('B2, B3: the join page (source checks: it draws with React Native)', () => {
  const src = (p: string): string => readFileSync(resolve(__dirname, '../../src', p), 'utf8');
  const page = src('shop/InviteScreen.tsx');
  const quiet = src('onboarding/components/JoinQuiet.tsx');
  it('a found gym: the "Verified" look stays while its proof lives, also after the join took it, with its own number', () => {
    expect(page).toContain("const provenMobile = vFace.verified ? vFace.phone : kept?.found ? kept.mobile : '';");
    expect(page).toContain("const quietVerified = fromFind && standing === 'fresh' && provenMobile !== '';");
    expect(page).toContain('verified={{ shown: shownNumber(provenMobile), mobile: provenMobile, onJoin: joinVerified }}');
  });
  it('its button starts the one engine for that number, as the app\'s own join', () => {
    const tap = page.slice(page.indexOf('const joinVerified = async'), page.indexOf('// R-721 item 19'));
    expect(tap.indexOf('setVerifyNumber(provenMobile);')).toBeGreaterThan(tap.indexOf('[under18Stop]'));
    expect(tap).toContain('[under18Stop]');
    expect(tap.indexOf('await startJoinVerify(')).toBeGreaterThan(tap.indexOf('setVerifyNumber(provenMobile);'));
    expect(tap).toMatch(/startJoinVerify\(\{[^}]*\}, 'app'\);/);
    expect(quiet).toContain('await verified.onJoin({ first: first.trim(), last: last.trim() }, choice)');
  });
  it('a refused join is never silent: the verified look shows the words of the engine too', () => {
    expect(quiet).toContain('const shownError = error ?? storeError;');
  });
  it('the proof ends while the page is open: the box holds the verified number, and the join asks WhatsApp for it', async () => {
    // The verified look draws no number box, but the page puts the number in it when it opens.
    expect(quiet).toMatch(/verified\?: \{ shown: string; mobile\?: string; onJoin: /);
    expect(quiet).toContain('keptNumberFill(useGymFirst.getState().number, verified?.mobile ?? keptMobile)');
    rememberFound('p-found', GYM, ME);
    const fill = keptNumberFill(useGymFirst.getState().number, keptProof('IRONPA')?.mobile ?? null);
    if (fill) setVerifyNumber(fill);
    later(16 * MIN);
    expect(keptProof('IRONPA')).toBeNull();
    expect(useGymFirst.getState().number).toBe(ME);
    // The button names WhatsApp again: the line and "Join <gym>" need a live proof.
    expect(keptNumberTyped(useGymFirst.getState().number, null)).toBe(false);
    await startJoinVerify(JOIN, 'app');
    expect(srv.checks).toEqual([ME]);
    expect(srv.joins).toEqual([]);
  });
  it('the page is drawn again when the proof ends', () => {
    expect(page).toContain('const proofEnds = code ? keptProofEnds(code) : null;');
    expect(page).toMatch(/if \(proofEnds == null\) return;\s*const t = setTimeout\([\s\S]{0,120}clearTimeout\(t\);\s*\}, \[proofEnds\]\);/);
  });
  it('the app\'s own join only: the empty box is filled one time, the line shows under it, and the button says "Join <gym>"', () => {
    expect(quiet).toContain("const keptMobile = host === 'app' && !verified && code ? (keptProof(code)?.mobile ?? null) : null;");
    expect(quiet).toMatch(/const fill = keptNumberFill\(useGymFirst\.getState\(\)\.number, verified\?\.mobile \?\? keptMobile\);\s*if \(fill\) setVerifyNumber\(fill\);[\s\S]{0,200}\}, \[\]\);/);
    expect(quiet).toMatch(/\{noWhatsApp \? \(\s*<Text style=\{small\} testID="join-quiet-proof-kept">\s*\{W\.proofKept\}/);
    expect(quiet.indexOf('testID="join-quiet-proof-kept"')).toBeGreaterThan(quiet.indexOf('testID="join-quiet-phone"'));
    expect(quiet.indexOf('testID="join-quiet-proof-kept"')).toBeLessThan(quiet.indexOf('testID="join-quiet-caption"'));
    expect(quiet).toContain('noWhatsApp ? W.title(gym.gymName)');
  });
});

describe('B3: a gym that "Find my gym" found goes through the same engine', () => {
  it('one tap joins and links, one time; MettleUp Plus opens with the end date that the search showed', async () => {
    keepLooseProof('p-old', '9000000001');
    rememberFound('p-found', GYM, ME);
    expect(looseProof()).toBeNull();
    expect(foundForJoin()).toEqual({ joinCode: 'IRONPA', mobile: ME });
    await join(ME);
    expect(srv.checks).toEqual([]);
    expect(srv.claims).toEqual(['p-found']);
    expect(srv.found).toEqual([{ memberId: 'm-IRONPA', gymName: 'Iron Paradise', endsOn: '2027-03-31' }]);
    expect(useGymFirst.getState().step).toBe('found');
    // The listener of the gym link (planSync) and the "already in" page find nothing left to claim.
    await claimIfJoined(useGymShop.getState().link);
    expect(srv.claims).toEqual(['p-found']);
  });
  it('a day pass has no end date, as today', async () => {
    rememberFound('p-found', { ...GYM, pass: true }, ME);
    await join(ME);
    expect(srv.found).toEqual([{ memberId: 'm-IRONPA', gymName: 'Iron Paradise', endsOn: null }]);
  });
  it('the proof of a found gym is not used for another code', async () => {
    rememberFound('p-found', GYM, ME);
    await join(ME, { code: 'OTHER1' });
    expect(srv.checks).toEqual([ME]);
    expect(proofWaiting()).toBe(true);
  });
  it('she tapped "Join", went Back and scans the QR of that gym: its number is ready, and no second WhatsApp', async () => {
    rememberFound('p-found', GYM, ME);
    const made = Date.now();
    later(5 * MIN);
    expect(keptProof('ironpa')).toEqual({ mobile: ME, at: made, found: null });
    // The page of another gym never gets it.
    expect(keptProof('OTHER1')).toBeNull();
    await join(ME);
    expect(srv.checks).toEqual([]);
    expect(srv.claims).toEqual(['p-found']);
    expect(useGymFirst.getState().step).toBe('found');
  });
  it('the same after 16 minutes, with no number, or with another account: the box stays empty', () => {
    rememberFound('p-found', GYM, ME);
    later(16 * MIN);
    expect(keptProof('IRONPA')).toBeNull();
    rememberFound('p-found', GYM);
    expect(keptProof('IRONPA')).toBeNull();
    rememberFound('p-found', GYM, ME);
    signedInAs('u2');
    expect(keptProof('IRONPA')).toBeNull();
  });
  it('a later search with another number that no gym has: the found gym keeps its own number, another gym gets the later one', () => {
    rememberFound('p-found', GYM, ME);
    keepLooseProof('p1', '9000000001');
    expect(keptProof('IRONPA')).toMatchObject({ mobile: ME });
    expect(keptProof('OTHER1')).toMatchObject({ mobile: '9000000001' });
  });
  it('the gym refuses the link: the newest cards, never silence, and no end date is noted', async () => {
    srv.claim = { ok: false, problem: 'NOT_ON_ROSTER' };
    rememberFound('p-found', GYM, ME);
    await join(ME);
    expect(useGymFirst.getState()).toMatchObject({ step: 'notOnList', proof: 'p-found' });
    expect(srv.found).toEqual([]);
  });
  it('a refused or offline join keeps the "Verified" look and the proof', async () => {
    rememberFound('p-found', GYM, ME);
    srv.joinWords = 'You are offline. Try again when you have internet.';
    await join(ME);
    expect(keptProof('IRONPA')).toMatchObject({ mobile: ME, found: GYM });
    srv.joinWords = null;
    await join(ME);
    expect(srv.checks).toEqual([]);
    expect(srv.claims).toEqual(['p-found']);
    expect(srv.found).toHaveLength(1);
  });
  it('she verifies another number for that gym: only the new number is claimed, and the old end date is not noted', async () => {
    rememberFound('p-found', GYM, ME);
    await join('9000000001');
    expect(srv.checks).toEqual(['9000000001']);
    await vi.advanceTimersByTimeAsync(3000);
    await vi.waitFor(() => expect(useGymFirst.getState().step).toBe('found'));
    await claimIfJoined(useGymShop.getState().link);
    expect(srv.claims).toEqual(['wa-chk-1']);
    expect(srv.found).toEqual([]);
  });
});

describe('verify-tap-answers: joinAsksWhatsApp says before the tap what the tap will do', () => {
  /** The reader first, then the join for real: they must agree, and the reader takes nothing. */
  async function agrees(asks: boolean, number: string, code = 'IRONPA'): Promise<void> {
    expect(joinAsksWhatsApp(code, number)).toBe(asks);
    expect(joinAsksWhatsApp(code, number)).toBe(asks);
    await join(number, { code });
    expect(srv.checks.length).toBe(asks ? 1 : 0);
  }

  it('a number that no gym had, verified a moment ago: no WhatsApp, for any gym', async () => {
    keepLooseProof('p-1', ME);
    await agrees(false, ME, 'OTHERG');
  });
  it('the number of the gym that "Find my gym" found: no WhatsApp for that gym', async () => {
    rememberFound('p-1', GYM, ME);
    await agrees(false, ME);
  });
  it('negative: that number, but another gym: WhatsApp', async () => {
    rememberFound('p-1', GYM, ME);
    await agrees(true, ME, 'OTHERG');
  });
  it('negative: another number: WhatsApp', async () => {
    keepLooseProof('p-1', ME);
    await agrees(true, '9123456789');
  });
  it('negative: the proof is 16 minutes old: WhatsApp', async () => {
    keepLooseProof('p-1', ME);
    later(16 * MIN);
    await agrees(true, ME);
  });
  it('a refused join keeps its proof: the next tap needs no WhatsApp, on the welcome too', async () => {
    keepLooseProof('p-1', ME);
    srv.joinWords = 'The gym is closed.';
    await join(ME, {}, 'welcome');
    expect(useGymFirst.getState()).toMatchObject({ step: 'form', error: 'The gym is closed.' });
    expect(joinAsksWhatsApp('IRONPA', ME)).toBe(false);
    expect(joinAsksWhatsApp('OTHERG', ME)).toBe(true);
    expect(joinAsksWhatsApp(null, ME)).toBe(false);
  });
  it('a number that is not complete yet: the button keeps its usual words', () => {
    keepLooseProof('p-1', ME);
    expect(joinAsksWhatsApp('IRONPA', '98765')).toBe(true);
  });
});

describe('R-1140: the gym did not answer the link', () => {
  const NUMBER = '9876500102';
  const NONE = { ok: true, data: { ok: false, problem: 'NO_PHONE' } };
  const THERE = { ok: true, data: { ok: true } };
  const KEPT = { step: 'form', error: GYM_FIRST_WORDS.keepTrying };
  const REFUSED = { step: 'form', error: GYM_FIRST_WORDS.verifyError };
  const owed = (person: string | null = 'u1') => ({ route: 'proof', memberId: 'm-IRONPA', gymId: 'gym-IRONPA', person });
  /** She joined, and the link got this answer. */
  const lost = async (problem = 'OFFLINE', host: VerifyHost = 'app', membership: unknown = NONE): Promise<void> => {
    Object.assign(srv, { claim: { ok: false, problem }, membership });
    keepLooseProof('p1', NUMBER);
    await join(NUMBER, {}, host);
    srv.order.length = 0;
  };

  it('the line shows; her tap needs no WhatsApp, reads the membership first, and links her', async () => {
    await lost();
    expect(useGymFirst.getState()).toMatchObject(KEPT);
    srv.claim = { ok: true };
    await join(NUMBER);
    expect(srv.checks).toEqual([]);
    expect(srv.order).toEqual(['read', 'claim']);
    expect(srv.joins).toHaveLength(1);
    expect(useGymFirst.getState().step).toBe('found');
    // The owed link is over: the sender does nothing more.
    expect(await sendGymLink(owed())).toBe('drop');
    expect(srv.claims).toEqual(['p1', 'p1']);
  });

  it('/verify-gym: the same line, and the same tap', async () => {
    oldGym();
    openVerify('Old Gym', 'Asha', 'AAAAAA');
    keepLooseProof('p1', NUMBER);
    setVerifyNumber(NUMBER);
    Object.assign(srv, { claim: { ok: false, problem: 'OFFLINE' }, membership: NONE });
    await startVerify();
    expect(useGymFirst.getState()).toMatchObject(KEPT);
    srv.claim = { ok: true };
    await startVerify();
    expect(srv.checks).toEqual([]);
    expect(useGymFirst.getState().step).toBe('found');
  });

  it('the first try also signed her in: the kept proof stays hers', async () => {
    const signIn = useAccount.getState().signIn;
    signedInAs(null);
    useAccount.setState({ configured: true, signIn: async () => (signedInAs('u1'), { kind: 'signed-in' }) as never });
    try {
      await lost();
      expect(useGymFirst.getState()).toMatchObject(KEPT);
      srv.claim = { ok: true };
      await join(NUMBER);
      expect(srv.checks).toEqual([]);
      expect(useGymFirst.getState().step).toBe('found');
    } finally {
      useAccount.setState({ configured: false, signIn });
    }
  });

  it('the sign-in lands after its 20 seconds: a tap still needs no WhatsApp, and the repeats go on', async () => {
    const signIn = useAccount.getState().signIn;
    const wait = globalThis.setTimeout;
    for (const how of ['tap', 'sender']) {
      forgetGymFirst();
      useGymShop.setState({ link: null });
      signedInAs(null);
      let land = (): void => undefined;
      useAccount.setState({ configured: true, signIn: () => new Promise((r) => (land = () => (signedInAs('u1'), r({ kind: 'signed-in' } as never)))) });
      // The 20 seconds pass at once.
      vi.stubGlobal('setTimeout', (f: () => void, ms: number) => wait(f, ms === 20_000 ? 0 : ms));
      try {
        await lost();
        expect(useGymFirst.getState()).toMatchObject(KEPT);
        land();
        await new Promise((r) => wait(r, 5));
        srv.claim = { ok: true };
        if (how === 'tap') await join(NUMBER);
        else expect(await sendGymLink(owed(null))).toBe('sent');
        expect(srv.checks).toEqual([]);
        await vi.waitFor(() => expect(useGymFirst.getState().step).toBe('found'));
      } finally {
        vi.unstubAllGlobals();
        useAccount.setState({ configured: false, signIn });
      }
    }
  });

  it('the membership is there at her tap (the first answer was lost): found, with one claim only', async () => {
    await lost();
    srv.membership = THERE;
    await join(NUMBER);
    expect(srv.claims).toEqual(['p1']);
    expect(useGymFirst.getState().step).toBe('found');
  });

  it('the proof is used up and the membership is there: found', async () => {
    await lost('BAD_PROOF', 'app', THERE);
    expect(useGymFirst.getState().step).toBe('found');
  });

  it('the proof is used up and she is not linked: "try again", and the next tap opens WhatsApp', async () => {
    await lost('BAD_PROOF');
    expect(useGymFirst.getState()).toMatchObject(REFUSED);
    expect(await sendGymLink(owed())).toBe('drop');
    await join(NUMBER);
    expect(srv.checks).toEqual([NUMBER]);
  });

  it('an error of the gym is tried again; an unknown refusal and another name are not', async () => {
    await lost('OTHER');
    expect(useGymFirst.getState()).toMatchObject(KEPT);
    for (const problem of ['UNKNOWN', 'NAME_MISMATCH']) {
      forgetGymFirst();
      useGymShop.setState({ link: null });
      await lost(problem);
      expect(useGymFirst.getState()).toMatchObject(REFUSED);
      srv.claims.length = 0;
      expect(await sendGymLink(owed())).toBe('drop');
      expect(srv.claims).toEqual([]);
    }
  });

  it('the desk added her a moment ago, and that second claim gets no answer: owed too', async () => {
    srv.claim = { ok: false, problem: 'NOT_ON_ROSTER' };
    srv.notOnList = { ok: false, problem: 'CLAIMABLE' };
    srv.duringClaim = () => void (srv.claim = { ok: false, problem: 'OTHER' });
    keepLooseProof('p1', NUMBER);
    await join(NUMBER);
    expect(srv.claims).toEqual(['p1', 'p1']);
    expect(useGymFirst.getState()).toMatchObject(KEPT);
  });

  it('one number is owed, then she verifies another one that is refused: the first one is not tried any more', async () => {
    await lost();
    keepLooseProof('p2', '9876500103');
    srv.claim = { ok: false, problem: 'NAME_MISMATCH' };
    await join('9876500103');
    expect(useGymFirst.getState()).toMatchObject(REFUSED);
    srv.claims.length = 0;
    expect(await sendGymLink(owed())).toBe('drop');
    expect(srv.claims).toEqual([]);
  });

  it('her tap and the sender at the same time: found one time, no card of the sender', async () => {
    await lost();
    srv.claim = { ok: true };
    let tap: Promise<void> | null = null;
    srv.duringClaim = async () => {
      srv.duringClaim = () => undefined;
      // The sender's claim landed; her tap reads the membership and is in.
      srv.membership = THERE;
      tap = join(NUMBER);
      await tap;
    };
    expect(await sendGymLink(owed())).toBe('drop');
    expect(tap).not.toBeNull();
    expect(srv.claims).toEqual(['p1', 'p1']);
    expect(srv.cards).toEqual([]);
    expect(useGymFirst.getState().step).toBe('found');
  });

  it('16 minutes later the proof is over: a tap opens WhatsApp', async () => {
    await lost();
    later(16 * MIN);
    await join(NUMBER);
    expect(srv.checks).toEqual([NUMBER]);
    expect(srv.claims).toEqual(['p1']);
  });

  it('16 minutes later, she did nothing: the line says "try again", and nothing is sent', async () => {
    await lost();
    later(16 * MIN);
    expect(await sendGymLink(owed())).toBe('drop');
    expect(useGymFirst.getState()).toMatchObject(REFUSED);
    expect(srv.claims).toEqual(['p1']);
  });

  it('the sender links her while the page is open: the app goes on by itself, with the card', async () => {
    await lost();
    srv.claim = { ok: true };
    expect(await sendGymLink(owed())).toBe('sent');
    await vi.waitFor(() => expect(useGymFirst.getState().step).toBe('found'));
    expect(srv.cards).toEqual(['Iron Paradise']);
  });

  it('the same on the welcome: the app opens (its card comes with the landing)', async () => {
    await lost('OFFLINE', 'welcome');
    srv.claim = { ok: true };
    expect(await sendGymLink(owed())).toBe('sent');
    await vi.waitFor(() => expect(useGymFirst.getState()).toMatchObject({ landVerified: 'Iron Paradise', joined: null }));
    expect(srv.cards).toEqual([]);
  });

  it('after "Verify later": the card one time, and no page closes', async () => {
    await lost();
    clearJoined();
    srv.claim = { ok: true };
    expect(await sendGymLink(owed())).toBe('sent');
    await vi.waitFor(() => expect(srv.cards).toEqual(['Iron Paradise']));
    expect(useGymFirst.getState()).toMatchObject({ step: 'form', error: null, joined: null });
    expect(await sendGymLink(owed())).toBe('drop');
    expect(srv.cards).toHaveLength(1);
  });

  it('a found gym: the later try notes the end date that the search showed', async () => {
    Object.assign(srv, { claim: { ok: false, problem: 'OFFLINE' }, membership: NONE });
    rememberFound('p-found', GYM, NUMBER);
    await join(NUMBER);
    clearJoined();
    srv.claim = { ok: true };
    expect(await sendGymLink(owed())).toBe('sent');
    expect(srv.found).toEqual([{ memberId: 'm-IRONPA', gymName: 'Iron Paradise', endsOn: '2027-03-31' }]);
  });

  it('a repeat hears "not on the list": the line changes, and her tap opens that page with no WhatsApp', async () => {
    await lost();
    srv.claim = { ok: false, problem: 'NOT_ON_ROSTER' };
    expect(await sendGymLink(owed())).toBe('drop');
    expect(useGymFirst.getState()).toMatchObject(REFUSED);
    await join(NUMBER);
    expect(srv.checks).toEqual([]);
    expect(useGymFirst.getState()).toMatchObject({ step: 'notOnList', proof: 'p1' });
  });

  it('she leaves the page while her tap reads the membership: that page gets nothing, and the link is still owed', async () => {
    await lost();
    Object.assign(srv, { membership: THERE, duringMembership: clearJoined });
    await join(NUMBER);
    expect(useGymFirst.getState()).toMatchObject({ step: 'form', error: null, joined: null });
    srv.duringMembership = () => undefined;
    expect(await sendGymLink(owed())).toBe('sent');
    await vi.waitFor(() => expect(srv.cards).toEqual(['Iron Paradise']));
  });

  it('she leaves the page while the first claim runs: still owed; negative: not when she signed out', async () => {
    for (const out of [false, true]) {
      forgetGymFirst();
      useGymShop.setState({ link: null });
      signedInAs('u1');
      srv.duringClaim = () => {
        clearJoined();
        if (out) signedInAs(null);
      };
      await lost();
      expect(useGymFirst.getState()).toMatchObject({ step: 'form', error: null, joined: null });
      srv.duringClaim = () => undefined;
      srv.claim = { ok: true };
      expect(await sendGymLink(owed())).toBe(out ? 'drop' : 'sent');
    }
  });

  it('she signs out during the first call: nothing is kept, also when no page of hers is open', async () => {
    for (const left of [false, true]) {
      forgetGymFirst();
      useGymShop.setState({ link: null });
      mem.clear();
      signedInAs(null);
      srv.duringClaim = () => {
        if (left) clearJoined();
        forgetFound();
      };
      await lost();
      expect(looseProof()).toBeNull();
      expect(keptProof('IRONPA')).toBeNull();
      expect(await sendGymLink(owed(null))).toBe('drop');
      expect(useGymFirst.getState().error).not.toBe(GYM_FIRST_WORDS.keepTrying);
      expect(srv.claims).toEqual(['p1']);
      srv.claims.length = 0;
    }
  });

  it('she signs out while the line shows: the promise goes; other words stay', async () => {
    await lost();
    forgetFound();
    expect(useGymFirst.getState()).toMatchObject({ step: 'form', error: null, number: '' });
    useGymFirst.setState({ error: GYM_FIRST_WORDS.verifyError });
    forgetFound();
    expect(useGymFirst.getState().error).toBe(GYM_FIRST_WORDS.verifyError);
  });

  describe('/verify-gym: she changes the number while the link is owed', () => {
    const OTHER = '9876500104';
    const changed = async (): Promise<void> => {
      oldGym();
      openVerify('Old Gym', 'Asha', 'AAAAAA');
      keepLooseProof('p1', NUMBER);
      setVerifyNumber(NUMBER);
      Object.assign(srv, { claim: { ok: false, problem: 'OFFLINE' }, membership: NONE });
      await startVerify();
      setVerifyNumber(OTHER);
      srv.order.length = 0;
    };
    const old = { route: 'proof', memberId: 'm-old', gymId: 'gym-old', person: 'u1' };

    it('a repeat linked her meanwhile: her tap reads the membership and opens no WhatsApp', async () => {
      await changed();
      srv.claim = { ok: true };
      expect(await sendGymLink(old)).toBe('sent');
      await vi.waitFor(() => expect(srv.cards).toEqual(['Old Gym']));
      Object.assign(srv, { membership: THERE });
      srv.order.length = 0;
      await startVerify();
      expect(srv.order[0]).toBe('read');
      expect(srv.checks).toEqual([]);
      expect(useGymFirst.getState().step).toBe('found');
    });

    it('not linked, or no answer: WhatsApp opens for the new number', async () => {
      for (const membership of [NONE, { ok: false, error: { kind: 'offline' } }]) {
        forgetGymFirst();
        srv.checks.length = 0;
        await changed();
        srv.membership = membership;
        await startVerify();
        expect(srv.order).toEqual(['read']);
        expect(srv.checks).toEqual([OTHER]);
      }
    });

    it('she leaves the page during that read: no WhatsApp', async () => {
      await changed();
      srv.duringMembership = clearJoined;
      await startVerify();
      expect(srv.checks).toEqual([]);
      expect(useGymFirst.getState().step).toBe('form');
    });

    it('nothing was owed: no read, as today', async () => {
      oldGym();
      openVerify('Old Gym', 'Asha', 'AAAAAA');
      setVerifyNumber(OTHER);
      await startVerify();
      expect(srv.order).toEqual([]);
      expect(srv.checks).toEqual([OTHER]);
    });
  });

  it('two joins in a row: the late answer of gym 1 leaves the link and the line of gym 2 alone', async () => {
    const TWO = '9876500103';
    srv.duringClaim = async () => {
      srv.duringClaim = () => undefined;
      clearJoined();
      useGymShop.setState({ link: null });
      keepLooseProof('p2', TWO);
      await join(TWO, { code: 'OTHER1' });
    };
    await lost();
    expect(srv.claims).toEqual(['p1', 'p2']);
    expect(useGymFirst.getState()).toMatchObject({ ...KEPT, held: { code: 'OTHER1' } });
    srv.claim = { ok: true };
    expect(await sendGymLink({ ...owed(), memberId: 'm-OTHER1', gymId: 'gym-OTHER1' })).toBe('sent');
    expect(srv.claims).toEqual(['p1', 'p2', 'p2']);
  });

  it('keepTryingShown: only a finished join with this line; the join page ends it when it closes', async () => {
    expect(keepTryingShown()).toBe(false);
    await lost();
    expect(keepTryingShown()).toBe(true);
    setVerifyNumber(NUMBER);
    expect(keepTryingShown()).toBe(false);
    forgetGymFirst();
    useGymShop.setState({ link: null });
    await lost('BAD_PROOF');
    expect(keepTryingShown()).toBe(false);
    // /verify-gym holds no join.
    forgetGymFirst();
    openVerify('Iron Paradise', 'Asha', 'IRONPA');
    useGymFirst.setState({ error: GYM_FIRST_WORDS.keepTrying });
    expect(keepTryingShown()).toBe(false);
    const page = readFileSync(resolve(__dirname, '../../src/shop/InviteScreen.tsx'), 'utf8').replace(/\r\n/g, '\n');
    expect(page).toMatch(/redrawn \}\)\) clearJoined\(\);\n(\s*\/\/[^\n]*\n)*\s*if \(mine && !redrawn && keepTryingShown\(\)\) clearJoined\(\);/);
  });

  /** What is kept is written a moment after the answer. */
  const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 10));
  const waiting = async (): Promise<string[]> => (await readOutbox()).map((x) => x.kind);

  it('a good connection (join, welcome, switch, /verify-gym): linked with one try, and no repeat is kept', async () => {
    const ways: Record<string, () => Promise<void>> = {
      join: () => join(NUMBER),
      welcome: () => join(NUMBER, {}, 'welcome'),
      switch: async () => {
        oldGym();
        holdSwitch(JOIN);
        await startVerify();
      },
      verify: async () => {
        oldGym();
        openVerify('Old Gym', 'Asha', 'AAAAAA');
        setVerifyNumber(NUMBER);
        await startVerify();
      },
    };
    for (const [way, run] of Object.entries(ways)) {
      forgetGymFirst();
      useGymShop.setState({ link: null });
      srv.claims.length = 0;
      srv.claim = { ok: true };
      keepLooseProof(`p-${way}`, NUMBER);
      await run();
      await settle();
      expect(srv.claims).toEqual([`p-${way}`]);
      // The app opens: the welcome lands on the Workout tab, each page of the app is "found".
      expect(useGymFirst.getState()).toMatchObject(way === 'welcome' ? { landVerified: 'Iron Paradise', joined: null } : { step: 'found' });
      expect(await waiting()).toEqual([]);
    }
    expect(srv.checks).toEqual([]);
    // Must differ: with no answer one repeat is kept.
    forgetGymFirst();
    useGymShop.setState({ link: null });
    await lost();
    await settle();
    expect(await waiting()).toEqual(['gym-link']);
  });

  it('a tap needs no second message: while the gym is asked again the page shows that it works, and one more tap does nothing', async () => {
    await lost();
    const seen: string[] = [];
    const look = (): void => {
      const s = useGymFirst.getState();
      // InviteScreen draws the verify step in place of the form with these two rules.
      const progress = inviteProgress({ heldHere: s.held?.code === 'IRONPA', step: s.step, switching: false, joined: s.held?.joined === true });
      seen.push(`${progress} ${verifyShows(s.step, s.start != null)}`);
    };
    srv.duringMembership = look;
    srv.duringClaim = async () => {
      look();
      await join(NUMBER);
      await startVerify();
    };
    srv.claim = { ok: true };
    expect(verifyShows(useGymFirst.getState().step, false)).toBe('form');
    await join(NUMBER);
    expect(seen).toEqual(['true checking', 'true checking']);
    expect(srv.order).toEqual(['read', 'claim']);
    expect(srv.checks).toEqual([]);
    expect(srv.opened).toEqual([]);
    expect(useGymFirst.getState().step).toBe('found');
  });

  it('she closes the page on an iPhone, and a repeat links her: the card one time, and her next scan shows "Check in now"', async () => {
    const page = readFileSync(resolve(__dirname, '../../src/shop/InviteScreen.tsx'), 'utf8').replace(/\r\n/g, '\n');
    const cut = (from: string, to: string): string => {
      const at = page.indexOf(from);
      const end = page.indexOf(to, at);
      expect(at).toBeGreaterThan(0);
      expect(end).toBeGreaterThan(at);
      return page.slice(at, end + to.length);
    };
    // What the page does when it closes, its own code: both effects, in their order.
    const parts: Record<string, unknown> = {
      useGymFirst,
      useGymTheme: { getState: () => ({ epoch: 1 }) },
      code: 'IRONPA',
      dropHeldJoin,
      joinedPageClosed,
      letGoIfGone,
      listCardLeft,
      clearJoined,
      keepTryingShown,
    };
    const run = (code: string): unknown => (new Function(...Object.keys(parts), code) as (...a: unknown[]) => unknown)(...Object.values(parts));
    await lost();
    const second = run(cut('const look = useGymTheme.getState().epoch;', 'keepTryingShown()) clearJoined();\n    };')) as () => void;
    run(cut("const s = useGymFirst.getState();\n      if (s.host === 'app' && s.held && !s.held.joined", 'joinedPageClosed();\n'));
    second();
    expect(useGymFirst.getState()).toMatchObject({ step: 'form', error: null, held: null, joined: null });
    srv.claim = { ok: true };
    expect(await sendGymLink(owed())).toBe('sent');
    await vi.waitFor(() => expect(srv.cards).toEqual(['Iron Paradise']));
    expect(await sendGymLink(owed())).toBe('drop');
    expect(srv.cards).toHaveLength(1);

    // The next scan: the page of the gym she is in, with no join on it and nothing to wait for.
    const { held } = useGymFirst.getState();
    const standing = inviteStanding(useGymShop.getState().link, 'IRONPA');
    expect(standing).toBe('same');
    const progress = inviteProgress({ heldHere: held !== null, step: useGymFirst.getState().step, switching: false, joined: false });
    expect(progress).toBe(false);
    const spinner: boolean[] = [];
    const end = await openInvite(
      { standing, progress, checkIn: false },
      { saved: async () => ({ savedJoined: await joinedHeldWaits('IRONPA'), deskAsk: false }), shown: () => false, read: async () => 'in', waiting: (on) => void spinner.push(on), limitMs: 50 },
    );
    expect(end).toBe('stay');
    expect(spinner).toEqual([]);
    expect(CHECK_IN_NOW).toBe('Check in now');
    expect(page).toMatch(/standing === 'same' \? \([\s\S]{0,500}\{code && !fromFind \? \(\s*<PrimaryButton\s*label=\{CHECK_IN_NOW\}/);
  });

  it('not on the list: "Ask the desk" and "Become a member" both work with the proof of her first message, and WhatsApp does not open again', async () => {
    srv.claim = { ok: false, problem: 'NOT_ON_ROSTER' };
    keepLooseProof('p1', NUMBER);
    await join(NUMBER);
    expect(useGymFirst.getState()).toMatchObject({ step: 'notOnList', proof: 'p1' });
    expect(srv.desk).toEqual(['list k-IRONPA p1']);
    await askDesk();
    expect(useGymFirst.getState()).toMatchObject({ step: 'notOnList', comeBack: 'asked', requestSent: true, askError: null });
    await becomeMember();
    // The gym got the proof with "not on the list"; the request to the desk names the same member of that answer.
    expect(srv.desk).toEqual(['list k-IRONPA p1', 'ask k-IRONPA', 'become k-IRONPA p1']);
    expect(srv.opened).toEqual(['https://app.mettleup.fit/m/IRONPA#t=ticket-1']);
    expect(useGymFirst.getState().becomeError).toBeNull();
    expect(srv.checks).toEqual([]);
    await settle();
    expect(await waiting()).toEqual([]);
  });

  it('she leaves the gym, erases the app\'s data, or signs out: the proof, the number and the owed link are gone', async () => {
    const ways: Record<string, () => Promise<unknown>> = {
      leave: async () => (await vi.importActual<typeof import('@/shop/gymActions')>('@/shop/gymActions')).leaveGym(),
      erase: async () => (await import('@/onboarding/eraseDevice')).eraseDeviceData(),
      signOut: () => useAccount.getState().signOut(),
    };
    registerOutboxSender('gym-link', sendGymLink);
    for (const [way, run] of Object.entries(ways)) {
      forgetGymFirst();
      useGymShop.setState({ link: null });
      signedInAs('u1');
      await lost();
      await settle();
      expect(await waiting()).toEqual(['gym-link']);
      const link = useGymShop.getState().link;
      expect(useGymFirst.getState().triedNumber === NUMBER || useGymFirst.getState().number === NUMBER).toBe(true);
      // The app really holds the proof before she goes, so "nothing is left" below is not empty talk.
      expect(keptProof('IRONPA')).toMatchObject({ mobile: NUMBER });
      await run();
      await vi.waitFor(() => expect(useGymFirst.getState()).toMatchObject({ number: '', triedNumber: '', error: null }));
      if (way !== 'signOut') expect(useGymShop.getState().link).toBeNull();
      // Nobody gets the number now: no account, and not the next person on this phone.
      expect(looseProof()).toBeNull();
      expect(keptProof('IRONPA')).toBeNull();
      signedInAs('u2');
      expect(looseProof()).toBeNull();
      expect(keptProof('IRONPA')).toBeNull();
      // The same person and the same gym again: still nothing is left to send. After a sign-out her own number may be
      // there for her own next tap (15 minutes, memory only); after Leave gym and an erase it is gone for her too.
      signedInAs('u1');
      useGymShop.setState({ link });
      expect(looseProof()).toBeNull();
      if (way === 'signOut') expect(keptProof('IRONPA')).toMatchObject({ mobile: NUMBER });
      else expect(keptProof('IRONPA')).toBeNull();
      Object.assign(srv, { claim: { ok: true }, claims: [], cards: [] });
      later(MIN);
      expect(await drainOutbox({ force: true })).toMatchObject({ sent: 0, left: 0 });
      expect(await sendGymLink(owed())).toBe('drop');
      expect(srv.claims).toEqual([]);
      expect(srv.cards).toEqual([]);
      later(15 * MIN);
      expect(keptProof('IRONPA')).toBeNull();
    }
  });

  it('she signs out and the app starts again: her number was only in memory, so it is gone for her too', async () => {
    signedInAs('u1');
    await lost();
    await settle();
    expect(keptProof('IRONPA')).toMatchObject({ mobile: NUMBER });
    await useAccount.getState().signOut();
    vi.resetModules();
    const again = await import('@/onboarding/gymFirstApi');
    (await import('@/store/accountStore')).useAccount.setState({ account: { userId: 'u1' } as never });
    expect(again.keptProof('IRONPA')).toBeNull();
    expect((await import('@/shop/findGymApi')).looseProof()).toBeNull();
  });
});

/** openspec/changes/join-lost-answer-says-so (R-1341): her number is not on the list, and the gym's list answer gets lost. */
describe('R-1341: the list answer gets lost after her WhatsApp', () => {
  const LIST = 'list k-IRONPA p1';
  const GOOD = { ok: true, gymName: 'Iron Paradise', onList: false, joinOpen: true, desk: null };
  const lose = (problem: string): void => void (srv.notOnList = { ok: false, problem });
  const now = (): ReturnType<typeof useGymFirst.getState> => useGymFirst.getState();
  /** She verified, the claim says "not on the list", and the list answers `problem`. */
  const card = async (problem: string): Promise<void> => {
    srv.claim = { ok: false, problem: 'NOT_ON_ROSTER' };
    lose(problem);
    keepLooseProof('p1', ME);
    await join(ME);
    expect(srv.desk).toEqual([LIST]);
  };

  it.each([
    ['the server is slow', 'NO_ANSWER', 'noAnswer'],
    ['any other fault', 'OTHER', 'noAnswer'],
    ['the phone is offline', 'OFFLINE', 'offline'],
  ])('%s: the card says why', async (_name, problem, note) => {
    await card(problem);
    expect(now()).toMatchObject({ step: 'notOnList', notOnList: null, comeBack: note, proof: 'p1', reading: false });
  });
  it('the answer comes after "Try again": the buttons, one more list call, no desk request, no second WhatsApp', async () => {
    await card('NO_ANSWER');
    srv.notOnList = GOOD;
    await readComeBack();
    expect(srv.desk).toEqual([LIST, LIST]);
    expect(srv.checks).toEqual([]);
    expect(now()).toMatchObject({ notOnList: GOOD, comeBack: null, proof: 'p1', reading: false });
    // From here "Ask the desk to add me" works as before.
    await askDesk();
    expect(srv.desk).toEqual([LIST, LIST, 'ask k-IRONPA']);
  });
  it('two fast taps: one call, and "Trying again…" while it runs', async () => {
    await card('NO_ANSWER');
    srv.duringList = () => void expect(now().reading).toBe(true);
    const first = readComeBack();
    await readComeBack();
    await first;
    expect(srv.desk).toEqual([LIST, LIST]);
    expect(now().reading).toBe(false);
  });
  it('no answer again: the card stays, with the reason of now, and the next tap asks again', async () => {
    await card('NO_ANSWER');
    lose('OFFLINE');
    await readComeBack();
    expect(now()).toMatchObject({ step: 'notOnList', comeBack: 'offline' });
    lose('NO_ANSWER');
    await readComeBack();
    expect(now()).toMatchObject({ step: 'notOnList', comeBack: 'noAnswer' });
    expect(srv.desk).toEqual([LIST, LIST, LIST]);
  });
  it('the desk added her meanwhile: she is in the gym', async () => {
    await card('NO_ANSWER');
    lose('CLAIMABLE');
    srv.claim = { ok: true };
    await readComeBack();
    expect(now().step).toBe('found');
    expect(srv.claims).toEqual(['p1', 'p1']);
  });
  it('the list says yes and the claim says no: as no answer, and one claim only', async () => {
    await card('NO_ANSWER');
    lose('CLAIMABLE');
    await readComeBack();
    expect(now()).toMatchObject({ step: 'notOnList', notOnList: null, comeBack: 'noAnswer' });
    expect(srv.claims).toEqual(['p1', 'p1']);
  });
  it('the gym removed this join: the "no longer joined" card, at once and after "Try again"', async () => {
    await card('GONE');
    expect(now()).toMatchObject({ step: 'notOnList', comeBack: 'gone', goneKey: 'k-IRONPA', proof: null });
    forgetGymFirst();
    useGymShop.setState({ link: null });
    srv.desk = [];
    await card('NO_ANSWER');
    lose('GONE');
    await readComeBack();
    expect(now()).toMatchObject({ comeBack: 'gone', goneKey: 'k-IRONPA', reading: false });
  });
  it.each(['at once', 'after "Try again"'])('the server does not take the number any more, %s: verify again', async (when) => {
    await card(when === 'at once' ? 'BAD_PROOF' : 'NO_ANSWER');
    if (when !== 'at once') {
      lose('BAD_PROOF');
      await readComeBack();
    }
    expect(now()).toMatchObject({ step: 'notOnList', comeBack: 'verifyAgain', askError: FRONT_DESK_WORDS.askNoProof, proof: null, proofAt: null });
  });
  it('more than 15 minutes after the verification: verify again, and no call', async () => {
    await card('NO_ANSWER');
    later(15 * MIN + 1);
    await readComeBack();
    expect(srv.desk).toEqual([LIST]);
    expect(now()).toMatchObject({ comeBack: 'verifyAgain', askError: FRONT_DESK_WORDS.askNoProof, proof: null });
  });
  it('"Change" while the first or the second answer is on its way: the late answer changes nothing', async () => {
    srv.duringList = tryAnotherNumber;
    await card('NO_ANSWER');
    expect(now()).toMatchObject({ step: 'form', comeBack: null, notOnList: null });
    forgetGymFirst();
    useGymShop.setState({ link: null });
    srv.desk = [];
    srv.duringList = () => undefined;
    await card('NO_ANSWER');
    srv.notOnList = GOOD;
    srv.duringList = tryAnotherNumber;
    await readComeBack();
    expect(now()).toMatchObject({ step: 'form', comeBack: null, notOnList: null, proof: null, reading: false });
  });
  it('she leaves the gym while the answer is on its way: nothing changes', async () => {
    await card('NO_ANSWER');
    srv.notOnList = GOOD;
    srv.duringList = () => {
      useGymShop.setState({ link: null });
      forgetGymFirst();
    };
    await readComeBack();
    // The list was asked, and its good answer opens no card for a gym that she left.
    expect(srv.desk.filter((c) => c.startsWith('list')).length).toBeGreaterThan(1);
    expect(now()).toMatchObject({ step: useGymFirst.getInitialState().step, notOnList: null, comeBack: null, proof: null });
  });
  it('under 18: the reason and "Try again", then no proof and never "Become a member"', async () => {
    srv.under18 = true;
    await card('NO_ANSWER');
    expect(now()).toMatchObject({ comeBack: 'noAnswer', proof: null, proofAt: null });
    srv.notOnList = GOOD;
    await readComeBack();
    expect(srv.desk).toEqual([LIST, LIST]);
    expect(now()).toMatchObject({ notOnList: GOOD, comeBack: null, proof: null, proofAt: null });
  });
  it.each([
    ['"Change"', tryAnotherNumber],
    ['an erase, Leave gym or a sign-out', forgetGymFirst],
  ])('the kept number goes away with %s', async (_name, leave) => {
    await card('NO_ANSWER');
    const { link } = useGymShop.getState();
    leave();
    // The same card again, by hand: "Try again" must not find the old proof.
    useGymShop.setState({ link });
    useGymFirst.setState({ step: 'notOnList', comeBack: 'noAnswer', notOnList: null, left: null });
    await readComeBack();
    expect(srv.desk.filter((c) => c.startsWith('list'))).toEqual([LIST]);
  });
  it('still works: her own desk request that failed goes again, and the list is not asked', async () => {
    srv.claim = { ok: false, problem: 'NOT_ON_ROSTER' };
    keepLooseProof('p1', ME);
    await join(ME);
    useGymFirst.setState({ comeBack: 'noAnswer' });
    await readComeBack();
    expect(srv.desk).toEqual([LIST, 'ask k-IRONPA']);
  });
  it.each([false, true])('the card shows the line and "Try again", and "Ask at the front desk." stays (under 18: %s)', async (under18) => {
    srv.under18 = under18;
    await card('NO_ANSWER');
    const s = now();
    const show = notOnListShow({ gymName: 'Iron Paradise', comeBack: s.comeBack, asked: false, notYet: false, buttons: notOnListButtons(s.notOnList, under18), askBlocked: s.askBlocked, askError: s.askError, deskKnown: null, proofAtMs: s.proofAt, nowMs: Date.now() });
    expect(show).toMatchObject({ view: 'card', note: COME_BACK_WORDS.noAnswer, tryAgain: true, askAtDesk: true, ask: null, become: null, desk: null });
  });
});

describe('R-1341: a lost good answer costs no second WhatsApp', () => {
  const now = (): ReturnType<typeof useGymFirst.getState> => useGymFirst.getState();
  it('verify your gym membership: the first good answer gets lost, the second one verifies her', async () => {
    srv.lostChecks = 1;
    await join(ME);
    expect(srv.checks).toEqual([ME]);
    await vi.advanceTimersByTimeAsync(3_100);
    expect(now().step).toBe('waiting');
    await vi.advanceTimersByTimeAsync(3_100);
    await vi.waitFor(() => expect(now().step).toBe('found'));
    expect(srv.checks).toEqual([ME]);
    expect(srv.claims).toEqual(['wa-chk-1']);
  });
  const real = (): Promise<typeof import('@/shop/findGymApi')> => vi.importActual<typeof import('@/shop/findGymApi')>('@/shop/findGymApi');
  const proof = 'b'.repeat(32);
  /** An answer as fetchWithTimeout reads it: the whole text first. */
  const answer = (status: number, body: unknown): { status: number; headers: Record<string, string>; text: () => Promise<string> } => ({ status, headers: {}, text: async () => (body === null ? '' : JSON.stringify(body)) });
  const VERIFIED = answer(200, { ok: true, state: 'verified', proof });
  const WAITING = answer(200, { ok: true, state: 'waiting' });
  /** The answers of the check, one after the other, 90 seconds apart; an Error = the answer is lost. */
  const ageAfter = async (answers: unknown[], gap = 90_000): Promise<number> => {
    const api = await real();
    api.forgetFound();
    const id = `chk-${Math.random()}`;
    try {
      for (const [i, a] of answers.entries()) {
        if (i > 0) later(gap);
        vi.stubGlobal('fetch', async () => {
          if (a instanceof Error) throw a;
          return a;
        });
        await api.checkStatus(id);
      }
      return Date.now() - api.proofMadeAt(proof);
    } finally {
      vi.unstubAllGlobals();
      api.forgetFound();
    }
  };
  const LOST = new Error('Network request failed');
  it('the time counts from the lost answer: 90 seconds after it, the number is 90 seconds old', async () => {
    expect(await ageAfter([LOST, VERIFIED])).toBe(90_000);
    expect(await ageAfter([answer(502, null), VERIFIED])).toBe(90_000);
  });
  it('more lost answers: from the first one, and never more than 150 seconds', async () => {
    expect(await ageAfter([LOST, LOST, VERIFIED], 60_000)).toBe(120_000);
    expect(await ageAfter([LOST, LOST, LOST, VERIFIED])).toBe(150_000);
  });
  it('never when no good answer was lost: none lost, or "waiting" came after it', async () => {
    expect(await ageAfter([VERIFIED])).toBe(0);
    expect(await ageAfter([LOST, WAITING, VERIFIED])).toBe(0);
  });
});

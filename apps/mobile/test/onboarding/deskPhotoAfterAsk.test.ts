// R-1135 (F584, desk-ask-photo, task C5): "Add your photo" opens after "Ask the desk to add me", on each of the three
// places (Find my gym and the Gym tab; the verify page of the set-up app; the welcome, once the app shows). The real
// verify store, the real rules (deskPhoto.ts) and the real one-time note, with a made-up desk answer. The phone's
// question about notifications comes one time in each case: at the ask, or when the page closes, never over the page.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { beforeEach, describe, expect, it, vi } from 'vitest';

const seen = vi.hoisted(() => ({
  ask: { ok: true, linked: false } as unknown,
  under18: false as boolean | 'fault',
  /** What happened, in its order: a page that opened, or the question about notifications. */
  order: [] as string[],
  /** Set by a test: the desk's answer waits until release(). */
  holdNext: false,
  release: null as null | (() => void),
  read: 'in' as unknown,
}));

vi.mock('expo-router', () => ({ router: { push: (path: string) => void seen.order.push(path) } }));
vi.mock('@/shop/gymMessagesAsk', () => ({ askGymMessages: async (moment: string) => void seen.order.push(`question:${moment}`) }));
vi.mock('@/lib/keys', () => ({ setOpenAiKey: async () => undefined, setAnthropicKey: async () => undefined, setGroqKey: async () => undefined }));
vi.mock('@/shop/pendingLeave', () => ({ LEAVE_PENDING_STORAGE_KEY: 'forgeai-gym-leave-pending', leaveOnServer: async () => true }));
vi.mock('@/shop/gymReminders', () => ({ forgetGymReminders: async () => undefined }));
vi.mock('@/tracker/services/trainerVideos', () => ({ forgetTrainerVideos: async () => undefined }));
vi.mock('@/shop/gymApi', () => ({
  apiClaimPhone: async () => null,
  apiFindGyms: async () => null,
  apiMembership: async () => null,
  apiAskDesk: () => {
    if (!seen.holdNext) return Promise.resolve(seen.ask);
    seen.holdNext = false;
    return new Promise((r) => {
      seen.release = () => r(seen.ask);
    });
  },
  apiDeskRead: async () => seen.read,
  apiRelink: async () => false,
  apiSendDeskPhoto: async () => ({ ok: false, problem: 'OTHER' }),
  apiRemoveDeskPhoto: async () => ({ ok: false, problem: 'OTHER' }),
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

import { askDesk, backToNumber, clearJoined, forgetGymFirst, readComeBack, takeDeskPhotoNext, useGymFirst, type VerifyHost } from '@/onboarding/gymFirstApi';
import type { AskDeskAnswer } from '@/shop/frontDesk';
import { afterDeskAsk, deskPhotoAfterWelcome, openDeskPhoto } from '@/shop/deskPhotoOpen';
import { useGymShop } from '@/shop/gymStore';
import { mem, resetFakes } from './eraseFakes';

const SHOWN = 'mettleup.deskPhotoShown';
const ASKED_AT = 1_766_500_000_000;
const NEXT = { memberId: 'm-1', askedAt: ASKED_AT };
/** The server's answers to the ask. */
const TAKES_PHOTO: AskDeskAnswer = { ok: true, linked: false, photo: false, askedAt: ASKED_AT };
const HAS_PHOTO: AskDeskAnswer = { ok: true, linked: false, photo: true, askedAt: ASKED_AT };
const OLD_SERVER: AskDeskAnswer = { ok: true, linked: false };
const QUESTION = 'question:request';
const PAGE = '/desk-photo?from=ask';

const src = (p: string): string => readFileSync(resolve(__dirname, '../../src', p), 'utf8').replace(/\r\n/g, '\n');
/** askWhenDrawn waits one frame (16 ms with no screen). */
const drawn = (): Promise<void> => new Promise((r) => setTimeout(r, 40));
const always = (): boolean => true;

/** The card "Your number is not on the list" on the verify page. */
function onCard(host: VerifyHost): void {
  useGymFirst.setState({
    host,
    joined: { code: 'CRISPY', gymName: 'Crispy Curves', firstName: 'Priya' },
    step: 'notOnList',
    triedNumber: '9876500100',
    attempt: 1,
    proof: 'proof-1',
    proofAt: Date.now(),
    notOnList: { ok: true, gymName: 'Crispy Curves', onList: false, joinOpen: true, desk: null },
    left: null,
  });
}
const link = (memberId = 'm-1'): void => {
  useGymShop.setState({ link: { memberKey: 'mk-1', memberId, joinCode: 'CRISPY', gymName: 'Crispy Curves' } as never });
};

beforeEach(() => {
  resetFakes();
  forgetGymFirst();
  Object.assign(seen, { ask: TAKES_PHOTO, under18: false, order: [], holdNext: false, release: null, read: 'in' });
  link();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

describe('Find my gym and the Gym tab card', () => {
  it('photo: false: the page opens, it is noted for this request, and the question waits for its close', async () => {
    await afterDeskAsk(TAKES_PHOTO, 'm-1', always);
    await drawn();
    expect(seen.order).toEqual([PAGE]);
    expect(mem.get(SHOWN)).toBe(`m-1|${ASKED_AT}`);
  });
  it('photo: true, and no `photo` (an older server): no page, the question one time, as before', async () => {
    for (const r of [HAS_PHOTO, OLD_SERVER]) {
      seen.order = [];
      await afterDeskAsk(r, 'm-1', always);
      await drawn();
      expect(seen.order).toEqual([QUESTION]);
    }
    expect(mem.has(SHOWN)).toBe(false);
  });
  it('one time for one request; a new request opens it again', async () => {
    await afterDeskAsk(TAKES_PHOTO, 'm-1', always);
    seen.order = [];
    await afterDeskAsk(TAKES_PHOTO, 'm-1', always);
    await drawn();
    expect(seen.order).toEqual([QUESTION]);
    seen.order = [];
    await afterDeskAsk({ ...TAKES_PHOTO, askedAt: ASKED_AT + 1 } as AskDeskAnswer, 'm-1', always);
    await drawn();
    expect(seen.order).toEqual([PAGE]);
  });
  it('under 18, or an age that cannot be read: no page, the question as before', async () => {
    for (const age of [true, 'fault'] as const) {
      Object.assign(seen, { under18: age, order: [] });
      await afterDeskAsk(TAKES_PHOTO, 'm-1', always);
      await drawn();
      expect(seen.order).toEqual([QUESTION]);
    }
  });
  it('a "Joined online" request waits: no page, the question as before', async () => {
    await afterDeskAsk({ ...TAKES_PHOTO, joinWaiting: true } as AskDeskAnswer, 'm-1', always);
    await drawn();
    expect(seen.order).toEqual([QUESTION]);
  });
  it('refused, or the gym had added her already: no page and no question', async () => {
    const none: AskDeskAnswer[] = [{ ok: true, linked: true }, { ok: false, problem: 'DECLINED' }, { ok: false, problem: 'GYM_CLOSED' }, { ok: false, problem: 'TOO_MANY' }, { ok: false, problem: 'OFFLINE' }];
    for (const r of none) await afterDeskAsk(r, 'm-1', always);
    await drawn();
    expect(seen.order).toEqual([]);
  });
  it('she left the Gym tab, or the gym, before the answer: nothing opens over the page she is on', async () => {
    await afterDeskAsk(TAKES_PHOTO, 'm-1', () => false);
    link('m-2');
    await afterDeskAsk(TAKES_PHOTO, 'm-1', always);
    await drawn();
    expect(seen.order).toEqual([QUESTION, QUESTION]);
    // Not noted as shown: the page can still open for this request.
    expect(mem.has(SHOWN)).toBe(false);
  });
  it('both places use it, after the request is kept and the Gym tab shows', () => {
    const find = src('app/find-gym.tsx');
    expect(find).toMatch(/router\.replace\('\/shop'\);\s*await afterDeskAsk\(r, link\.memberId\);/);
    const card = src('shop/MembershipCard.tsx');
    const ask = card.slice(card.indexOf('const askTheDesk = async'), card.indexOf('if (!shown) return null;'));
    expect(ask.indexOf('await afterDeskAsk(r, link.memberId, () => onTab.current);')).toBeGreaterThan(ask.indexOf('await keepMembership'));
    for (const page of [find, card]) expect(page).not.toContain('askWhenDrawn');
  });
});

describe('the verify page of the set-up app', () => {
  it('photo: false: the page is handed over one time, and the question waits', async () => {
    onCard('app');
    await askDesk();
    await drawn();
    expect(useGymFirst.getState()).toMatchObject({ comeBack: 'asked', asking: false });
    expect(seen.order).toEqual([]);
    const next = takeDeskPhotoNext();
    expect(next).toEqual(NEXT);
    expect(takeDeskPhotoNext()).toBeNull();
    await openDeskPhoto(next!, 'ask');
    expect(seen.order).toEqual([PAGE]);
    expect(mem.get(SHOWN)).toBe(`m-1|${ASKED_AT}`);
  });
  it('photo: true and no `photo`: "Request sent" and the question, as before', async () => {
    for (const r of [HAS_PHOTO, OLD_SERVER]) {
      Object.assign(seen, { ask: r, order: [] });
      onCard('app');
      await askDesk();
      await drawn();
      expect(useGymFirst.getState().comeBack).toBe('asked');
      expect(takeDeskPhotoNext()).toBeNull();
      expect(seen.order).toEqual([QUESTION]);
    }
  });
  it('under 18: no page, the question as before', async () => {
    seen.under18 = true;
    onCard('app');
    await askDesk();
    await drawn();
    expect(takeDeskPhotoNext()).toBeNull();
    expect(seen.order).toEqual([QUESTION]);
  });
  it('Back before the answer: no page and no question, also when the answer comes later', async () => {
    seen.holdNext = true;
    onCard('app');
    const going = askDesk();
    backToNumber();
    seen.release!();
    await going;
    await drawn();
    expect(takeDeskPhotoNext()).toBeNull();
    expect(useGymFirst.getState().step).toBe('form');
    expect(seen.order).toEqual([]);
  });
  it('Back in the moment after the answer: no page, and the question still comes', async () => {
    onCard('app');
    const off = useGymFirst.subscribe((s, prev) => {
      if (s.comeBack === 'asked' && prev.comeBack !== 'asked') queueMicrotask(backToNumber);
    });
    await askDesk();
    off();
    await drawn();
    expect(takeDeskPhotoNext()).toBeNull();
    expect(seen.order).toEqual([QUESTION]);
  });
  it('the page takes it only in the set-up app, and never reads the desk while the photo page is open', () => {
    const v = src('shop/VerifyMembership.tsx');
    expect(v).toMatch(/if \(host !== 'app' \|\| !photoNext\) return;\s*const next = takeDeskPhotoNext\(\);\s*if \(next\) void openDeskPhoto\(next, 'ask'\);\s*\}, \[host, photoNext\]\);/);
    expect(v).toContain("if (!deskPhotoPage.open && isComeBack(prev, next)) void readComeBack('appFront');");
  });
});

describe('the welcome', () => {
  /** She asked on the welcome, then "Skip for now": the welcome's own state goes, what waits for the app stays. */
  const askedAndSkipped = async (): Promise<ReturnType<typeof takeDeskPhotoNext>> => {
    onCard('welcome');
    await askDesk();
    await drawn();
    clearJoined();
    return takeDeskPhotoNext();
  };
  const FREE = { waits: false, verified: false, live: always };

  it('the question comes at the ask, as before; the page opens when the app shows, one time', async () => {
    const next = await askedAndSkipped();
    expect(seen.order).toEqual([QUESTION]);
    expect(next).toEqual(NEXT);
    await deskPhotoAfterWelcome(next!, FREE);
    await drawn();
    expect(seen.order).toEqual([QUESTION, '/desk-photo?from=welcome']);
    expect(mem.get(SHOWN)).toBe(`m-1|${ASKED_AT}`);
    expect(takeDeskPhotoNext()).toBeNull();
  });
  it('photo: true and no `photo`: nothing waits for the app', async () => {
    for (const r of [HAS_PHOTO, OLD_SERVER]) {
      Object.assign(seen, { ask: r, order: [] });
      expect(await askedAndSkipped()).toBeNull();
      expect(seen.order).toEqual([QUESTION]);
    }
  });
  it('a check-in, a gym link or a gym pick waits; verified meanwhile; another gym; the app closed: no page', async () => {
    await deskPhotoAfterWelcome(NEXT, { ...FREE, waits: true });
    await deskPhotoAfterWelcome(NEXT, { ...FREE, verified: true });
    await deskPhotoAfterWelcome(NEXT, { ...FREE, live: () => false });
    link('m-2');
    await deskPhotoAfterWelcome(NEXT, FREE);
    useGymShop.setState({ link: null });
    await deskPhotoAfterWelcome(NEXT, FREE);
    expect(seen.order).toEqual([]);
    expect(mem.has(SHOWN)).toBe(false);
  });
  it('she typed an age under 18 after the ask: no page', async () => {
    const next = await askedAndSkipped();
    seen.under18 = true;
    await deskPhotoAfterWelcome(next!, FREE);
    expect(next).not.toBeNull();
    expect(seen.order).toEqual([QUESTION]);
  });
  it('the desk adds her while she is on the welcome: verified, so the start of the app opens no page', async () => {
    onCard('welcome');
    await askDesk();
    await readComeBack();
    expect(useGymFirst.getState().landVerified).toBe('Crispy Curves');
  });
  it('"Erase" and "Leave gym" forget it', async () => {
    onCard('welcome');
    await askDesk();
    forgetGymFirst();
    expect(takeDeskPhotoNext()).toBeNull();
  });
  it('the start of the app: left-over photo files go first; the page waits for links, check-ins and the pick; nothing else opens with it', () => {
    const l = src('app/_layout.tsx');
    const start = l.slice(l.indexOf("if (status !== 'ready') return;\n    let live = true;"), l.indexOf('}, 600);'));
    expect(start.indexOf('clearDeskPhoto()')).toBeGreaterThan(0);
    expect(start.indexOf('clearDeskPhoto()')).toBeLessThan(start.indexOf('restorePendingLinks()'));
    expect(start.indexOf('takeDeskPhotoNext()')).toBeGreaterThan(start.indexOf('takePendingCheckIn()'));
    expect(start).toContain('waits: Boolean(code || checkIn || backPickWaiting()), verified: verifiedAt !== null, live: () => live');
    expect(start).toMatch(/if \(!code && !checkIn && !photoNext\)\s*void appCheckWaiting\(/);
    expect(start).toMatch(/if \(!code && !checkIn && !photoNext\)\s*void joinPathAtStart\(/);
    // The photo page goes on top of the tab that the welcome lands on.
    expect(start.indexOf('deskPhotoAfterWelcome(')).toBeGreaterThan(start.lastIndexOf("router.replace('/workout')"));
  });
});

describe('the photo page itself', () => {
  it('asks the question when it closes, only when the ask opened it', () => {
    expect(src('shop/DeskPhotoScreen.tsx')).toContain("if (from === 'ask') askWhenDrawn();");
  });
});

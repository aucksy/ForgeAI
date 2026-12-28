/**
 * R-1206 (F401, F403): the requests of the membership card, drawn for real (test/helpers/draw.ts) and tapped: "Take back
 * my request" asks first and says what happened, an old read never brings a request back, and an answer of the desk is
 * found with no pop-up. The answers of the gym are made up.
 */
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { PlanRequest, PlanRequestsAnswer } from '@/shop/planRequest';
import type { RenewInfo } from '@/shop/renewPay';

type Read = { ok: true; data: PlanRequestsAnswer } | { ok: false; error: { kind: string } };
type Took = { ok: true; data: boolean } | { ok: false; error: { kind: string } };
const gym = vi.hoisted(() => ({
  read: null as unknown,
  /** A read that is held gives its answer when the test lets it go. */
  hold: null as Promise<unknown> | null,
  reads: 0,
  payReads: 0,
  took: { ok: true, data: true } as unknown,
  takes: [] as string[],
  info: null as unknown,
  asked: [] as { title: string; body?: string }[],
  yes: true,
  went: [] as string[],
}));

vi.mock('react-native', async () => (await import('../helpers/draw')).nativePart());
vi.mock('expo-router', async () => {
  const { useEffect } = await import('react');
  return { useFocusEffect: (run: () => (() => void) | undefined) => useEffect(run, [run]), useRouter: () => ({ push: (to: string) => gym.went.push(to) }) };
});
vi.mock('@/components/ui', async () => ({
  ...(await import('../helpers/draw')).kitPart(),
  SheetRow: 'View',
  askConfirm: async (q: { title: string; body?: string }) => {
    gym.asked.push(q);
    return gym.yes;
  },
}));
vi.mock('@/shop/gymJob', () => ({ beginGymJob: () => async () => undefined }));
vi.mock('@/shop/membershipQa', () => ({ qaPlanRequestsAnswer: () => null, qaTakeBack: async () => null, qaSawAnswer: () => false }));
vi.mock('@/shop/gymApi', () => ({
  apiPlanRequests: async () => {
    gym.reads += 1;
    const now = gym.read;
    if (gym.hold) await gym.hold;
    return now;
  },
  apiCancelPlanRequest: async (_key: string, id: string) => {
    gym.takes.push(id);
    return gym.took;
  },
  apiAskPlanChange: async () => ({ ok: false, error: { kind: 'other' } }),
  apiSawPlanRequests: async () => ({ ok: true, data: 1 }),
}));
vi.mock('@/shop/memberPayApi', () => ({
  apiRenewInfo: async () => {
    gym.payReads += 1;
    return gym.info;
  },
  apiPayRenew: async () => ({ why: 'x' }),
  apiRenewCancel: async () => undefined,
  apiRenewSaid: async () => null,
}));

import { PlanRequestPanel, type OnPause } from '@/shop/PlanRequestPanel';
import { resetPlanRequestNewsForTests, usePlanRequestNews, WAITING_READ_MS } from '@/shop/planRequestNews';
import { useGymTalk } from '@/shop/gymTalkStore';
import { setTalkDraft, takeTalkDraft, TALK_DRAFT_MS } from '@/shop/talkDraft';
import type { GymLink } from '@/shop/types';

import { draw, phone, type Drawn } from '../helpers/draw';

const DAY = '2026-10-30';
const link = { memberKey: 'k1', memberId: 'm1' } as unknown as GymLink;
const freeze = (over: Partial<PlanRequest> = {}): PlanRequest => ({ id: 'r1', kind: 'freeze', from: '2026-11-03', to: '2026-11-09', planName: null, status: 'pending', startsOn: null, endsOn: null, ...over });
const renew = (): PlanRequest => ({ id: 'r2', kind: 'renew', from: null, to: null, planName: 'Gold', planId: 'pl', status: 'pending', startsOn: null, endsOn: null });
const list = (requests: PlanRequest[], pause: { from: string; to: string } | null = null): Read => ({ ok: true, data: { ok: true, day: DAY, plans: [{ id: 'pl', name: 'Gold', length: '3 months' }], requests, pause } });
const none: Read = { ok: false, error: { kind: 'offline' } };
/** A fault of the server (a 502), not of the internet. */
const broken: Read = { ok: false, error: { kind: 'other' } };
const TAKE = 'plan-request-panel-take-back';
const TAP = 'Take back my request';
const LINE = 'plan-request-panel-taken-back';

let page: Drawn | null = null;
const onPause = vi.fn<OnPause>();
const panel = (refreshKey = 0) => createElement(PlanRequestPanel, { link, hasCurrentPlan: true, refreshKey, onPause });
async function open(): Promise<Drawn> {
  page = draw(panel());
  await page.settle();
  return page;
}
const later = async (p: Drawn, ms: number): Promise<void> => {
  await vi.advanceTimersByTimeAsync(ms);
  await p.settle();
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  phone.reset();
  resetPlanRequestNewsForTests();
  onPause.mockClear();
  Object.assign(gym, { read: list([freeze()]), hold: null, reads: 0, payReads: 0, took: { ok: true, data: true } satisfies Took, takes: [], info: null, asked: [], yes: true, went: [] });
  useGymTalk.setState({ memberId: 'm1', unread: 0, mode: 'live' });
  takeTalkDraft();
});
afterEach(() => {
  page?.unmount();
  page = null;
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('a paused plan has "Message your gym" in the place of "Pause my plan"', () => {
  const paused = { from: '2026-10-28', to: '2026-11-09' };

  it('opens the message page with the ready text, one time', async () => {
    gym.read = list([], paused);
    const p = await open();
    expect(p.text()).toContain('Message your gym');
    expect(p.text()).not.toContain('Pause my plan');
    expect(p.text()).toContain('Renew my plan');
    await p.tap('Message your gym');
    expect(gym.went).toEqual(['/shop/message']);
    expect(takeTalkDraft()).toBe('My plan is paused until 9 Nov. I want to start again earlier. Is that possible?');
    expect(takeTalkDraft()).toBe('');
  });

  it('no pause: "Pause my plan" is there, and no message button', async () => {
    gym.read = list([]);
    const p = await open();
    expect(p.text()).toContain('Pause my plan');
    expect(p.text()).not.toContain('Message your gym');
  });

  it('a gym without messages, or the messages of another member: no button that cannot work', async () => {
    gym.read = list([], paused);
    useGymTalk.setState({ memberId: null, mode: null });
    const p = await open();
    expect(p.text()).not.toContain('Message your gym');
    expect(p.text()).not.toContain('Pause my plan');
    useGymTalk.setState({ memberId: 'm2', mode: 'live' });
    await p.settle();
    expect(p.text()).not.toContain('Message your gym');
  });

  it('an old ready text does not come into a later visit', () => {
    setTalkDraft('x', 1_000);
    expect(takeTalkDraft(1_000 + TALK_DRAFT_MS + 1)).toBe('');
  });
});

describe('"Take back my request"', () => {
  it('asks first; "Keep my request" sends nothing', async () => {
    gym.yes = false;
    const p = await open();
    await p.tap(TAP);
    expect(gym.asked.map((q) => q.title)).toEqual(['Take back your request?']);
    expect(gym.takes).toEqual([]);
    expect(p.has(TAKE)).toBe(true);
    expect(p.has(LINE)).toBe(false);
  });

  it('yes: the request goes, the line stays through a pull', async () => {
    const p = await open();
    gym.read = list([]);
    await p.tap(TAP);
    await p.settle();
    expect(gym.takes).toEqual(['r1']);
    expect(p.text()).toContain('Your request is taken back.');
    expect(p.has(TAKE)).toBe(false);
    await p.redraw(panel(1));
    await p.settle();
    expect(p.text()).toContain('Your request is taken back.');
  });

  it('taken back, but the list does not come: the request goes all the same', async () => {
    const p = await open();
    gym.read = none;
    await p.tap(TAP);
    await p.settle();
    expect(p.text()).toContain('Your request is taken back.');
    expect(p.has(TAKE)).toBe(false);
  });

  it('no internet: the request stays, with the reason', async () => {
    const p = await open();
    gym.read = none;
    gym.took = { ok: false, error: { kind: 'offline' } } satisfies Took;
    await p.tap(TAP);
    await p.settle();
    expect(p.text()).toContain('We could not take it back. Check your internet and try again.');
    expect(p.has(TAKE)).toBe(true);
  });

  it('the server refuses and the request still waits: "ask the front desk"', async () => {
    const p = await open();
    gym.took = { ok: false, error: { kind: 'other' } } satisfies Took;
    await p.tap(TAP);
    await p.settle();
    expect(p.text()).toContain('We could not take it back. Please ask the front desk.');
  });

  it('that red line goes when a later read says that the desk answered', async () => {
    const p = await open();
    gym.took = { ok: false, error: { kind: 'other' } } satisfies Took;
    await p.tap(TAP);
    await p.settle();
    gym.read = list([freeze({ status: 'approved', endsOn: '2027-01-25' })], { from: '2026-11-03', to: '2026-11-09' });
    await later(p, WAITING_READ_MS);
    expect(p.text()).toContain('The desk approved your pause.');
    expect(p.text()).not.toContain('We could not take it back.');
  });

  it('taken back, then the server fails to give the list: the request goes, the line and the buttons stay', async () => {
    const p = await open();
    gym.read = broken;
    await p.tap(TAP);
    await p.settle();
    expect(p.text()).toContain('Your request is taken back.');
    expect(p.has(TAKE)).toBe(false);
    expect(p.words()).toContain('Renew my plan');
  });

  it('the desk answered first: says so, shows the answer, and the plan is read again', async () => {
    const p = await open();
    gym.took = { ok: true, data: false } satisfies Took;
    gym.read = list([freeze({ status: 'approved', endsOn: '2027-01-25' })], { from: '2026-11-03', to: '2026-11-09' });
    await p.tap(TAP);
    await p.settle();
    expect(p.text()).toContain('The desk already answered this request.');
    expect(p.text()).toContain('The desk approved your pause. Your plan now ends 25 Jan 2027.');
    expect(usePlanRequestNews.getState().n).toBe(1);
    // "Got it" closes the answer, and the line that spoke of it (phone picture 05 of run 52112904629 still had it).
    await p.tap('Got it');
    await p.settle();
    expect(p.text()).not.toContain('The desk approved your pause.');
    expect(p.text()).not.toContain('The desk already answered this request.');
  });

  it('a renewal that is paid: the question speaks of the money', async () => {
    const pay = { id: 'p1', ref: 'r2', how: 'link', amountP: 450000, label: 'Gold', payee: 'Gym', upiId: null, url: null, providerName: null, testMode: false, status: 'paid', failed: false, paidP: 450000, said: false };
    gym.read = list([renew()]);
    gym.info = { online: true, how: 'link', pays: [pay] } as RenewInfo;
    const p = await open();
    await p.tap(TAP);
    expect(gym.asked[0]?.body).toContain('The desk still sees your payment.');
  });
});

describe('the newest read wins', () => {
  it('a read from before the take back changes nothing when it ends after it', async () => {
    const p = await open();
    let go: () => void = () => undefined;
    gym.hold = new Promise<void>((resolve) => (go = resolve));
    await p.redraw(panel(1)); // the old read: it still holds the request
    gym.hold = null;
    gym.read = list([]);
    await p.tap(TAP);
    await p.settle();
    go();
    await p.settle();
    expect(p.has(TAKE)).toBe(false);
    expect(p.text()).toContain('Your request is taken back.');
  });

  it('no internet on a pull: what shows stays', async () => {
    const p = await open();
    gym.read = none;
    await p.redraw(panel(1));
    await p.settle();
    expect(p.has(TAKE)).toBe(true);
  });
});

describe('a waiting request, with no pop-up', () => {
  it('a fault of the server in between hides nothing, and the next read finds the answer', async () => {
    const p = await open();
    gym.read = broken;
    await later(p, WAITING_READ_MS);
    expect(p.has(TAKE)).toBe(true);
    gym.read = list([freeze({ status: 'approved', endsOn: '2027-01-25' })], { from: '2026-11-03', to: '2026-11-09' });
    await later(p, WAITING_READ_MS);
    expect(p.text()).toContain('The desk approved your pause.');
  });

  it('is read again after 30 seconds, only the requests; the answer gives one "the desk answered" and ends the reads', async () => {
    const p = await open();
    expect([gym.reads, gym.payReads]).toEqual([1, 1]);
    gym.read = list([freeze({ status: 'approved', endsOn: '2027-01-25' })], { from: '2026-11-03', to: '2026-11-09' });
    await later(p, WAITING_READ_MS);
    expect([gym.reads, gym.payReads]).toEqual([2, 1]);
    expect(usePlanRequestNews.getState().n).toBe(1);
    expect(onPause.mock.calls.at(-1)?.slice(0, 2)).toEqual([{ from: '2026-11-03', to: '2026-11-09' }, DAY]);
    await later(p, WAITING_READ_MS * 5);
    expect(gym.reads).toBe(2);
    // No second pause while this one is not over.
    expect(p.words()).not.toContain('Pause my plan');
    expect(p.words()).toContain('Renew my plan');
  });

  it('negative: nothing waits, nothing is read', async () => {
    gym.read = list([]);
    const p = await open();
    await later(p, WAITING_READ_MS * 5);
    expect(gym.reads).toBe(1);
  });
});

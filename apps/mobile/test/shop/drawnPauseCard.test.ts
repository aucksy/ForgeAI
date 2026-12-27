/**
 * R-1206 (F401): "My membership" itself, drawn for real (test/helpers/draw.ts): the pause that the phone kept shows with
 * the card, before the gym answered and with no internet, and each good answer of the gym changes it. The answers of the
 * gym, the kept copies and the other parts of the card are made up.
 */
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { PlanPause } from '@/shop/planRequest';

const h = vi.hoisted(() => ({
  answer: null as unknown,
  hold: null as Promise<unknown> | null,
  kept: null as unknown,
  keptPause: null as unknown,
  saved: [] as unknown[],
  say: null as null | ((next: unknown, day: string | null, stillMine: () => Promise<void>) => void),
}));

vi.mock('react-native', async () => (await import('../helpers/draw')).nativePart());
vi.mock('expo-router', async () => {
  const { useEffect } = await import('react');
  return { useFocusEffect: (run: () => (() => void) | undefined) => useEffect(run, [run]), useRouter: () => ({ push: () => undefined }) };
});
vi.mock('@/components/ui', async () => (await import('../helpers/draw')).kitPart());
vi.mock('@/components/HelpVideoRow', () => ({ HelpVideoRow: () => null }));
vi.mock('@/components/settings/JoinGymCard', () => ({ JoinGymCard: () => null }));
vi.mock('@/components/WholeWordsText', () => ({ WholeWordsText: 'Text' }));
vi.mock('@/onboarding/components/WelcomeParts', () => ({ TextLink: () => null }));
vi.mock('@/onboarding/gymFirstApi', () => ({ adultHere: async () => false, askDeskFromTab: async () => null, askWhenDrawn: () => undefined, forgetJoinedHeld: async () => undefined, tryAnotherNumber: () => undefined }));
vi.mock('@/shop/VerifyMembership', () => ({ NamedGhost: () => null }));
vi.mock('@/shop/gymActions', () => ({ gymLetGo: () => undefined }));
vi.mock('@/shop/gymApi', () => ({
  apiDeskRead: async () => ({ ok: false, error: { kind: 'other' } }),
  apiRelink: async () => false,
  apiMembership: async () => {
    const now = h.answer;
    if (h.hold) await h.hold;
    return now;
  },
}));
vi.mock('@/shop/gymJob', () => ({ beginGymJob: () => async () => undefined }));
vi.mock('@/shop/gymReminders', () => ({ refreshGymReminders: () => undefined }));
vi.mock('@/shop/GymReportPanel', () => ({ GymReportPanel: () => null }));
vi.mock('@/shop/PayPanel', () => ({ MembershipPayPanel: () => null }));
vi.mock('@/shop/membershipKept', () => ({ readKeptMembership: async () => h.kept, keepMembership: async () => undefined }));
vi.mock('@/shop/membershipShown', () => ({ membershipShown: (a: unknown) => a }));
vi.mock('@/shop/membershipQa', () => ({ QA_MEMBERSHIP_NOTE: '', qaMembershipAnswer: () => null, qaMembershipOn: () => false }));
vi.mock('@/shop/gymSectionReady', () => ({ useReportReady: () => undefined }));
vi.mock('@/shop/pauseKept', () => ({
  readKeptPause: async () => h.keptPause,
  keepPause: async (_member: string, pause: unknown) => void h.saved.push(pause),
}));
vi.mock('@/shop/PlanRequestPanel', () => ({
  PlanRequestPanel: (p: { onPause: typeof h.say }) => {
    h.say = p.onPause;
    return null;
  },
}));

import { membershipFromRow } from '@/shop/membership';
import { MembershipCard } from '@/shop/MembershipCard';
import type { GymLink } from '@/shop/types';

import { draw, phone, type Drawn } from '../helpers/draw';

const NOW = new Date('2026-11-05T10:00:00+05:30');
const link = { memberKey: 'k1', memberId: 'm1', gymName: 'QA Gym', name: 'Asha', joinCode: 'ABC234' } as unknown as GymLink;
const plan = membershipFromRow({
  ok: true,
  gymName: 'QA Gym',
  memberName: 'Asha',
  day: '2026-11-05',
  current: { planName: 'Gold', length: '3 months', startsOn: '2026-10-01', endsOn: '2027-01-07', daysLeft: 63 },
  next: null,
  lastEndedOn: null,
  visitsThisMonth: 2,
});
const running: PlanPause = { from: '2026-11-03', to: '2026-11-09' };
const PAUSED = 'Your plan is paused until 9 Nov.';
const ASK = 'To change this pause, ask the front desk.';
const offline = { ok: false, error: { kind: 'offline' } };

let page: Drawn | null = null;
async function open(): Promise<Drawn> {
  page = draw(createElement(MembershipCard, { link }));
  await page.settle();
  return page;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  phone.reset();
  Object.assign(h, { answer: { ok: true, data: plan }, hold: null, kept: { at: NOW.getTime() - 3_600_000, answer: plan }, keptPause: running, saved: [], say: null });
});
afterEach(() => {
  page?.unmount();
  page = null;
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('the pause on "My membership"', () => {
  it('the made-up plan is a real answer of the gym', () => {
    expect(plan?.ok && plan.current).toBeTruthy();
  });

  it('the card opens: the kept pause is there before the gym answered', async () => {
    h.hold = new Promise(() => undefined);
    const p = await open();
    expect(p.text()).toContain(PAUSED);
    expect(p.text()).toContain(ASK);
    expect(h.say).toBeNull();
  });

  it('no internet: the kept plan shows with its pause', async () => {
    h.answer = offline;
    const p = await open();
    expect(p.text()).toContain('No internet.');
    expect(p.text()).toContain(PAUSED);
  });

  it('the gym says that there is no pause any more: the line goes, and the phone keeps none', async () => {
    const p = await open();
    expect(p.text()).toContain(PAUSED);
    h.say?.(null, '2026-11-05', async () => undefined);
    await p.settle();
    expect(p.text()).not.toContain(PAUSED);
    expect(h.saved).toEqual([null]);
  });

  it('negative: a kept pause that is over does not show', async () => {
    h.keptPause = { from: '2026-10-20', to: '2026-10-26' } satisfies PlanPause;
    const p = await open();
    expect(p.has('plan-paused-line')).toBe(false);
  });

  it('negative: no kept pause, no line', async () => {
    h.keptPause = null;
    const p = await open();
    expect(p.has('plan-paused-line')).toBe(false);
  });
});

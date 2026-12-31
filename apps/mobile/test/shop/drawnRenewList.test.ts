/**
 * R-1301, R-1303: the plan list of "Renew my plan" and "Choose a plan", drawn for real (test/helpers/draw.ts): what it
 * says about the price and the joining fee, at the desk and online. The card, the panel and their rules are the app's
 * own; the native parts and the answers of the gym's server are made up.
 */
import { createElement, type ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { MembershipAnswer } from '@/shop/membership';
import type { RenewChoice } from '@/shop/planRequest';
import type { RenewInfo } from '@/shop/renewPay';

const srv = vi.hoisted(() => ({
  plans: [] as unknown[],
  /** What the gym takes online; null = nothing. */
  info: null as unknown,
  membership: null as unknown,
  /** What the card gave to its plan list, at each draw. */
  given: [] as { feeDone: boolean; noPlanYet?: boolean }[],
}));

vi.mock('react-native', async () => (await import('../helpers/draw')).nativePart());
vi.mock('expo-router', async () => {
  const { useEffect } = await import('react');
  return { useRouter: () => ({ push: () => undefined }), useFocusEffect: (run: () => (() => void) | undefined) => useEffect(run, [run]) };
});
// The kit's sheet with its line under the title, and its rows with the value on the right.
vi.mock('@/components/ui', async () => {
  const { createElement: el } = await import('react');
  const { kitPart } = await import('../helpers/draw');
  return {
    ...kitPart(),
    Sheet: (p: { visible: boolean; title: string; subtitle?: string; children?: never; footer?: never }) =>
      p.visible ? el('View', { testID: 'sheet' } as object, el('Text', null, p.title), el('Text', null, p.subtitle), p.children, p.footer) : null,
    SheetRow: (p: { label: string; value?: string; onPress: () => void }) =>
      el('Pressable', { onPress: p.onPress, accessibilityLabel: p.label } as object, el('Text', null, p.label), el('Text', null, p.value ?? '')),
  };
});
vi.mock('@/components/WholeWordsText', () => ({ WholeWordsText: 'Text' }));
vi.mock('@/components/HelpVideoRow', () => ({ HelpVideoRow: () => null }));
vi.mock('@/components/settings/JoinGymCard', () => ({ JoinGymCard: () => null }));
vi.mock('@/onboarding/components/WelcomeParts', () => ({ TextLink: () => null }));
vi.mock('@/onboarding/gymFirstApi', () => ({ adultHere: async () => true, askDeskFromTab: async () => null, askWhenDrawn: () => undefined, forgetJoinedHeld: async () => undefined, tryAnotherNumber: () => undefined }));
vi.mock('@/shop/VerifyMembership', () => ({ NamedGhost: () => null }));
vi.mock('@/shop/GymReportPanel', () => ({ GymReportPanel: () => null }));
vi.mock('@/shop/PayPanel', () => ({ MembershipPayPanel: () => null }));
vi.mock('@/shop/gymActions', () => ({ gymLetGo: () => undefined }));
vi.mock('@/shop/gymJob', () => ({ beginGymJob: () => () => true }));
vi.mock('@/shop/gymReminders', () => ({ refreshGymReminders: async () => undefined }));
vi.mock('@/shop/membershipKept', () => ({ readKeptMembership: async () => null, keepMembership: async () => undefined }));
vi.mock('@/shop/gymApi', () => ({
  apiMembership: async () => ({ ok: true, data: srv.membership }),
  apiPlanRequests: async () => ({ ok: true, data: { ok: true, day: '2026-12-10', plans: srv.plans, requests: [] } }),
}));
vi.mock('@/shop/memberPayApi', () => ({ apiRenewInfo: async () => srv.info }));
// The real list; what the card gives to it is written down.
vi.mock('@/shop/PlanRequestPanel', async (orig) => {
  const { createElement: el } = await import('react');
  const real = await orig<typeof import('@/shop/PlanRequestPanel')>();
  return {
    PlanRequestPanel: (p: Parameters<typeof real.PlanRequestPanel>[0]) => {
      srv.given.push(p);
      return el(real.PlanRequestPanel, p);
    },
  };
});

import { MembershipCard } from '@/shop/MembershipCard';
import { PLAN_REQUEST_WORDS as W } from '@/shop/planRequest';
import { PlanRequestPanel } from '@/shop/PlanRequestPanel';
import type { GymLink } from '@/shop/types';

import { draw, phone, type Drawn } from '../helpers/draw';

const LINK = { gymId: 'g1', gymName: 'Iron Paradise', joinCode: 'IRONPA', memberId: 'm1', memberKey: 'k1', name: 'Asha Rao', brand: null } as unknown as GymLink;
const GOLD: RenewChoice = { id: 'gold', name: 'Gold 3 months', length: '3 months', priceP: 450000 };
const NO_PRICE: RenewChoice = { id: 'free', name: 'Free week', length: '1 week', priceP: null };
const ONLINE: RenewInfo = { online: true, how: 'link', pays: [] };
const FIRST_PLAN = 'Pick a plan and pay at the desk. The desk may add a joining fee.';
const NO_FEE = 'No joining fee.';
const FEE_MAY_COME = 'The desk may add a joining fee.';
let page: Drawn | null = null;

async function open(element: ReactElement): Promise<Drawn> {
  page = draw(element);
  await page.settle();
  return page;
}
/** The plan list, opened with its own button. */
async function list(o: { noPlanYet: boolean; feeDone: boolean }): Promise<Drawn> {
  const p = await open(createElement(PlanRequestPanel, { link: LINK, hasCurrentPlan: !o.noPlanYet, ...o }));
  await p.tap(o.noPlanYet ? W.chooseButton : W.renewButton);
  expect(p.has('sheet')).toBe(true);
  return p;
}
const times = (p: Drawn, line: string): number => p.words().filter((w) => w === line).length;

beforeEach(() => {
  phone.reset();
  Object.assign(srv, { plans: [GOLD, NO_PRICE], info: null, membership: null, given: [] });
});
afterEach(() => {
  page?.unmount();
  page = null;
});

describe('R-1301: the list at the desk', () => {
  it('a first plan, and a plan with a price in the list: she pays at the desk, and a joining fee can come', async () => {
    const p = await list({ noPlanYet: true, feeDone: false });
    expect(p.words()).toContain(FIRST_PLAN);
    expect(p.words()).toContain('3 months · ₹4,500');
    expect(p.words()).not.toContain(W.renewHelp);
  });
  it('no price in the list: the line of before', async () => {
    srv.plans = [NO_PRICE];
    const p = await list({ noPlanYet: true, feeDone: false });
    expect(p.words()).toContain(W.renewHelp);
    expect(p.text()).not.toContain('joining fee');
  });
});

describe('R-1303: the list with online pay says about the fee only what is known', () => {
  const online = async (o: { noPlanYet: boolean; feeDone: boolean }): Promise<Drawn> => {
    srv.info = ONLINE;
    const p = await list(o);
    await p.tap(GOLD.name);
    expect(p.words()).toContain(W.renewHelpPay);
    expect(p.words()).toContain(W.sendAndPay);
    return p;
  };
  it('the fee is behind her: "No joining fee." one time', async () => {
    const p = await online({ noPlanYet: false, feeDone: true });
    expect(times(p, NO_FEE)).toBe(1);
    expect(times(p, FEE_MAY_COME)).toBe(0);
  });
  it('she had a plan, and the app does not know about the fee: no line about it', async () => {
    const p = await online({ noPlanYet: false, feeDone: false });
    expect(p.text()).not.toContain('joining fee');
  });
  it('a first plan: "The desk may add a joining fee." one time', async () => {
    const p = await online({ noPlanYet: true, feeDone: false });
    expect(times(p, FEE_MAY_COME)).toBe(1);
    expect(times(p, NO_FEE)).toBe(0);
  });
});

describe('R-1303: the plan card tells its list what it knows about the fee', () => {
  const plan = (name: string, startsOn: string, endsOn: string): MembershipAnswer =>
    ({
      ok: true, gymName: 'Iron Paradise', memberName: 'Asha Rao', day: '2026-12-10', next: null, lastEndedOn: null, visitsThisMonth: 3,
      current: { planName: name, startsOn, endsOn, daysLeft: 0, visitsAllowed: null, visitsUsed: 0, ptSessions: null, ptUsed: 0 },
    }) as unknown as MembershipAnswer;
  it.each([
    ['a running plan of a month', plan('Gold 1 month', '2026-12-01', '2026-12-31'), true],
    ['a day pass', plan('Day pass', '2026-12-10', '2026-12-10'), false],
  ])('%s', async (_name, answer, known) => {
    srv.membership = answer;
    srv.info = ONLINE;
    const p = await open(createElement(MembershipCard, { link: LINK }));
    expect(srv.given.length).toBeGreaterThan(0);
    expect(srv.given.map((g) => g.feeDone)).toEqual(srv.given.map(() => known));
    // And so the list, opened from this card.
    await p.tap(W.renewButton);
    await p.tap(GOLD.name);
    expect(times(p, NO_FEE)).toBe(known ? 1 : 0);
  });
});
